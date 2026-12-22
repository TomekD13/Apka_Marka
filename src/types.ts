export type Level = 'base' | 'extended' | 'advanced'
export type Category = 'basic_systematic' | 'basic_practical' | 'series' | 'topic'

export interface PassageRef { osis: string; ref: string }
export interface Question { id: string; text: string }
export interface OriginalForm { lang: string; text: string; translit?: string }

export interface PassageItem {
  type: 'passage'
  level: Level
  id: string
  passage: PassageRef[]
  comment: string
  questions: Question[]
}
export interface NoteItem {
  type: 'note'
  level: Level
  id: string
  noteType: 'syntax' | 'verb' | 'background' | 'textual' | 'term' | 'variant' | 'worship' | 'other'
  label: string
  content: string
  original?: OriginalForm[]
  questions?: Question[]
}
export type Item = PassageItem | NoteItem

export interface Section { id: string; heading: string; items: Item[] }

export interface Study {
  id: string
  lang: string
  title: string
  category: Category
  seriesId: string | null
  order: number
  summary: string
  minutes: { base: number; extended: number }
  tags: string[]
  sections: Section[]
  application: { text: string; challenge: string }
  meta?: Record<string, unknown>
}

/** quiz pod studium (dla chetnych): dwa poziomy po 7 pytan, cztery odpowiedzi */
export type QuizLevel = 'basic' | 'advanced'
export interface QuizQuestion {
  q: string
  options: string[]
  /** indeks poprawnej odpowiedzi w `options` (aplikacja i tak tasuje kolejnosc) */
  answer: number
  explain: string
  ref?: string
}
export interface Quiz {
  id: string
  basic: QuizQuestion[]
  advanced: QuizQuestion[]
}
/** spis studiow, ktore maja quiz - zeby nie pytac serwera o kazde studium */
export interface QuizIndex { ids: string[] }

export interface StudyEntry {
  id: string
  title: string
  category: Category
  seriesId: string | null
  order: number
  summary: string
  minutes: { base: number; extended: number }
  tags: string[]
  refs: string[]
}
export interface SeriesMeta { id: string; title: string; order: number }
export interface IndexFile {
  lang: string
  featured?: { youtube?: { playlistId?: string; videoIds?: string[] } }
  series: SeriesMeta[]
  studies: StudyEntry[]
}

export interface LangMeta { code: string; name: string; dir?: 'ltr' | 'rtl'; defaultTranslation: string; moduleSizeKB?: number; greeting?: string }
export interface LangsFile { languages: LangMeta[]; default: string }

export interface Bible { translation: string; name: string; lang: string; license: string; verses: Record<string, string> }

export interface OccasionVerse { osis: string; ref: string }
export interface OccasionCategory { id: string; name: string; icon?: string; verses: OccasionVerse[] }
export interface Occasions { lang: string; translation: string; title?: string; categories: OccasionCategory[] }

// teksty do modlitwy (United Prayer): uwielbienie, skrucha, prośby, wdzięczność
export interface PrayerTextGroup { id: string; name: string; icon?: string; intro?: string; verses: OccasionVerse[] }
export interface PrayerTexts { lang: string; translation: string; title?: string; intro?: string; groups: PrayerTextGroup[] }

// 10 Dni Modlitwy 2027 (materialy Konferencji Generalnej): przewodniki modlitewne na dni 1-10
export interface Dni10Section { heading: string; paragraphs: string[] }
/** audio: nagranie czytanki (tools/build_dni10_audio.py, public/audio/dni10/NN.mp3) */
export interface Dni10Day { day: number; /** RRRR-MM-DD */ date: string; title: string; verse: string; sections: Dni10Section[]; audio?: EduAudio }
export interface Dni10 { lang: string; title: string; subtitle?: string; days: Dni10Day[] }

export interface FlashCard { id: string; ref: string; osis: string[] }
export interface FlashTheme { id: string; name: string; bonus?: boolean; cards: FlashCard[] }
export interface Flashcards { lang: string; translation: string; title?: string; quizletUrl?: string; anki?: boolean; themes: FlashTheme[] }

// ui.json - luźna struktura, dostęp przez ścieżkę kropkową
export type Ui = Record<string, any>

