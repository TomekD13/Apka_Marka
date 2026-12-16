// Konto czytelnika: logowanie (Google albo link na e-mail) i synchronizacja
// notatek, dziennika modlitw, zakladek i ulubionych piesni przez Firestore.
// Ladowane leniwie przez lib/accountGate.ts. Opis: _PROPOZYCJA_konta-i-powiadomienia.md
//
// Zasada: localStorage zostaje glownym miejscem zapisu. Chmura dostaje kopie
// w tle i oddaje zmiany z innych urzadzen. Dane w Firestore: users/{uid}/lists/{lista},
// a reguly bezpieczenstwa wpuszczaja tylko wlasciciela.

import { initializeApp } from 'firebase/app'
import {
  GoogleAuthProvider,
  deleteUser,
  getAuth,
  isSignInWithEmailLink,
  onAuthStateChanged,
  reauthenticateWithPopup,
  sendSignInLinkToEmail,
  signInWithEmailLink,
  signInWithPopup,
  signOut as fbSignOut,
  type User,
} from 'firebase/auth'
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  initializeFirestore,
  onSnapshot,
  serverTimestamp,
  setDoc,
  type Unsubscribe,
} from 'firebase/firestore'
import { firebaseConfig } from './firebaseConfig'
import { appCheckSettled, startAppCheck } from './appCheck'
import { trackEvent } from './analytics'
import { markSignedIn, wasSignedIn } from './accountGate'
import {
  clearSyncedLocal,
  docIdOf,
  getKeyMeta,
  isSyncedKey,
  keyOfDoc,
  mergeList,
  onLocalChange,
  setKeyMeta,
  stableJson,
  type RemoteList,
} from './syncMeta'

const app = initializeApp(firebaseConfig)
const appCheckReady = startAppCheck(app) // przed getAuth i Firestore
const auth = getAuth(app)
// notatki maja pola opcjonalne (ref, source) - Firestore nie przyjmuje undefined
const db = initializeFirestore(app, { ignoreUndefinedProperties: true })

const EMAIL = 'zywe-slowo:sync:email'
// uid konta, ktore ostatnio synchronizowalo to urzadzenie (zostaje po wylogowaniu)
const LAST_UID = 'zywe-slowo:sync:uid'

function lastUid(): string {
  try {
    return localStorage.getItem(LAST_UID) || ''
  } catch {
    return ''
  }
}
function setLastUid(uid: string): void {
  try {
    if (uid) localStorage.setItem(LAST_UID, uid)
    else localStorage.removeItem(LAST_UID)
  } catch {
    /* nic */
  }
}

/** Zdarzenie dla stron, ktore chca odswiezyc liste po zmianie z innego urzadzenia. */
export const SYNCED_EVENT = 'zywe-slowo:synced'

// --- stan dla interfejsu ----------------------------------------------------

export interface AccountUser {
  email: string
  name: string
  google: boolean
}
export interface AccountState {
  ready: boolean
  /** wolno otworzyc okienko Google (lib/appCheck.ts) */
  canSignIn: boolean
  user: AccountUser | null
  sync: 'idle' | 'syncing' | 'ok' | 'error'
  lastSync?: number
}

let state: AccountState = { ready: false, canSignIn: false, user: null, sync: 'idle' }
const subs = new Set<(s: AccountState) => void>()

function set(patch: Partial<AccountState>) {
  state = { ...state, ...patch }
  for (const fn of subs) fn(state)
}
export const getState = () => state
export function subscribe(fn: (s: AccountState) => void): () => void {
  subs.add(fn)
  return () => subs.delete(fn)
}

const toUser = (u: User): AccountUser => ({
  email: u.email || '',
  name: u.displayName || '',
  google: u.providerData.some((p) => p.providerId === 'google.com'),
})

let started = false
export function start(): void {
  if (started) return
  started = true
  void appCheckReady.then(() => set({ canSignIn: true }))
  onAuthStateChanged(auth, (u) => {
    const hadLocalSession = wasSignedIn()
    stopSync()
    markSignedIn(!!u)
    if (u) {
      // Na tym urzadzeniu leza dane INNEGO konta (ktos sie wylogowal i zostawil je tutaj).
      // Nie wolno ich scalic z nowym kontem - sa bezpieczne w chmurze poprzedniego wlasciciela.
      const prev = lastUid()
      if (prev && prev !== u.uid) {
        clearSyncedLocal()
        window.dispatchEvent(new CustomEvent(SYNCED_EVENT))
      }
      setLastUid(u.uid)
    }
    set({ ready: true, user: u ? toUser(u) : null, sync: u ? 'syncing' : 'idle' })
    if (u && !hadLocalSession) trackEvent('account_connected')
    if (u) startSync(u)
  })
}

// --- synchronizacja -----------------------------------------------------------

