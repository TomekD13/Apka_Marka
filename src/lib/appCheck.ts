// Firebase App Check: baza i logowanie maja przyjmowac tylko zapytania z naszej strony, nie ze skryptow.
// Potwierdza to reCAPTCHA Enterprise (bez zagadek, w tle). Laduje sie razem z lib/account.ts, czyli tylko
// na stronie konta i u zalogowanych. Wlacza sie kluczem witryny w firebaseConfig.ts.
//
// SDK (12.19) nie obsluguje bledu wczytania reCAPTCHA: przy blokerze reklam albo bez sieci obietnica tokenu
// nigdy sie nie konczy, a Auth i Firestore czekaja na nia BEZ KONCA, takze bez egzekwowania App Check.
// Dlatego dostawca jest owiniety limitem czasu: po nim SDK wysyla zapytanie bez waznego tokenu.

import type { FirebaseApp } from 'firebase/app'
import { ReCaptchaEnterpriseProvider, getToken, initializeAppCheck, type AppCheck, type AppCheckOptions } from 'firebase/app-check'
import { APP_CHECK_ENABLED, appCheckSiteKey } from './firebaseConfig'

/** Metody dostawcy, ktorych uzywa SDK (w publicznych typach sa pominiete). */
export interface TokenProvider {
  initialize(app: FirebaseApp): void
  getToken(isLimitedUse?: boolean): Promise<unknown>
  isEqual(other: unknown): boolean
}

export const TOKEN_WAIT = 10_000
/** Po nieudanej probie nie wstrzymujemy kazdego kolejnego zapytania. */
export const TOKEN_PAUSE = 5 * 60_000

type Token = { expireTimeMillis?: number }
const isRecaptcha = (el: unknown): el is HTMLScriptElement =>
  el instanceof HTMLScriptElement && el.src.includes('/recaptcha/enterprise.js')

export function withTimeout(inner: TokenProvider): TokenProvider {
  let app: FirebaseApp | null = null
  let pausedUntil = 0
  let scriptFailed = false
  let late: Token | null = null // token, ktory przyszedl juz po limicie czasu
  let giveUp: ((e: Error) => void) | null = null

  window.addEventListener('online', () => { pausedUntil = 0 })
  // bloker albo brak sieci: blad wczytania skryptu widac od razu, nie trzeba czekac do limitu
  window.addEventListener('error', (e) => {
    if (!isRecaptcha(e.target)) return
    e.target.remove()
    scriptFailed = true
    pausedUntil = Date.now() + TOKEN_PAUSE
    giveUp?.(new Error('app-check: reCAPTCHA zablokowana'))
  }, true)

  const provider: TokenProvider = {
    initialize(a) {
      app = a
      inner.initialize(a)
    },
    isEqual: (other) => other === provider,
    async getToken(isLimitedUse) {
      if (late) {
        const token = late
        late = null
        if ((token.expireTimeMillis ?? 0) > Date.now() + 60_000) return token
      }
      if (Date.now() < pausedUntil) throw new Error('app-check: przerwa po nieudanej probie')
      // SDK wczytuje skrypt tylko raz. Ponawiamy wylacznie po bledzie wczytania - drugi skrypt obok
      // wolno ladujacego sie pierwszego probowalby zbudowac ten sam widzet dwa razy.
      if (scriptFailed && app) {
        scriptFailed = false
        document.getElementById(`fire_app_check_${app.name}`)?.remove()
        inner.initialize(app)
      }
      let timer: ReturnType<typeof setTimeout> | undefined
      let over = false
      const limit = new Promise<never>((_, reject) => {
        giveUp = reject
        timer = setTimeout(() => {
          pausedUntil = Date.now() + TOKEN_PAUSE
          reject(new Error('app-check: reCAPTCHA nie odpowiada'))
        }, TOKEN_WAIT)
      })
      const pending = inner.getToken(isLimitedUse)
      pending.then((t) => {
        if (!over) return
        pausedUntil = 0
        if (!isLimitedUse) late = t as Token
      }, () => {})
      try {
        return await Promise.race([pending, limit])
      } finally {
        over = true
        giveUp = null
        clearTimeout(timer)
      }
    },
  }
  return provider
}

let appCheck: AppCheck | null = null

/** Ma wazny token albo wiadomo, ze go nie bedzie. Przy waznym tokenie konczy sie od razu. */
export function appCheckSettled(): Promise<void> {
  return appCheck ? getToken(appCheck).then(() => undefined, () => undefined) : Promise.resolve()
}

/**
 * Wlacza App Check. Wolac zaraz po initializeApp, przed getAuth i Firestore.
 * Obietnica konczy sie, gdy pierwszy token jest gotowy albo wiadomo, ze go nie bedzie. Dopiero wtedy wolno
 * otworzyc okienko Google: SDK czeka na token przed window.open, a spoznione okienko blokuje przegladarka.
 */
export function startAppCheck(app: FirebaseApp): Promise<void> {
  if (!APP_CHECK_ENABLED) return Promise.resolve()
  // localhost: token wypisany w konsoli przegladarki dodaje sie w Firebase (App Check > Manage debug tokens)
  if (import.meta.env.DEV) (self as { FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN = true
  try {
    const inner = new ReCaptchaEnterpriseProvider(appCheckSiteKey) as unknown as TokenProvider
    appCheck = initializeAppCheck(app, {
      provider: withTimeout(inner) as unknown as AppCheckOptions['provider'],
      // bez odswiezania w tle: token powstaje, gdy jest potrzebny (kazdy to platna ocena ponad 10 tys. miesiecznie)
      isTokenAutoRefreshEnabled: false,
    })
    return appCheckSettled()
  } catch {
    return Promise.resolve() // App Check nie moze zatrzymac logowania
  }
}