export interface SongStanza { n: number; text: string }
export interface Song {
  nr: number
  title: string
  key?: string
  author?: string
  section?: string
  stanzas: SongStanza[]
  refrain?: string
  /** jedna zwrotka bez numeracji w druku - render nie stawia przed nią numeru */
  single?: boolean
  /** mostek (pieśni młodzieżowe) */
  bridge?: string
  /** z którego śpiewnika obozowego wzięta (pieśni młodzieżowe) */
  from?: string
  /** numer w „Śpiewajmy Panu" - rozdział 41 (701-750) stoi w pieśniach młodzieżowych */
  hymnalNr?: number
}

/** Dwie kolekcje pieśni; każda ma własny plik treści, trasę i listę ulubionych. */
export type SongCollection = 'hymnal' | 'youth'
export interface SongsSource {
  name: string
  edition?: string
  publisher?: string
  copyright?: string
  note?: string
  /** numery przeniesione do pieśni młodzieżowych - żeby szukanie po numerze wskazało drogę */
  movedToYouth?: { from: number; to: number }
}
export interface SongsFile { lang: string; title?: string; source?: SongsSource; songs: Song[] }

/** Notatka użytkownika - żyje wyłącznie w przeglądarce (localStorage), nic nie wychodzi na serwer. */
export interface BibleNote {
  id: string
  title: string
  body: string
  ref?: string
  /** skąd notatka powstała - tytuł studium/pieśni i ścieżka powrotu */
  source?: NoteSource
  createdAt: string
  updatedAt: string
}

/** Pozycja dziennika modlitw - żyje wyłącznie w przeglądarce, jak notatki. */
export interface Prayer {
  id: string
  text: string
  answered: boolean
  /** komentarz do wysłuchanej modlitwy */
  answer?: string
  createdAt: string
  answeredAt?: string
}

/** Czytanki „40 dni modlitwy" (#JestNadzieja) - każdy dzień w dwóch wersjach. */
export type Pray40Version = 'short' | 'long'
export interface Pray40Section { heading?: string | null; paragraphs: string[] }
export interface Pray40DayEntry {
  day: number
  title: string
  ref: string
  lead: string
  /** data dnia akcji: ISO i gotowa etykieta („5 września, sobota") */
  date?: string
  dateLabel?: string
}
export interface Pray40Day extends Pray40DayEntry {
  questions: string[]
  note?: string
  versions: Partial<Record<Pray40Version, { sections: Pray40Section[] }>>
}
export interface Pray40Index { lang: string; title?: string; series?: string; days: Pray40DayEntry[] }

/** „Człowiek Nadziei" (#JestNadzieja) - każde szkolenie w dwóch wersjach. */
export interface EduQuote { text: string; ref: string }
export interface EduBody {
  sections: Pray40Section[]
  quote?: EduQuote | null
  questions: string[]
  /** wyzwanie na dziś (W myślach / W działaniu) - stoi w ramce razem z pytaniem */
  challenge?: string[]
}
export interface EduEntry {
  nr: number
  title: string
  /** odnosnik wersetu przewodniego - nowsze teksty go nie maja (pusty) */
  ref: string
  /** dzien w cyklu - Czlowiek Nadziei idzie zaraz po 40 dniach modlitwy */
  date?: string
  dateLabel?: string
  /** otwarty od razu, niezaleznie od daty (np. pierwszy odcinek przed startem cyklu) */
  open?: boolean
  /** w spisie: material ma nagranie lektorskie */
  audio?: boolean | EduAudio
}
/** Nagranie lektorskie wersji pelnej (`public/audio/edu/NNN.mp3`, robi tools/build_edu_audio.py). */
export interface EduAudio {
  /** sciezka wzgledem korzenia strony, z suma pliku w `?v=` */
  src: string
  seconds: number
  bytes: number
}
/** Grafika do udostepniania pod materialem (`public/media/edu/NNNa.jpg`, robi tools/build_edu_graphics.py). */
export interface EduGraphic {
  /** pelna grafika (do udostepnienia): sciezka wzgledem korzenia strony, z suma pliku w `?v=` */
  src: string
  /** miniatura pod tekstem (`NNNa_m.webp`, szer. 240) */
  thumb?: string
  /** podglad po dotknieciu miniatury (`NNNa_d.webp`, szer. 720) */
  view?: string
  width: number
  height: number
  /** tekst z grafiki - opis dla czytnikow ekranu i podpis przy udostepnianiu */
  text?: string
}
export interface EduItem extends Omit<EduEntry, 'audio'> {
  audio?: EduAudio
  graphics?: EduGraphic[]
  note?: string
  /** bibliografia z wersji pelnej - lista pozycji */
  sources?: string[]
  versions: Partial<Record<'short' | 'long', EduBody>>
}
/** blok tematyczny w spisie (wstep 1-10, potem tygodnie po 7) - zrodlo: BLOKI w tools/extract_edu.py */
export interface EduBlockDef { from: number; to: number; title: string }

