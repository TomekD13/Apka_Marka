import { useSyncExternalStore } from 'react'
import type { Audiobook } from './audiobook'

/**
 * Audiobooki na telefonie (decyzja Marka 2026-12-11): przycisk „Pobierz na telefon” przy ksiazce
 * i strona „Pobrane na telefon” (/pl/pobrane), na ktorej mozna to usunac.
 *
 * - Rozdzialy leza w Cache Storage BOOK_CACHE, kluczem jest adres nagrania. Service worker (vite.config.ts,
 *   CacheFirst + rangeRequests) gra je stamtad, takze bez internetu i z przewijaniem.
 * - Nagrania sa na audio.pozytywneaudio.pl. Zapis z innej domeny wymaga naglowka CORS – od 2026-12-11 serwer
 *   PA go wysyla (.htaccess). Bez niego fetch() sie nie uda i ksiazka zwyczajnie gra z sieci.
 * - Pobieramy rozdzial po rozdziale, jedna ksiazka naraz; przerwane pobieranie zostawia gotowe rozdzialy
 *   („Dokoncz pobieranie”). Rozdzial ląduje w cache dopiero w calosci (Cache.put czeka na koniec odpowiedzi).
 * - Ksiazke rozpoznajemy po katalogu w adresie: …/audiobooki/<slug>/NNN.mp3 – bez wczytywania spisu.
 */

export const BOOK_CACHE = 'audiobooki'

export interface SavedBook {
  /** zapisane rozdzialy (adresy) */
  urls: string[]
  bytes: number
}

export interface DownloadJob {
  slug: string
  /** rozdzial, ktory sie wlasnie pobiera (0..) */
  ch: number
  of: number
  /** bajty pobrane w tej sesji pobierania i ile jest do pobrania (gdy spis zna rozmiary) */
  got: number
  need: number
}

export interface OfflineState {
  supported: boolean
  saved: Record<string, SavedBook>
  job: DownloadJob | null
  /** ostatnia nieudana proba: ksiazka i powod */
  error: { slug: string; reason: 'network' | 'space' } | null
}

let state: OfflineState = {
  supported: typeof caches !== 'undefined',
  saved: {},
  job: null,
  error: null,
}
const listeners = new Set<() => void>()
let abort: AbortController | null = null

