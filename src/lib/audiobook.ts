import { useSyncExternalStore } from 'react'
import { mediaUrl } from './media'
import { readList, writeList } from './localStore'
import { claimAudio, onAudioRelease } from './audioFocus'

/**
 * Audiobooki Pozytywnego Audio - odtwarzacz w aplikacji (2026-12-01, prosba Marka).
 *
 * - Nagrania graja prosto z audio.pozytywneaudio.pl (nasza produkcja, oryginaly 128 kb/s stereo - decyzja Marka
 *   2026-12-11). Spis ksiazek: content/pl/audiobooks.json z tools/sync_pozytywne_audio.py. Domyslnie gramy
 *   strumieniowo; ksiazke mozna pobrac na telefon (lib/audiobookOffline.ts) - wtedy service worker gra ja z cache.
 * - Jeden odtwarzacz na cala aplikacje: stan zyje w module, ksiazka gra dalej po zmianie strony, wtedy pod
 *   belka stoi AudiobookMiniBar. Z muzyka do modlitwy wyklucza sie przez lib/audioFocus.ts.
 * - Postep sluchania: lista PROGRESS_KEY (jedna pozycja na ksiazke: rozdzial, sekunda, wysluchane rozdzialy),
 *   zapisywana przez writeList() - z kontem synchronizuje sie miedzy urzadzeniami (isSyncedKey, firestore.rules).
 *   Zeby nie pisac do chmury co kilka sekund, dokladne miejsce idzie najpierw do POS_KEY (tylko to urzadzenie,
 *   co POS_EVERY_MS), a do listy synchronizowanej - przy pauzie, zmianie rozdzialu, schowaniu aplikacji
 *   i co SYNC_EVERY_MS sluchania.
 */

export interface AudioChapter {
  title: string
  url: string
  seconds?: number
  /** rozmiar pliku (do „Pobierz na telefon”) */
  bytes?: number
}

export interface Audiobook {
  slug: string
  title: string
  author: string
  narrator?: string
  description: string
  /** strona ksiazki na pozytywneaudio.pl */
  link?: string
  /** suma okladki (?v=); brak = ksiazka bez okladki */
  cover?: string
  chapters: AudioChapter[]
}

export interface AudiobooksFile {
  source: string
  generatedAt?: string
  /** dzialy jak na stronie Pozytywnego Audio; pusty tytul = „Pozostale” */
  sections?: { title: string; slugs: string[] }[]
  books: Audiobook[]
}

/** Pozycja listy synchronizowanej - jedna na ksiazke. */
export interface BookProgress {
  id: string
  /** indeks rozdzialu, na ktorym sluchacz stanal */
  ch: number
  /** sekunda w tym rozdziale */
  pos: number
  /** indeksy wysluchanych rozdzialow */
  done: number[]
  /** chwila ostatniego sluchania (ms) */
  at: number
}

export const PROGRESS_KEY = 'zywe-slowo:audiobooks:v1'
const POS_KEY = 'zywe-slowo:audiobook-pos:v1'
const PREFS_KEY = 'zywe-slowo:audiobook-prefs:v1'
const POS_EVERY_MS = 5000
const SYNC_EVERY_MS = 120_000
/** rozdzial uznajemy za wysluchany, gdy zostalo mniej niz tyle sekund */
const DONE_LEFT_S = 25
/** tempo 0,5-2x co 5 % (Marek 2026-12-02), jak w odtwarzaczu Czlowieka Nadziei */
export const RATE_STEP = 0.05
export const MIN_RATE = 0.5
export const MAX_RATE = 2
export function clampRate(v: number): number {
  if (!isFinite(v)) return 1
  return Math.min(MAX_RATE, Math.max(MIN_RATE, Math.round(v / RATE_STEP) / Math.round(1 / RATE_STEP)))
}
export const BOOK_SLEEP = [15, 30, 45, 60, 90] as const
export const SKIP_BACK = 15
export const SKIP_FWD = 30

export interface BookState {
  book: Audiobook | null
  ch: number
  playing: boolean
  waiting: boolean
  failed: boolean
  /** biezaca sekunda i dlugosc rozdzialu (z pliku, a do jego wczytania - ze spisu) */
  pos: number
  dur: number
  rate: number
  /** minuty wylacznika, „chapter” = do konca rozdzialu, null = nie wylaczaj */
  sleep: number | 'chapter' | null
  sleepAt: number | null
  progress: BookProgress[]
}