export interface EduIndex { lang: string; title?: string; series?: string; blocks?: EduBlockDef[]; items: EduEntry[] }

// --- Czytnik Biblii (`/pl/biblia`) ------------------------------------------
// Pelny przeklad lezy w `content/{lang}/bible/{KOD}/`: `index.json` (spis ksiag)
// i jeden plik na ksiege. Ten sam ksztalt maja moduly doinstalowane przez
// czytelnika - tyle ze trzymane w IndexedDB, nie na serwerze.

export interface BibleBookMeta {
  osis: string
  name: string
  /** skrot uzywany w odnosnikach (Rdz, 1 Kor, Ap) */
  abbr: string
  testament: 'ot' | 'nt'
  /** liczba wersetow w kazdym rozdziale - selektor dziala bez pobierania tekstu */
  chapters: number[]
}
export interface BibleIndex {
  translation: string
  name: string
  lang: string
  license: string
  source?: string
  books: BibleBookMeta[]
}
/** Tekst jednej ksiegi: chapters[rozdzial-1][werset-1]; pusty string = wersetu nie ma. */
export interface BibleBookText { osis: string; chapters: string[][] }

/** Spis przekladow lezacych na serwerze (`content/{lang}/bible/translations.json`). */
export interface BibleTranslationEntry {
  code: string
  name: string
  license: string
  sizeKB?: number
  source?: string
}
export interface BibleTranslations {
  lang: string
  default: string
  translations: BibleTranslationEntry[]
}

/** Modul wczytany z pliku albo z adresu - jeden JSON z indeksem i tekstem. */
export interface BibleModuleFile {
  index: BibleIndex
  books: Record<string, string[][]>
}

/** Zakladka czytelnika - jak notatki, zyje tylko w tej przegladarce. */
export interface BibleBookmark {
  id: string
  translation: string
  osis: string
  chapter: number
  verse: number
  /** odnosnik w formie do pokazania, np. „J 3,16" */
  ref: string
  /** tekst wersetu w chwili dodania - zeby lista czytala sie bez pobierania ksiegi */
  text: string
  /** nazwa nadana przez czytelnika; przy zaznaczeniu kilku wersetow wspolna dla nich */
  name?: string
  createdAt: string
}

/** Zrodlo, z ktorego przeklad sciaga sie wprost z cudzego serwera (`bible/sources.json`). */
export interface BibleSource {
  code: string
  name: string
  license: string
  /** kto go serwuje - pokazywane czytelnikowi */
  provider: string
  /** 'getbible' = api.getbible.net v2, 'module' = nasz format pod adresem */
  kind: 'getbible' | 'module'
  url: string
  sizeKB?: number
}
/** Jeden przeklad w katalogu - nazwa i bezposredni adres pliku. */
export interface BibleCatalogItem {
  code: string
  abbr: string
  name: string
  url: string
  /** czy to caly kanon, czy sam Nowy Testament albo Psalmy */
  complete: boolean
  sizeKB?: number
}
/** Strona, z ktorej modul pobiera sie recznie (jej serwer nie oddaje CORS-a). */
export interface BibleCatalog {
  name: string
  url: string
  /** formaty, w ktorych wydaje moduly - czytelnik ma wiedziec, czego szukac */
  formats: string
  note?: string
  /** spis przekladow zbudowany przez tools/fetch_ph4_catalog.py */
  items?: BibleCatalogItem[]
}
export interface BibleSources {
  lang: string
  note?: string
  sources: BibleSource[]
  catalogs?: BibleCatalog[]
}

/** „Grupy Nadziei" (#JestNadzieja) - studia dla grup domowych w trzech addytywnych poziomach. */
export type GroupLevel = 1 | 2 | 3
export interface GroupTriple { p1?: number; p2?: number; p3?: number }
export interface GroupScripture { odnosnik: string; przeklad: string; akapity: string[] }
export type GroupElement =
  | { typ: 'pismo'; poziom: GroupLevel; fragmenty: GroupScripture[] }
  | { typ: 'pytanie'; poziom: GroupLevel; id: string; kluczowe: boolean; opcjonalne: boolean; tekst: string }
  | { typ: 'notka' | 'akapit' | 'wyroznienie' | 'lacznik' | 'uwaga-prowadzacego'; poziom: GroupLevel; tekst: string }
  | { typ: 'lista'; poziom: GroupLevel; pozycje: string[] }