const remote = new Map<string, RemoteList>()
const timers = new Map<string, ReturnType<typeof setTimeout>>()
let stopSnap: Unsubscribe | null = null
let stopLocal: (() => void) | null = null
let snapRetry: ReturnType<typeof setTimeout> | undefined
/** Listy, ktore na pewno sa w chmurze - tylko ich znikniecie znaczy usuniecie konta. */
const confirmed = new Set<string>()
/** Kiedy baza odrzucila zapis listy. Bez przerwy odrzucony zapis ponawialby sie w kolko. */
const rejected = new Map<string, number>()
const RETRY = 60_000

function localSyncedKeys(): string[] {
  const out: string[] = []
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (k && isSyncedKey(k)) out.push(k)
    }
  } catch {
    /* brak dostepu do localStorage - nie ma czego wysylac */
  }
  return out
}

function readLocal(key: string): unknown[] {
  try {
    const x = JSON.parse(localStorage.getItem(key) || '[]')
    return Array.isArray(x) ? x : []
  } catch {
    return []
  }
}

function mergeKey(uid: string, key: string): Promise<void> {
  const local = readLocal(key)
  const r = remote.get(key) ?? null
  const m = mergeList(key, local, getKeyMeta(key), r)

  if (stableJson(m.items) !== stableJson(local)) {
    try {
      // prosto do localStorage, z pominieciem writeList - to nie jest nowa zmiana czytelnika
      localStorage.setItem(key, JSON.stringify(m.items))
      window.dispatchEvent(new CustomEvent(SYNCED_EVENT, { detail: key }))
    } catch {
      /* brak miejsca - zostaje to, co bylo */
    }
  }
  setKeyMeta(key, m.meta)

  const empty = !Object.keys(m.remote.items).length && !Object.keys(m.remote.d).length
  if (!r && empty) return Promise.resolve()
  if (r && stableJson({ items: r.items || {}, d: r.d || {} }) === stableJson(m.remote)) return Promise.resolve()
  if (Date.now() - (rejected.get(key) ?? 0) < RETRY) {
    scheduleMerge(uid, key, RETRY)
    return Promise.resolve()
  }
  remote.set(key, m.remote)
  set({ sync: 'syncing' })
  return setDoc(doc(db, 'users', uid, 'lists', docIdOf(key)), { ...m.remote, updated: serverTimestamp() })
    .then(() => {
      confirmed.add(key)
      rejected.delete(key)
      set({ sync: 'ok', lastSync: Date.now() })
    })
    .catch(() => {
      if (auth.currentUser?.uid !== uid) return
      // cofamy optymistyczny zapis, inaczej zmiana uchodzilaby za wyslana
      if (remote.get(key) === m.remote) {
        if (r) remote.set(key, r)
        else remote.delete(key)
      }
      rejected.set(key, Date.now())
      scheduleMerge(uid, key, RETRY)
      set({ sync: 'error' })
    })
}

function scheduleMerge(uid: string, key: string, delay: number): void {
  clearTimeout(timers.get(key))
  timers.set(
    key,
    setTimeout(() => {
      timers.delete(key)
      void mergeKey(uid, key)
    }, delay)
  )
}

/** Kolejne sprawdzenia, czy konto jeszcze istnieje (kasowanie danych idzie tuz przed kasowaniem konta). */
const GONE_CHECKS = [3_000, 15_000, 60_000]

/**
 * Listy z chmury kasuje tylko deleteAccount(), wiec ich znikniecie znaczy, ze konto jest wlasnie
 * usuwane na innym urzadzeniu albo w innej karcie. Konczymy synchronizacje - dalsze scalanie wyslaloby
 * lokalna kopie z powrotem i dane zostalyby w chmurze po usunieciu konta. Rzeczy na tym urzadzeniu zostaja.
 */
function accountGone(u: User): void {
  stopSync()
  set({ sync: 'error' })
  const check = async (n: number) => {
    if (auth.currentUser?.uid !== u.uid) return
    try {
      await u.reload()
    } catch (e) {
      if (['auth/user-token-expired', 'auth/user-not-found', 'auth/invalid-user-token'].includes(errorCode(e))) {
        setLastUid('') // jak w deleteAccount: rzeczy sa „niczyje”, nowe konto ma je przyjac
        await fbSignOut(auth)
        return
      }
    }
    if (n + 1 < GONE_CHECKS.length) setTimeout(() => void check(n + 1), GONE_CHECKS[n + 1])
  }
  setTimeout(() => void check(0), GONE_CHECKS[0])
}