type FinePos = Record<string, { ch: number; pos: number; at: number }>

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* prywatne okno albo brak miejsca - postep zyje do konca wizyty */
  }
}

const savedRate = readJson<{ rate?: number }>(PREFS_KEY, {}).rate
let state: BookState = {
  book: null, ch: 0, playing: false, waiting: false, failed: false, pos: 0, dur: 0,
  rate: typeof savedRate === 'number' ? clampRate(savedRate) : 1,
  sleep: null, sleepAt: null,
  progress: readList<BookProgress>(PROGRESS_KEY),
}
const listeners = new Set<() => void>()
let audio: HTMLAudioElement | null = null
let pendingSeek: number | null = null
let lastFine = 0
let lastSync = 0
let lastPosState = 0
let sleepTimer: number | null = null

function set(patch: Partial<BookState>) {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

// ---------- postep ----------

/** Gdzie sluchacz stanal w danej ksiazce: nowszy z zapisow (to urzadzenie albo konto). */
export function progressOf(slug: string, list: BookProgress[] = state.progress): BookProgress | null {
  const item = list.find((p) => p.id === slug) ?? null
  const fine = readJson<FinePos>(POS_KEY, {})[slug]
  if (fine && (!item || fine.at > item.at)) return { id: slug, ch: fine.ch, pos: fine.pos, done: item?.done ?? [], at: fine.at }
  return item
}

/** Ksiazki zaczete, najnowsze na poczatku (bez wysluchanych do konca). */
export function startedBooks(books: Audiobook[], list: BookProgress[] = state.progress): { book: Audiobook; p: BookProgress }[] {
  return books
    .map((book) => ({ book, p: progressOf(book.slug, list) }))
    .filter((x): x is { book: Audiobook; p: BookProgress } => !!x.p && x.p.done.length < x.book.chapters.length)
    .sort((a, b) => b.p.at - a.p.at)
}

function saveFine() {
  const b = state.book
  if (!b) return
  const all = readJson<FinePos>(POS_KEY, {})
  all[b.slug] = { ch: state.ch, pos: Math.floor(state.pos), at: Date.now() }
  writeJson(POS_KEY, all)
  lastFine = Date.now()
}

function saveSynced(extraDone?: number) {
  const b = state.book
  if (!b) return
  const list = readList<BookProgress>(PROGRESS_KEY)
  const old = list.find((p) => p.id === b.slug)
  const done = new Set(old?.done ?? [])
  if (extraDone != null) done.add(extraDone)
  const item: BookProgress = { id: b.slug, ch: state.ch, pos: Math.floor(state.pos), done: [...done].sort((x, y) => x - y), at: Date.now() }
  const next = [item, ...list.filter((p) => p.id !== b.slug)]
  writeList(PROGRESS_KEY, next)
  saveFine()
  lastSync = Date.now()
  set({ progress: next })
}

/** Zacznij ksiazke od nowa (czysci wysluchane rozdzialy i miejsce). */
export function resetBook(slug: string) {
  const next = readList<BookProgress>(PROGRESS_KEY).filter((p) => p.id !== slug)
  writeList(PROGRESS_KEY, next)
  const all = readJson<FinePos>(POS_KEY, {})
  delete all[slug]
  writeJson(POS_KEY, all)
  set({ progress: next })
}

// postep mogl przyjsc z innego urzadzenia (konto)
if (typeof window !== 'undefined') {
  window.addEventListener('zywe-slowo:synced', () => set({ progress: readList<BookProgress>(PROGRESS_KEY) }))
  // telefon chowa aplikacje - to moze byc ostatnia chwila na zapis
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && state.book) saveSynced()
  })
}

// ---------- odtwarzacz ----------

export function coverUrl(book: Audiobook, size: 'm' | 'd'): string | null {
  return book.cover ? mediaUrl(`media/audiobooki/${book.slug}_${size}.webp`) + `?v=${book.cover}` : null
}

