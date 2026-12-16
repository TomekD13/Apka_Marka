import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Usuniecie konta na jednym urzadzeniu nie moze wrocic do chmury z drugiego (test bezpieczenstwa 2026-12-16).
const fb = vi.hoisted(() => ({
  auth: { currentUser: null as unknown },
  onAuth: null as null | ((u: unknown) => void),
  onSnap: null as null | ((s: unknown) => void),
  onSnapError: null as null | (() => void),
  listens: 0,
  setDoc: vi.fn(() => Promise.resolve()),
  signOut: vi.fn(() => Promise.resolve()),
  stopSnap: vi.fn(),
}))
vi.mock('firebase/app', () => ({ initializeApp: () => ({}) }))
vi.mock('firebase/auth', () => ({
  GoogleAuthProvider: class {},
  getAuth: () => fb.auth,
  onAuthStateChanged: (_: unknown, fn: (u: unknown) => void) => { fb.onAuth = fn },
  signOut: fb.signOut,
  deleteUser: vi.fn(), isSignInWithEmailLink: vi.fn(), reauthenticateWithPopup: vi.fn(),
  sendSignInLinkToEmail: vi.fn(), signInWithEmailLink: vi.fn(), signInWithPopup: vi.fn(),
}))
vi.mock('firebase/firestore', () => ({
  initializeFirestore: () => ({}), collection: vi.fn(), deleteDoc: vi.fn(), getDocs: vi.fn(), serverTimestamp: vi.fn(),
  doc: (_: unknown, ...p: string[]) => p.join('/'),
  onSnapshot: (_: unknown, fn: (s: unknown) => void, err: () => void) => { fb.onSnap = fn; fb.onSnapError = err; fb.listens++; return fb.stopSnap },
  setDoc: fb.setDoc,
}))

const KEY = 'zywe-slowo:notes:v1'
const note = { id: 'n1', title: 'a', body: 'b', updatedAt: '2026-12-01T10:00:00Z' }
const snap = (type: string, pending = false, data: unknown = { items: { n1: { v: note, t: 1 } }, d: {} }) => ({
  docChanges: () => [{ type, doc: { id: 'notes:v1', metadata: { hasPendingWrites: pending }, data: () => data } }],
  metadata: { hasPendingWrites: false },
})

async function signedIn(reload: () => Promise<void>) {
  localStorage.setItem(KEY, JSON.stringify([note]))
  const m = await import('./account')
  m.start()
  const user = { uid: 'u1', email: 'x@example.com', providerData: [], reload }
  fb.auth.currentUser = user
  fb.onAuth!(user)
  fb.onSnap!(snap('added'))
  fb.setDoc.mockClear()
}

beforeEach(() => { vi.resetModules(); vi.clearAllMocks(); vi.useFakeTimers(); localStorage.clear() })
afterEach(() => vi.useRealTimers())

describe('konto usuniete na innym urzadzeniu', () => {
  it('nie wysyla danych z powrotem, wylogowuje i zostawia rzeczy na urzadzeniu', async () => {
    await signedIn(() => Promise.reject({ code: 'auth/user-token-expired' }))
    fb.onSnap!(snap('removed'))
    const { saveNote } = await import('./notes')
    saveNote({ title: 'nowa', body: 'po usunieciu' })
    await vi.advanceTimersByTimeAsync(120_000)
    expect(fb.stopSnap).toHaveBeenCalled()
    expect(fb.setDoc).not.toHaveBeenCalled()
    expect(fb.signOut).toHaveBeenCalledTimes(1)
    expect(localStorage.getItem('zywe-slowo:sync:uid')).toBeNull()
    expect(JSON.parse(localStorage.getItem(KEY)!)).toHaveLength(2)
  })

  it('gdy konto jednak istnieje, nie wylogowuje i dalej nic nie wysyla', async () => {
    await signedIn(() => Promise.resolve())
    fb.onSnap!(snap('removed'))
    await vi.advanceTimersByTimeAsync(120_000)
    expect(fb.signOut).not.toHaveBeenCalled()
    expect(fb.setDoc).not.toHaveBeenCalled()
  })

  it('zwykla synchronizacja nadal dziala', async () => {
    await signedIn(() => Promise.resolve())
    const { saveNote } = await import('./notes')
    saveNote({ title: 'nowa', body: 'tresc' })
    await vi.advanceTimersByTimeAsync(1000)
    expect(fb.setDoc).toHaveBeenCalledTimes(1)
  })
})

describe('baza odrzuca zapis', () => {
  async function fresh() {
    localStorage.setItem(KEY, JSON.stringify([note]))
    const m = await import('./account')
    m.start()
    const reload = vi.fn(() => Promise.resolve())
    const user = { uid: 'u1', email: 'x@example.com', providerData: [], reload }
    fb.auth.currentUser = user
    fb.listens = 0
    fb.onAuth!(user)
    return { m, reload }
  }

  it('nowa lista: to nie jest usuniecie konta, zapis ponawia sie po minucie, nie w kolko', async () => {
    const { m, reload } = await fresh()
    fb.setDoc.mockImplementationOnce(() => Promise.reject(new Error('permission-denied')))
    fb.onSnap!({ docChanges: () => [], metadata: { hasPendingWrites: false } })
    // Firestore najpierw pokazuje wlasny, jeszcze niepotwierdzony zapis, a po odmowie go wycofuje
    const sent = (fb.setDoc.mock.calls as unknown[][])[0][1]
    fb.onSnap!(snap('added', true, sent))
    await vi.advanceTimersByTimeAsync(0)
    fb.onSnap!(snap('removed'))
    await vi.advanceTimersByTimeAsync(30_000)
    expect(reload).not.toHaveBeenCalled()
    expect(fb.setDoc).toHaveBeenCalledTimes(1)
    expect(m.getState().sync).toBe('error')
    await vi.advanceTimersByTimeAsync(40_000)
    expect(fb.setDoc).toHaveBeenCalledTimes(2)
    expect(m.getState().sync).toBe('ok')
  })

  it('zerwany nasluch podnosi sie sam', async () => {
    await fresh()
    fb.onSnapError!()
    await vi.advanceTimersByTimeAsync(61_000)
    expect(fb.listens).toBe(2)
  })
})