function startSync(u: User) {
  const uid = u.uid
  let first = true
  stopSnap = onSnapshot(
    collection(db, 'users', uid, 'lists'),
    (snap) => {
      if (snap.docChanges().some((ch) => ch.type === 'removed' && confirmed.has(keyOfDoc(ch.doc.id)))) {
        accountGone(u)
        return
      }
      const changed: string[] = []
      for (const ch of snap.docChanges()) {
        const key = keyOfDoc(ch.doc.id)
        if (!isSyncedKey(key)) continue
        if (ch.type === 'removed') {
          remote.delete(key) // baza odrzucila zapis nowej listy - ponowi go scheduleMerge
          continue
        }
        if (!ch.doc.metadata.hasPendingWrites) confirmed.add(key)
        remote.set(key, ch.doc.data() as RemoteList)
        changed.push(key)
      }
      // za pierwszym razem scalamy wszystko: liste z chmury i liste z tego urzadzenia
      const keys = first ? new Set([...remote.keys(), ...localSyncedKeys()]) : new Set(changed)
      first = false
      for (const k of keys) void mergeKey(uid, k)
      if (!snap.metadata.hasPendingWrites && !rejected.size) set({ sync: 'ok', lastSync: Date.now() })
    },
    () => {
      // po bledzie Firestore konczy nasluch na dobre - probujemy od nowa
      set({ sync: 'error' })
      snapRetry = setTimeout(() => {
        stopSync()
        if (auth.currentUser?.uid === uid) startSync(u)
      }, RETRY)
    }
  )
  stopLocal = onLocalChange((key) => {
    scheduleMerge(uid, key, 800)
  })
}

function stopSync() {
  stopSnap?.()
  stopLocal?.()
  stopSnap = stopLocal = null
  clearTimeout(snapRetry)
  confirmed.clear()
  rejected.clear()
  for (const t of timers.values()) clearTimeout(t)
  timers.clear()
  remote.clear()
}

// --- logowanie ----------------------------------------------------------------

export const errorCode = (e: unknown) => String((e as { code?: string })?.code || (e as Error)?.message || e)

/**
 * Strona konta wola to, dopoki czeka na logowanie: token App Check musi byc gotowy przed kliknieciem
 * (SDK pobiera go przed otwarciem okienka Google). Przy waznym tokenie nic nie robi.
 */
export async function prepareSignIn(): Promise<void> {
  let done = false
  const slow = setTimeout(() => !done && set({ canSignIn: false }), 300)
  await appCheckSettled()
  done = true
  clearTimeout(slow)
  if (!state.canSignIn) set({ canSignIn: true })
}

export async function signInGoogle(): Promise<void> {
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  await signInWithPopup(auth, provider)
}

/** Wysyla link logowania; adres zostaje w tej przegladarce, zeby nie pytac o niego drugi raz. */
export async function sendEmailLink(email: string, lang: string): Promise<void> {
  auth.languageCode = lang
  await sendSignInLinkToEmail(auth, email, {
    url: `${location.origin}${import.meta.env.BASE_URL}${lang}/konto`,
    handleCodeInApp: true,
  })
  try {
    localStorage.setItem(EMAIL, email)
  } catch {
    /* przy powrocie z linku zapytamy o adres */
  }
}

export const isEmailLink = (href: string) => isSignInWithEmailLink(auth, href)

export function storedEmail(): string {
  try {
    return localStorage.getItem(EMAIL) || ''
  } catch {
    return ''
  }
}

/** Konczy logowanie z linku. Link otwarty w innej przegladarce wymaga wpisania adresu. */
export async function finishEmailLink(href: string, email: string): Promise<void> {
  await signInWithEmailLink(auth, email, href)
  try {
    localStorage.removeItem(EMAIL)
  } catch {
    /* nic */
  }
}

/**
 * Wylogowanie. clearLocal = false: rzeczy zostaja na tym urzadzeniu (wlasny telefon).
 * clearLocal = true: znikaja z urzadzenia (cudzy albo wspolny komputer) - zostaja na koncie.
 */
export async function signOut(clearLocal = false): Promise<void> {
  const u = auth.currentUser
  if (u && clearLocal) {
    // najpierw dosylamy zmiany, ktore jeszcze czekaly na wyslanie
    const pending = [...timers.keys()]
    await Promise.all(pending.map((k) => mergeKey(u.uid, k))).catch(() => {})
  }
  stopSync()
  await fbSignOut(auth)
  if (clearLocal) {
    clearSyncedLocal()
    setLastUid('')
    window.dispatchEvent(new CustomEvent(SYNCED_EVENT))
  }
}

/**
 * Kasuje dane w chmurze i samo konto. Rzeczy na tym urzadzeniu zostaja.
 * Zwraca 'relogin', gdy Firebase wymaga swiezego logowania linkiem.
 */
export async function deleteAccount(): Promise<'done' | 'relogin'> {
  const u = auth.currentUser
  if (!u) return 'done'
  stopSync()
  // po skasowaniu konta rzeczy na urzadzeniu sa juz „niczyje” - nowe konto ma je przyjac
  setLastUid('')
  const docs = await getDocs(collection(db, 'users', u.uid, 'lists'))
  await Promise.all(docs.docs.map((d) => deleteDoc(d.ref)))
  try {
    await deleteUser(u)
  } catch (e) {
    if (errorCode(e) !== 'auth/requires-recent-login') throw e
    if (!toUser(u).google) {
      await fbSignOut(auth)
      return 'relogin'
    }
    await reauthenticateWithPopup(u, new GoogleAuthProvider())
    await deleteUser(u)
  }
  return 'done'
}
