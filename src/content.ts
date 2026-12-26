import { loadBibleBook, loadBibleIndex, loadTranslations } from './lib/bible'
import type { MusicFile } from './lib/prayerMusic'
import { BETA_ONLY } from './lib/beta'
import type { AudiobooksFile } from './lib/audiobook'
import type { Bible, EduIndex, EduItem, Dni10, Flashcards, GroupItem, GroupsIndex, IndexFile, LangsFile, Occasions, Pray40Day, Pray40Index, PrayerTexts, Quiz, QuizIndex, ReadingPlansFile, SabbathExtra, SongCollection, SongsFile, Study, Ui } from './types'

const BASE = import.meta.env.BASE_URL // np. '/'
const cache = new Map<string, unknown>()

/**
 * `fresh` omija pamieci podreczne - wlasna, przegladarki i service workera
 * (ten trzyma tresc w trybie „najpierw z zapasu"). Potrzebne, gdy czytelnik ma
 * w zapasie plik ze starszego wydania i ponawia probe recznie.
 */
async function fetchJSON<T>(url: string, fresh: boolean): Promise<T> {
  const res = await fetch(fresh ? `${url}?v=${Date.now()}` : url, fresh ? { cache: 'reload' } : undefined)
  if (!res.ok) throw new Error(`Nie udało się wczytać: ${url} (${res.status})`)
  return (await res.json()) as T
}

async function getJSON<T>(path: string, fresh = false): Promise<T> {
  const url = `${BASE}content/${path}`.replace(/\/{2,}/g, '/')
  if (!fresh && cache.has(url)) return cache.get(url) as T
  let data: T
  try {
    data = await fetchJSON<T>(url, fresh)
  } catch (err) {
    // zapas service workera bywa nieczynny albo pochodzi ze starszego wydania -
    // druga proba idzie prosto do sieci, z pominieciem wszystkich pamieci
    if (fresh) throw err
    data = await fetchJSON<T>(url, true)
  }
  cache.set(url, data)
  return data
}

export const loadLangs = () => getJSON<LangsFile>('langs.json')
export const loadIndex = (lang: string) => getJSON<IndexFile>(`${lang}/index.json`)
export const loadUi = (lang: string) => getJSON<Ui>(`${lang}/ui.json`)
export const loadStudy = (lang: string, id: string) => getJSON<Study>(`${lang}/studies/${id}.json`)
/** quizy pod studiami (2026-12-05, na razie tylko w wersji testowej) */
export const loadQuizIndex = (lang: string) => getJSON<QuizIndex>(`${lang}/quizzes/index.json`)
export const loadQuiz = (lang: string, id: string) => getJSON<Quiz>(`${lang}/quizzes/${id}.json`)
export const loadBible = (lang: string, translation: string, fresh = false) =>
  getJSON<Bible>(`${lang}/bibles/${translation}.json`, fresh)
export const loadFlashcards = (lang: string) => getJSON<Flashcards>(`${lang}/flashcards.json`)
export const loadOccasions = (lang: string) => getJSON<Occasions>(`${lang}/occasions.json`)
export const loadReadingPlans = (lang: string) => getJSON<ReadingPlansFile>(`${lang}/reading-plans.json`)
export const loadPrayerTexts = (lang: string, fresh = false) =>
  getJSON<PrayerTexts>(`${lang}/prayer-texts.json`, fresh)
const SONG_FILES: Record<SongCollection, string> = {
  hymnal: 'songs.json',
  youth: 'songs-youth.json'
}
export const loadSongs = (lang: string, collection: SongCollection = 'hymnal') =>
  getJSON<SongsFile>(`${lang}/${SONG_FILES[collection]}`)
export const loadDni10 = (lang: string) => getJSON<Dni10>(`${lang}/dni10.json`)
export const loadPray40 = (lang: string) => getJSON<Pray40Index>(`${lang}/pray40/index.json`)
export const loadPray40Day = (lang: string, day: number) =>
  getJSON<Pray40Day>(`${lang}/pray40/${String(day).padStart(2, '0')}.json`)
export const loadEdu = (lang: string, fresh = false) => getJSON<EduIndex>(`${lang}/edu/index.json`, fresh)
export const loadEduItem = (lang: string, nr: number) =>
  getJSON<EduItem>(`${lang}/edu/${String(nr).padStart(2, '0')}.json`)
