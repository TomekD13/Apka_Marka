import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Usuniecie konta na jednym urzadzeniu nie moze wrocic do chmury z drugiego (test bezpieczenstwa 2026-12-16).
const fb = vi.hoisted(() => ({
  auth: { currentUser: null as unknown },
  onAuth: null as null | ((u: unknown) => void),
  onSnap: null as null | ((s: unknown) => void),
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
  onSnapshot: (_: unknown, fn: (s: unknown) => void) => { fb.onSnap = fn; return fb.stopSnap },
  setDoc: fb.setDoc,
}))

const KEY = 'zywe-slowo:notes:v1'
const note = { id: 'n1', title: 'a', body: 'b', updatedAt: '2026-12-01T10:00:00Z' }
const snap = (type: string) => ({
  docChanges: () => [{ type, doc: { id: 'notes:v1', data: () => ({ items: { n1: { v: note, t: 1 } }, d: {} }) } }],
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
