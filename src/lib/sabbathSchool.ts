// Szkoła Biblijna (szkola sobotnia) prowadzi Adventech - my tylko kierujemy do
// wlasciwego tygodnia. API jest publiczne i ma otwarty CORS, wiec biezacy kwartal
// i lekcje wyliczamy w locie; nic nie trzeba aktualizowac przy zmianie kwartalu.
import type { SabbathExtra } from '../types'

const API = 'https://sabbath-school.adventech.io/api/v2'
const WEB = 'https://sabbath-school.adventech.io'
/** Gdy sieci nie ma albo API sie zmieni - strona jezykowa Adventech. */
export const fallbackUrl = (lang: string) => `${WEB}/${lang}/`

interface Period {
  id: string
  title?: string
  human_date?: string
  start_date?: string
  end_date?: string
}

export interface CurrentLesson {
  url: string
  quarterTitle?: string
  lessonTitle?: string
  lessonNo?: string
  humanDate?: string
  /** zakres dat tygodnia, np. „10–16 października” */
  weekRange?: string
  /** temat dnia z lekcji (Adventech: lessons/<id>/index.json -> days) */
  dayTitle?: string
}

/** „10–16 października” albo „26 września – 2 października”. */
export function formatRange(start?: string, end?: string, lang = 'pl'): string | undefined {
  const a = parseDate(start)
  const b = parseDate(end)
  if (a === null || b === null) return undefined
  const fmt = (t: number) => new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(t)
  const da = new Date(a)
  const db = new Date(b)
  return da.getUTCMonth() === db.getUTCMonth() ? `${da.getUTCDate()}–${fmt(b)}` : `${fmt(a)} – ${fmt(b)}`
}

/** Daty z API sa w formacie DD/MM/YYYY. */
function parseDate(s?: string): number | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s || '')
  if (!m) return null
  return Date.UTC(+m[3], +m[2] - 1, +m[1])
}

/**
 * Adventech publikuje nową lekcję już w sobotę. Do godziny 16:00 pokazujemy
 * jednak materiał omawiany tego dnia w zborze, czyli lekcję z kończącego się
 * tygodnia. Godzina jest odczytywana w lokalnym czasie urządzenia.
 */
export function lessonDayUTC(now = new Date()): number {
  const d = new Date(now)
  if (d.getDay() === 6 && d.getHours() < 16) d.setDate(d.getDate() - 1)
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())
}

/** Okres obejmujacy dzisiejszy dzien; gdy zaden - pierwszy z listy (API zwraca najnowsze najpierw). */
function pickCurrent<T extends Period>(items: T[]): T | undefined {
  const today = lessonDayUTC()
  const hit = items.find((it) => {
    const from = parseDate(it.start_date)
    const to = parseDate(it.end_date)
    return from !== null && to !== null && from <= today && today <= to
  })
  return hit || items[0]
}

async function getJSON<T>(url: string, signal: AbortSignal): Promise<T> {
  // 'no-cache': pytaj serwer, czy lista sie nie zmienila - bez naglowka Cache-Control
  // przegladarka potrafi trzymac stara liste kwartalow i pokazywac lekcje z poprzedniego
  const res = await fetch(url, { signal, cache: 'no-cache' })
  if (!res.ok) throw new Error(`${url} -> ${res.status}`)
  return (await res.json()) as T
}

/**
 * Znajduje lekcje na biezacy tydzien. Rzuca wyjatkiem, gdy nie da sie ustalic -
 * wolajacy ma wtedy uzyc fallbackUrl(lang).
 */
export async function findCurrentLesson(lang: string, timeoutMs = 6000): Promise<CurrentLesson> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const quarters = await getJSON<Period[]>(`${API}/${lang}/quarterlies/index.json`, ctrl.signal)
    const quarter = pickCurrent(quarters)
    if (!quarter?.id) throw new Error('brak kwartalu')

    const lessons = await getJSON<Period[]>(
      `${API}/${lang}/quarterlies/${quarter.id}/lessons/index.json`,
      ctrl.signal
    )
    const lesson = pickCurrent(lessons)
    if (!lesson?.id) throw new Error('brak lekcji')

    // temat dnia - dodatek: bez niego karta dziala dalej
    let dayTitle: string | undefined
    try {
      const detail = await getJSON<{ days?: (Period & { date?: string })[] }>(
        `${API}/${lang}/quarterlies/${quarter.id}/lessons/${lesson.id}/index.json`,
        ctrl.signal
      )
      const today = lessonDayUTC()
      dayTitle = detail.days?.find((d) => parseDate(d.date) === today)?.title
    } catch {
      dayTitle = undefined
    }

    return {
      url: `${WEB}/${lang}/${quarter.id}/${lesson.id}/`,
      quarterTitle: quarter.title,
      lessonTitle: lesson.title,
      lessonNo: lesson.id,
      humanDate: lesson.human_date || quarter.human_date,
      weekRange: formatRange(lesson.start_date, lesson.end_date, lang),
      dayTitle,
    }
  } finally {
    clearTimeout(timer)
  }
}

/** Kwartal w wersji dla mlodych - mowi o tym podtytul z pliku („… · wersja młodzieżowa”). */
export const isYouthQuarter = (q: { subtitle: string }) => /młodzie/i.test(q.subtitle)

/** Podtytul bez dopisku o wersji mlodziezowej - tam, gdzie obok stoi juz „Wersja dla młodych”. */
export const plainSubtitle = (subtitle: string) => subtitle.split(' · ').filter((p) => !/młodzie/i.test(p)).join(' · ')

/**
 * Materialy dodatkowe (content/{lang}/sabbath-extra.json): id lekcji na biezacy
 * tydzien wedlug dat z pliku, z ta sama regula soboty co karta Adventech.
 * Poza kwartalem - undefined, wtedy nic sie nie podswietla.
 */
export function currentExtraId(items: { id: string; start?: string; end?: string }[], now = new Date()): string | undefined {
  const today = lessonDayUTC(now)
  const iso = (s?: string) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '')
    return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : null
  }
  return items.find((it) => {
    const from = iso(it.start)
    const to = iso(it.end)
    return from !== null && to !== null && from <= today && today <= to
  })?.id
}

/** Przeklad programu inVerse - osobny przycisk „Młodzieżowa – inVerse” obok wersji dla mlodych. */
export const isInverseQuarter = (q: { subtitle: string }) => /inverse/i.test(q.subtitle)

/** Wersja dla mlodych na ten tydzien (kwartal i lekcja) albo undefined, gdy zaden jej kwartal nie trwa. */
export function currentYouth(data: SabbathExtra | null, now = new Date()) {
  return currentOf(data, isYouthQuarter, now)
}

export function currentInverse(data: SabbathExtra | null, now = new Date()) {
  return currentOf(data, isInverseQuarter, now)
}

function currentOf(data: SabbathExtra | null, wanted: (q: SabbathExtra) => boolean, now: Date) {
  for (const quarter of data ? [data, ...(data.more ?? [])] : []) {
    if (!wanted(quarter)) continue
    const id = currentExtraId(quarter.items, now)
    const item = quarter.items.find((it) => it.id === id)
    if (item) return { quarter, item }
  }
  return undefined
}