function el(): HTMLAudioElement {
  if (audio) return audio
  const a = new Audio()
  a.preload = 'metadata'
  a.addEventListener('playing', () => set({ playing: true, waiting: false, failed: false }))
  a.addEventListener('pause', () => {
    set({ playing: false, waiting: false })
    if (state.book) saveSynced()
  })
  a.addEventListener('waiting', () => set({ waiting: true }))
  a.addEventListener('error', () => {
    if (a.getAttribute('src')) set({ playing: false, waiting: false, failed: true })
  })
  a.addEventListener('loadedmetadata', () => {
    a.playbackRate = state.rate
    if (pendingSeek != null && pendingSeek < a.duration - 1) a.currentTime = pendingSeek
    pendingSeek = null
    set({ dur: a.duration || state.dur })
  })
  a.addEventListener('timeupdate', onTime)
  a.addEventListener('ended', onEnded)
  audio = a
  return a
}

function chapterDur(book: Audiobook, ch: number): number {
  return book.chapters[ch]?.seconds ?? 0
}

function mediaSession() {
  const ms = typeof navigator !== 'undefined' ? navigator.mediaSession : undefined
  const b = state.book
  if (!ms || !b) return
  try {
    const art = coverUrl(b, 'd')
    ms.metadata = new MediaMetadata({
      title: b.chapters[state.ch]?.title ?? b.title,
      artist: b.author,
      album: b.title,
      artwork: art ? [{ src: art, type: 'image/webp' }] : [{ src: `${import.meta.env.BASE_URL}pwa-512.png`, sizes: '512x512', type: 'image/png' }],
    })
    ms.setActionHandler('play', () => resume())
    ms.setActionHandler('pause', () => pause())
    ms.setActionHandler('stop', () => stop())
    ms.setActionHandler('seekbackward', () => skipBy(-SKIP_BACK))
    ms.setActionHandler('seekforward', () => skipBy(SKIP_FWD))
    ms.setActionHandler('seekto', (d) => { if (d.seekTime != null) seek(d.seekTime) })
    ms.setActionHandler('previoustrack', state.ch > 0 ? () => playChapter(state.ch - 1) : null)
    ms.setActionHandler('nexttrack', state.ch < b.chapters.length - 1 ? () => playChapter(state.ch + 1) : null)
  } catch {
    /* starsza przegladarka bez MediaMetadata albo bez niektorych akcji */
  }
}

function load(book: Audiobook, ch: number, pos: number) {
  const a = el()
  if (state.book && (state.book.slug !== book.slug || state.ch !== ch)) saveSynced()
  pendingSeek = pos > 0 ? pos : null
  a.src = book.chapters[ch].url
  a.playbackRate = state.rate
  set({ book, ch, pos, dur: chapterDur(book, ch), failed: false, waiting: true })
  if (state.sleep === 'chapter') setSleep(null)
  mediaSession()
  play()
}

function play() {
  const a = el()
  claimAudio('book')
  a.play()?.catch(() => set({ playing: false, waiting: false }))
}

/**
 * Glowny przycisk przy ksiazce: ta sama ksiazka - pauza / wznowienie; inna - otwiera ja tam, gdzie
 * sluchacz skonczyl (albo od podanego rozdzialu).
 */
export function playBook(book: Audiobook, ch?: number) {
  if (state.book?.slug === book.slug && audio?.getAttribute('src') && (ch == null || ch === state.ch)) {
    if (audio.paused) resume()
    else pause()
    return
  }
  const p = progressOf(book.slug)
  if (ch != null) {
    load(book, ch, p && p.ch === ch && !p.done.includes(ch) ? p.pos : 0)
    return
  }
  if (!p) return load(book, 0, 0)
  // ostatni rozdzial wysluchany - nastepny niewysluchany albo od poczatku
  if (p.done.includes(p.ch)) {
    const next = book.chapters.findIndex((_, i) => i > p.ch && !p.done.includes(i))
    return load(book, next >= 0 ? next : 0, 0)
  }
  load(book, Math.min(p.ch, book.chapters.length - 1), p.pos)
}

export function playChapter(ch: number) {
  const b = state.book
  if (!b || ch < 0 || ch >= b.chapters.length) return
  load(b, ch, 0)
}

