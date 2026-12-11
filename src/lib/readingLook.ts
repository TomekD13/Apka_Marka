// Wyglad tekstu do czytania: czcionka i tlo (Marek 2026-12-11).
// Obok wielkosci tekstu (lib/fontScale.ts) - ten sam pomysl: jeden wybor na
// urzadzenie, obowiazuje we wszystkich modulach naraz.
//
// Wybor trafia do atrybutow na <html>: data-reading-font i data-reading-bg.
// Reszte robi CSS (src/index.css, sekcja „Wyglad tekstu do czytania”):
// czcionka podmienia zmienna --font-reading, a tlo zamienia tresc .reading
// w „kartke” z dobranym kolorem liter. Zmieniaja go dwie drogi - przycisk „Aa”
// przy A- / A+ (components/FontScale.tsx) i Ustawienia - dlatego stan siedzi
// tutaj, w sklepiku z subskrypcja, jak skala tekstu.

export type ReadingFont = 'baskerville' | 'literata' | 'opensans' | 'atkinson' | 'lexend'
export type ReadingBg = 'auto' | 'white' | 'sepia' | 'gray' | 'night' | 'contrast'

// Newsreader zdjety z listy 11.12 (Marek: jedna szeryfowa mniej, jedna pogrubiona wiecej) -
// zostaje tylko jako czcionka do czytania zestawu Outfit w Ustawieniach.
export const READING_FONTS: { id: ReadingFont; name: string; family: string; weight?: number }[] = [
  { id: 'baskerville', name: 'Libre Baskerville', family: "'Libre Baskerville', Georgia, serif" },
  { id: 'literata', name: 'Literata', family: 'Literata, Georgia, serif' },
  { id: 'opensans', name: 'Open Sans', family: "'Open Sans', Arial, sans-serif" },
  { id: 'atkinson', name: 'Atkinson Hyperlegible', family: "'Atkinson Hyperlegible', Arial, sans-serif" },
  { id: 'lexend', name: 'Lexend', family: 'Lexend, Arial, sans-serif', weight: 600 },
]

/** Probki do przyciskow - te same kolory co w index.css (--rd-bg / --rd-fg). */
export const READING_BGS: { id: ReadingBg; bg: string; fg: string }[] = [
  { id: 'auto', bg: '', fg: '' },
  { id: 'white', bg: '#ffffff', fg: '#1b1b1b' },
  { id: 'sepia', bg: '#f4ecd8', fg: '#3d3021' },
  { id: 'gray', bg: '#e3e6e9', fg: '#22262b' },
  { id: 'night', bg: '#1e2329', fg: '#dde2e8' },
  { id: 'contrast', bg: '#000000', fg: '#ffe866' },
]

const FONT_KEY = 'zs.readingFont'
const BG_KEY = 'zs.readingBg'

function read<T extends string>(key: string, allowed: readonly T[]): T | null {
  try {
    const raw = localStorage.getItem(key) as T | null
    return raw && allowed.includes(raw) ? raw : null
  } catch {
    return null
  }
}

function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    /* wybor zyje wtedy tylko do konca wizyty */
  }
}

/** null = czcionka z zestawu w Ustawieniach (Libre Baskerville albo Newsreader). */
let font: ReadingFont | null = read(FONT_KEY, READING_FONTS.map((f) => f.id))
let bg: ReadingBg = read(BG_KEY, READING_BGS.map((b) => b.id)) ?? 'auto'
let snapshot = { font, bg }
const subs = new Set<() => void>()

function apply() {
  const root = document.documentElement
  if (font) root.dataset.readingFont = font
  else delete root.dataset.readingFont
  if (bg !== 'auto') root.dataset.readingBg = bg
  else delete root.dataset.readingBg
}

function changed() {
  snapshot = { font, bg }
  apply()
  subs.forEach((fn) => fn())
}

export function getReadingLook() {
  return snapshot
}

export function subscribeReadingLook(fn: () => void): () => void {
  subs.add(fn)
  return () => {
    subs.delete(fn)
  }
}

export function setReadingFont(next: ReadingFont | null) {
  font = next
  write(FONT_KEY, next)
  changed()
}

export function setReadingBg(next: ReadingBg) {
  bg = next
  write(BG_KEY, next === 'auto' ? null : next)
  changed()
}

/** Ustawia zapamietany wyglad na starcie, przed pierwszym renderem. */
export function initReadingLook() {
  apply()
}
