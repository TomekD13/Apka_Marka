import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// Node 25+ ma wlasny globalny localStorage/sessionStorage (webstorage), ktory bez --localstorage-file
// zwraca undefined i przeslania ten z jsdom. Przywracamy pamiec z jsdom, zeby testy dzialaly
// tak samo na starszym i nowszym Node.
const dom = (globalThis as { jsdom?: { window: Window } }).jsdom
if (dom) {
  for (const name of ['localStorage', 'sessionStorage'] as const) {
    Object.defineProperty(globalThis, name, { configurable: true, get: () => dom.window[name] })
  }
}

afterEach(() => cleanup())