export function resume() {
  const a = audio
  if (!a || !a.getAttribute('src')) return
  set({ failed: false })
  mediaSession()
  play()
}

export function pause() {
  audio?.pause()
}

export function seek(sec: number) {
  const a = audio
  if (!a) return
  const max = a.duration || state.dur
  const t = Math.max(0, max ? Math.min(max - 0.5, sec) : sec)
  a.currentTime = t
  set({ pos: t })
}

export function skipBy(delta: number) {
  seek((audio?.currentTime ?? state.pos) + delta)
}

export function setRate(value: number) {
  const rate = clampRate(value)
  if (audio) audio.playbackRate = rate
  writeJson(PREFS_KEY, { rate })
  set({ rate })
}

/** Zatrzymaj i zamknij odtwarzacz (x) - miejsce zostaje zapisane. */
export function stop() {
  if (state.book) saveSynced()
  if (audio) {
    audio.pause()
    audio.removeAttribute('src')
    audio.load()
  }
  setSleep(null)
  set({ book: null, playing: false, waiting: false, failed: false, pos: 0, dur: 0 })
}

function onTime() {
  const a = audio
  if (!a || !state.book) return
  const pos = a.currentTime
  set({ pos, dur: a.duration || state.dur })
  const now = Date.now()
  if (now - lastFine > POS_EVERY_MS) saveFine()
  if (!a.paused && now - lastSync > SYNC_EVERY_MS) saveSynced()
  const ms = navigator.mediaSession
  if (ms?.setPositionState && a.duration && isFinite(a.duration) && now - lastPosState > 4000) {
    lastPosState = now
    try {
      ms.setPositionState({ duration: a.duration, position: Math.min(pos, a.duration), playbackRate: a.playbackRate })
    } catch {
      /* przegladarka bez pozycji na ekranie blokady */
    }
  }
  if (state.sleepAt != null && now >= state.sleepAt) {
    setSleep(null)
    a.pause()
  }
}

function onEnded() {
  const b = state.book
  if (!b) return
  const ch = state.ch
  set({ pos: 0 })
  saveSynced(ch)
  if (state.sleep === 'chapter') {
    setSleep(null)
    set({ playing: false })
    return
  }
  if (ch < b.chapters.length - 1) load(b, ch + 1, 0)
  else set({ playing: false })
}

/** „Wyłącz po”: minuty, „chapter” (koniec rozdzialu) albo null. */
export function setSleep(v: number | 'chapter' | null) {
  if (sleepTimer != null) window.clearTimeout(sleepTimer)
  sleepTimer = null
  if (typeof v === 'number') {
    const at = Date.now() + v * 60_000
    // timeupdate pilnuje tego na zablokowanym telefonie, timer - gdy ksiazka stoi na pauzie
    sleepTimer = window.setTimeout(() => {
      audio?.pause()
      setSleep(null)
    }, v * 60_000)
    set({ sleep: v, sleepAt: at })
  } else set({ sleep: v, sleepAt: null })
}

// muzyka do modlitwy zaczela grac - ksiazka staje i zamyka pasek, miejsce zostaje zapisane
onAudioRelease('book', () => {
  if (state.book) stop()
})

// tuz przed koncem rozdzialu (np. sluchacz przewinal) tez zaliczamy go jako wysluchany
setInterval(() => {
  const a = audio
  const b = state.book
  if (!a || !b || a.paused || !a.duration) return
  if (a.duration - a.currentTime < DONE_LEFT_S && !progressOf(b.slug)?.done.includes(state.ch)) saveSynced(state.ch)
}, 5000)

function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function useAudiobook(): BookState {
  return useSyncExternalStore(subscribe, () => state, () => state)
}

/** 3725 -> „1:02:05”, 313 -> „5:13” */
export function clock(sec: number): string {
  const s = Math.max(0, Math.floor(sec || 0))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

/** laczny czas ksiazki: „4 godz. 48 min” / „52 min”; null, gdy spis nie zna dlugosci */
export function bookLength(book: Audiobook): number | null {
  const known = book.chapters.filter((c) => c.seconds)
  if (!known.length) return null
  return book.chapters.reduce((s, c) => s + (c.seconds ?? 0), 0)
}