export type GroupBlockType =
  | 'prowadzacy' | 'otwarcie' | 'blok' | 'kontekst' | 'slowo' | 'napiecie' | 'pytanie-trudne'
  | 'zastosowanie' | 'zdanie' | 'do-zrobienia' | 'modlitwa' | 'czerwone-flagi'
export interface GroupBlock {
  typ: GroupBlockType
  poziom: GroupLevel
  tytul: string
  numer?: number
  zwijany?: boolean
  doBloku?: number | string
  elementy: GroupElement[]
  flagi?: { sytuacja: string; odpowiedz: string }[]
}
export interface GroupEntry {
  id: string
  tytul: string
  opis: string
  teksty: string
  zdanie: string
  dlugosc: GroupTriple
  liczbaPytan: GroupTriple
  tagi: string[]
}
export interface GroupSeries { prefiks: string; tytul: string; opis: string; tryb: string; items: GroupEntry[] }
export interface GroupsIndex { lang: string; title: string; series?: string; note?: string; serie: GroupSeries[] }
export interface GroupItem {
  id: string
  tytul: string
  seria: string
  tryb: string
  poprzedni: string | null
  nastepny: string | null
  teksty: { p1: string; p2: string; p3: string }
  przekladBazowy: string
  dlugosc: GroupTriple
  liczbaPytan: GroupTriple
  tagi: string[]
  wersja: number
  zdanie: string
  bloki: GroupBlock[]
}

/** Plan czytania Biblii (content/{lang}/reading-plans.json). */
export interface ReadingPlanDef {
  id: string
  name: string
  desc: string
  /** domyslna dlugosc w dniach kalendarzowych */
  days: number
  /**
   * Strumienie czytan - kazdy rozkladany osobno na te same dni. Odcinek to ksiega
   * („Ps”), zakres ksiag w kolejnosci kanonu („Gen-Deut”) albo rozdzialy ksiegi („Gen.12-50”).
   */
  streams: string[][]
}
export interface ReadingPlansFile {
  plans: ReadingPlanDef[]
}

/** Źródło notatki: nazwa miejsca, ścieżka powrotu i (z zaznaczenia) początek cytatu - po nim strona przewija się do właściwego akapitu. */
export interface NoteSource {
  label: string
  path: string
  quote?: string
}

/** Szkoła Biblijna - materiały dodatkowe do bieżącego kwartału (content/{lang}/sabbath-extra.json, tools/extract_sabbath_extra.py). */
export interface SabbathExtraItem {
  /** numer lekcji albo „calosc” */
  id: string
  no?: number
  label: string
  /** zakres dat w brzmieniu autora, np. „31 października – 6 listopada” */
  range?: string
  title: string
  /** RRRR-MM-DD */
  start?: string
  end?: string
  verse?: { text: string; ref: string }
  sections: { label: string; text: string }[]
  questions: string[]
  /** pelna lekcja dzien po dniu (plik „krotka” z szk_sob) - gdy jest, zastepuje skrot */
  days?: SabbathExtraDay[]
  lead?: string
  sources?: string[]
  note?: string
}
/** Dzień lekcji: „Sobota, 31 października” · „Wprowadzenie”; ostatni (summary) to całość tygodnia. */
export interface SabbathExtraDay {
  when: string
  kind: string
  title: string
  texts?: string
  verse?: { text: string; ref: string }
  sections: { label: string; text: string }[]
  questions: string[]
  summary?: boolean
  /** lektura dodatkowa, np. rozdział Ellen White (z kursywą *...*) */
  reading?: string
  /** lekcja w trzech poziomach (od 2027-Q1): studium, smaczki, dla dociekliwych; wtedy sections i questions są puste */
  levels?: SabbathExtraLevel[]
}
export interface SabbathExtraLevel {
  no: number
  title: string
  /** akapity rozdzielone pustą linią, punkty listy „- ”, wyróżnienia **...** i *...* */
  sections: { label: string; title?: string; text: string }[]
  questions: string[]
}
export interface SabbathExtra {
  /** np. „2026-4” - człon adresu */
  quarter: string
  title: string
  subtitle: string
  lead: string
  items: SabbathExtraItem[]
  threads: { id: string; title: string; lessons: number[] }[]
  sources: string[]
  note: string
  /** nowszy kwartał, który ma już lekcje – na przełomie kwartałów widać oba */
  more?: SabbathExtra[]
}