function set(patch: Partial<OfflineState>) {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

/** Katalog ksiazki z adresu nagrania: …/audiobooki/<slug>/001.mp3 -> <slug>. */
export function slugOfUrl(url: string): string | null {
  try {
    const parts = new URL(url).pathname.split('/')
    const i = parts.lastIndexOf('audiobooki')
    return i >= 0 && i + 2 === parts.length - 1 && parts[i + 1] ? parts[i + 1] : null
  } catch {
    return null
  }
}

/** „244 MB”, „1,2 GB” */
export function sizeLabel(bytes: number): string {
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(1).replace('.', ',')} GB`
  return `${Math.max(1, Math.round(bytes / 1e6))} MB`
}

/** Rozmiar ksiazki ze spisu (pole bytes rozdzialow); null, gdy spis go nie zna. */
export function bookBytes(book: Audiobook): number | null {
  let sum = 0
  for (const c of book.chapters) {
    if (!c.bytes) return null
    sum += c.bytes
  }
  return sum
}

/** Ile rozdzialow tej ksiazki jest na telefonie. */
export function savedCount(book: Audiobook, saved: Record<string, SavedBook> = state.saved): number {
  const urls = new Set(saved[book.slug]?.urls ?? [])
  return book.chapters.filter((c) => urls.has(absolute(c.url))).length
}

function absolute(url: string): string {
  return new URL(url, location.href).href
}

/** Przeczytaj z Cache Storage, co jest zapisane (rozmiar z naglowka Content-Length zapisanej odpowiedzi). */
export async function refreshOffline() {
  if (!state.supported) return
  try {
    const c = await caches.open(BOOK_CACHE)
    const saved: Record<string, SavedBook> = {}
    for (const req of await c.keys()) {
      const slug = slugOfUrl(req.url)
      if (!slug) continue
      const r = await c.match(req)
      const b = (saved[slug] ??= { urls: [], bytes: 0 })
      b.urls.push(req.url)
      b.bytes += Number(r?.headers.get('content-length') || 0)
    }
    set({ saved })
  } catch {
    /* prywatne okno albo przegladarka bez Cache Storage */
  }
}

function isQuota(e: unknown): boolean {
  return e instanceof DOMException && (e.name === 'QuotaExceededError' || e.code === 22)
}

/** Pobierz brakujace rozdzialy ksiazki. Jedna ksiazka naraz; druga proba w trakcie nic nie robi. */
export async function downloadBook(book: Audiobook) {
  if (!state.supported || state.job) return
  // prosba, zeby przegladarka nie sprzatala tych danych sama (Chrome zgadza sie zwlaszcza dla zainstalowanej aplikacji)
  try { void navigator.storage?.persist?.() } catch { /* brak API */ }
  const ctrl = new AbortController()
  abort = ctrl
  const total = bookBytes(book)
  set({ job: { slug: book.slug, ch: 0, of: book.chapters.length, got: 0, need: 0 }, error: null })
  try {
    const c = await caches.open(BOOK_CACHE)
    const missing: number[] = []
    for (let i = 0; i < book.chapters.length; i++) {
      if (!(await c.match(absolute(book.chapters[i].url)))) missing.push(i)
    }
    const need = total == null ? 0 : missing.reduce((s, i) => s + (book.chapters[i].bytes ?? 0), 0)
    let got = 0
    for (const i of missing) {
      if (ctrl.signal.aborted) break
      const url = absolute(book.chapters[i].url)
      set({ job: { slug: book.slug, ch: i, of: book.chapters.length, got, need } })
      const res = await fetch(url, { mode: 'cors', signal: ctrl.signal })
      if (res.status !== 200 || !res.body) throw new Error(`HTTP ${res.status}`)
      // licznik postepu czyta kopie odpowiedzi, a do cache idzie oryginal
      const counter = res.clone().body!.getReader()
      const start = got
      const counting = (async () => {
        for (;;) {
          const { done, value } = await counter.read()
          if (done) break
          got += value.byteLength
          set({ job: { slug: book.slug, ch: i, of: book.chapters.length, got, need } })
        }
      })()
      await Promise.all([c.put(url, res), counting])
      got = start + (Number(res.headers.get('content-length')) || got - start)
      await refreshOffline()
    }
  } catch (e) {
    if (!ctrl.signal.aborted) set({ error: { slug: book.slug, reason: isQuota(e) ? 'space' : 'network' } })
  } finally {
    abort = null
    set({ job: null })
    await refreshOffline()
  }
}

/** Przerwij pobieranie; gotowe rozdzialy zostaja. */
export function cancelDownload() {
  abort?.abort()
}

/** Usun ksiazke z telefonu. */
export async function deleteBook(slug: string) {
  if (!state.supported) return
  if (state.job?.slug === slug) cancelDownload()
  try {
    const c = await caches.open(BOOK_CACHE)
    for (const req of await c.keys()) {
      if (slugOfUrl(req.url) === slug) await c.delete(req)
    }
  } catch {
    /* nic do usuniecia */
  }
  if (state.error?.slug === slug) set({ error: null })
  await refreshOffline()
}

/** Usun wszystkie pobrane audiobooki. */
export async function deleteAllBooks() {
  if (!state.supported) return
  cancelDownload()
  try {
    await caches.delete(BOOK_CACHE)
  } catch {
    /* nic do usuniecia */
  }
  set({ saved: {}, error: null })
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function useOffline(): OfflineState {
  return useSyncExternalStore(subscribe, () => state, () => state)
}
