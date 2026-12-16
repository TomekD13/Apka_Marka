// Konfiguracja projektu Firebase `jest-nadzieja` (konsola: jestnadzieja2).
// Te dane sa jawne z zalozenia - to identyfikator projektu, nie haslo.
// Dostepu do danych pilnuja reguly Firestore i lista dozwolonych domen w konsoli.
// Opis calosci: _PROPOZYCJA_konta-i-powiadomienia.md

export const firebaseConfig = {
  apiKey: 'AIzaSyA-Pd0VvCWIR2D63QuOqqynGEU-7x3wxRM',
  authDomain: 'jest-nadzieja.firebaseapp.com',
  projectId: 'jest-nadzieja',
  storageBucket: 'jest-nadzieja.firebasestorage.app',
  messagingSenderId: '678292471113',
  appId: '1:678292471113:web:407927bac6802b7ca8ee98',
}

/**
 * Klucz witryny reCAPTCHA Enterprise dla App Check (jawny, jak apiKey; dziala tylko na naszej domenie).
 * Pusty = App Check wylaczony. Opis: lib/appCheck.ts.
 */
export const appCheckSiteKey: string = ''

export const APP_CHECK_ENABLED =
  appCheckSiteKey !== '' && (import.meta.env.DEV || location.hostname === 'jestnadzieja.adwent.pl')
