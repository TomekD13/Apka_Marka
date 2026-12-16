import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { FirebaseApp } from 'firebase/app'
import { TOKEN_PAUSE, TOKEN_WAIT, withTimeout, type TokenProvider } from './appCheck'

const app = { name: '[DEFAULT]' } as FirebaseApp
const inner = (getToken: TokenProvider['getToken']) => ({ initialize: vi.fn(), isEqual: () => false, getToken: vi.fn(getToken) })
const never = () => new Promise<never>(() => {})

function scriptError() {
  const s = document.createElement('script')
  s.type = 'text/plain' // jsdom ma go nie pobierac
  s.src = 'https://www.google.com/recaptcha/enterprise.js?render=explicit'
  document.head.appendChild(s)
  s.dispatchEvent(new Event('error'))
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('App Check z limitem czasu', () => {
  it('oddaje token, gdy reCAPTCHA dziala', async () => {
    const p = withTimeout(inner(async () => 'token'))
    p.initialize(app)
    await expect(p.getToken()).resolves.toBe('token')
  })

  it('zablokowana reCAPTCHA konczy sie bledem, a kolejne zapytania juz nie czekaja', async () => {
    const i = inner(never)
    const p = withTimeout(i)
    p.initialize(app)
    const first = expect(p.getToken()).rejects.toThrow('nie odpowiada')
    await vi.advanceTimersByTimeAsync(TOKEN_WAIT)
    await first
    await expect(p.getToken()).rejects.toThrow('przerwa')
    expect(i.getToken).toHaveBeenCalledTimes(1)
  })

  it('blad wczytania skryptu nie czeka do limitu, a po przerwie skrypt wczytuje sie od nowa', async () => {
    let up = false
    const i = inner(() => (up ? Promise.resolve('token') : never()))
    const p = withTimeout(i)
    p.initialize(app)
    const first = expect(p.getToken()).rejects.toThrow('zablokowana')
    scriptError()
    await first
    await vi.advanceTimersByTimeAsync(TOKEN_PAUSE)
    up = true
    await expect(p.getToken()).resolves.toBe('token')
    expect(i.initialize).toHaveBeenCalledTimes(2)
  })

  it('wolna siec: spozniony token konczy przerwe, a drugi skrypt nie powstaje', async () => {
    let give: (t: unknown) => void = () => {}
    const i = inner(() => new Promise((r) => { give = r }))
    const p = withTimeout(i)
    p.initialize(app)
    const first = expect(p.getToken()).rejects.toThrow('nie odpowiada')
    await vi.advanceTimersByTimeAsync(TOKEN_WAIT)
    await first
    const token = { token: 'x', expireTimeMillis: Date.now() + 3_600_000 }
    give(token)
    await vi.advanceTimersByTimeAsync(0)
    await expect(p.getToken()).resolves.toBe(token)
    expect(i.getToken).toHaveBeenCalledTimes(1)
    expect(i.initialize).toHaveBeenCalledTimes(1)
  })

  it('powrot internetu konczy przerwe od razu', async () => {
    let up = false
    const p = withTimeout(inner(() => (up ? Promise.resolve('token') : never())))
    p.initialize(app)
    p.getToken().catch(() => {})
    await vi.advanceTimersByTimeAsync(TOKEN_WAIT)
    up = true
    window.dispatchEvent(new Event('online'))
    await expect(p.getToken()).resolves.toBe('token')
  })

  it('blad reCAPTCHA przechodzi dalej bez przerwy', async () => {
    const i = inner(() => Promise.reject(new Error('recaptcha-error')))
    const p = withTimeout(i)
    p.initialize(app)
    await expect(p.getToken()).rejects.toThrow('recaptcha-error')
    await expect(p.getToken()).rejects.toThrow('recaptcha-error')
    expect(i.getToken).toHaveBeenCalledTimes(2)
  })
})