export const loadGroups = (lang: string) => getJSON<GroupsIndex>(`${lang}/groups/index.json`)
export const loadGroupItem = (lang: string, id: string) => getJSON<GroupItem>(`${lang}/groups/${id}.json`)
export const loadPrayerMusic = (lang: string) => getJSON<MusicFile>(`${lang}/prayer-music.json`)
/** audiobooki Pozytywnego Audio - spis z tools/sync_pozytywne_audio.py, nagrania na ich serwerze */
export const loadAudiobooks = (lang: string) => getJSON<AudiobooksFile>(`${lang}/audiobooks.json`)
export const loadSabbathExtra = (lang: string) => getJSON<SabbathExtra>(`${lang}/sabbath-extra.json`)

/**
 * Pobiera cały moduł językowy do cache (service worker zachowa go offline).
 * Decyzja autora 2026-08-25: idą też czytanki „40 dni", materiały edukacyjne
 * i pełne przekłady czytnika Biblii - czyli wszystko, co czytelnik może otworzyć
 * bez zasięgu.
 */
export async function downloadModule(lang: string, onProgress?: (done: number, total: number) => void) {
  const idx = await loadIndex(lang)
  const langs = await loadLangs()
  const meta = langs.languages.find((l) => l.code === lang)
  const translation = meta?.defaultTranslation || 'DEMO'

  // spisy trzeba mieć najpierw - to one mówią, ile jest do pobrania
  const [pray, edu, groups, bibles, quizzes] = await Promise.all([
    loadPray40(lang).catch(() => null),
    loadEdu(lang).catch(() => null),
    loadGroups(lang).catch(() => null),
    loadTranslations(lang).catch(() => null),
    // quizy widac na razie tylko w wersji testowej - tylko tam ma sens je pobierac
    BETA_ONLY ? loadQuizIndex(lang).catch(() => null) : Promise.resolve(null)
  ])
  const reader = bibles?.translations ?? []

  // dodatki (śpiewnik, okazje, fiszki, czytanki) są opcjonalne - język bez nich ma działać dalej
  const optional = [
    loadSongs(lang, 'hymnal'),
    loadSongs(lang, 'youth'),
    loadOccasions(lang),
    loadPrayerTexts(lang),
    loadDni10(lang), // 10 Dni Modlitwy 2027: tekst offline, nagrania strumieniowo (jak Czlowiek Nadziei)
    loadFlashcards(lang),
    loadSabbathExtra(lang),
    ...(pray?.days ?? []).map((d) => loadPray40Day(lang, d.day)),
    ...(edu?.items ?? []).map((i) => loadEduItem(lang, i.nr)),
    ...(groups?.serie ?? []).flatMap((s) => s.items.map((i) => loadGroupItem(lang, i.id))),
    ...(quizzes?.ids ?? []).map((id) => loadQuiz(lang, id)),
    // wersety do studiów w pozostałych przekładach, nie tylko domyślnym
    ...reader.filter((r) => r.code !== translation).map((r) => loadBible(lang, r.code))
  ].map((p) => p.catch(() => undefined))

  const tasks: Promise<unknown>[] = [
    loadUi(lang),
    loadBible(lang, translation),
    ...idx.studies.map((s) => loadStudy(lang, s.id)),
    ...optional
  ]

  // pełny tekst Pisma leży po księgach, więc każda liczy się do postępu osobno
  const indexes = await Promise.all(reader.map((r) => loadBibleIndex(lang, r.code).catch(() => null)))
  const books = indexes.flatMap((ix, i) =>
    (ix?.books ?? []).map((b) => ({ code: reader[i].code, osis: b.osis }))
  )

  let done = 0
  const total = tasks.length + books.length
  const bump = () => {
    done += 1
    onProgress?.(done, total)
  }

  await Promise.all(tasks.map((task) => task.then(bump)))
  // księgi po kolei - równoległe 66 pobrań tylko zapycha łącze
  for (const b of books) {
    await loadBibleBook(lang, b.code, b.osis).catch(() => undefined)
    bump()
  }
  return { lang, total }
}
