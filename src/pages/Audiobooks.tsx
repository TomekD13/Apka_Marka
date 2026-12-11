import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useI18n } from '../i18n'
import { useSetPlace } from '../place'
import { loadAudiobooks } from '../content'
import { BackLink } from '../components/BackLink'
import { PageHeading } from '../components/PageHeading'
import { PlayPauseIcon } from './PrayerMusic'
import { AppIcon } from '../components/AppNavigation'
import { ACCOUNTS_ENABLED, wasSignedIn } from '../lib/accountGate'
import {
  BOOK_SLEEP,
  MAX_RATE,
  MIN_RATE,
  RATE_STEP,
  SKIP_BACK,
  SKIP_FWD,
  bookLength,
  clock,
  coverUrl,
  playBook,
  playChapter,
  progressOf,
  resetBook,
  seek,
  setRate,
  setSleep,
  skipBy,
  startedBooks,
  useAudiobook,
  type Audiobook,
  type AudiobooksFile,
  type BookProgress,
} from '../lib/audiobook'
import {
  bookBytes,
  cancelDownload,
  deleteBook,
  downloadBook,
  refreshOffline,
  savedCount,
  sizeLabel,
  useOffline,
} from '../lib/audiobookOffline'

// Audiobooki Pozytywnego Audio w aplikacji (2026-12-01): lista ksiazek, strona ksiazki z rozdzialami
// i odtwarzacz (lib/audiobook.ts). Nagrania graja z audio.pozytywneaudio.pl, bez przechodzenia na tamta strone.
// Spis: content/pl/audiobooks.json (tools/sync_pozytywne_audio.py). Od 2026-12-11 ksiazke mozna pobrac na telefon
// (BookDownload, lib/audiobookOffline.ts), a usunac ja na stronie „Pobrane na telefon” (pages/Downloads.tsx).

const SOURCE = 'https://pozytywneaudio.pl'

function useBooks() {
  const { lang } = useI18n()
  const [data, setData] = useState<AudiobooksFile | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    setData(null)
    setFailed(false)
    loadAudiobooks(lang).then(setData).catch(() => setFailed(true))
  }, [lang])
  return { data, failed }
}

/** „4 godz. 48 min” / „52 min” */
function hoursLabel(sec: number, t: (k: string, f: string) => string): string {
  const m = Math.round(sec / 60)
  const h = Math.floor(m / 60)
  const mm = m % 60
  if (!h) return t('audiobooks.min', '{m} min').replace('{m}', String(mm))
  return t('audiobooks.hMin', '{h} godz. {m} min').replace('{h}', String(h)).replace('{m}', String(mm))
}

function chaptersLabel(n: number, t: (k: string, f: string) => string): string {
  const key = n === 1 ? ['audiobooks.ch1', '{n} rozdział'] : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? ['audiobooks.ch2', '{n} rozdziały'] : ['audiobooks.ch5', '{n} rozdziałów']
  return t(key[0], key[1]).replace('{n}', String(n))
}

export function Cover({ book, size, className }: { book: Audiobook; size: 'm' | 'd'; className: string }) {
  const src = coverUrl(book, size)
  // Brak pliku (np. podglad na GitHub Pages bierze media ze strony glownej, a okladek tam jeszcze nie ma) -> nuta
  const [broken, setBroken] = useState(false)
  useEffect(() => setBroken(false), [src])
  return src && !broken
    ? <img src={src} alt="" loading="lazy" onError={() => setBroken(true)} className={`${className} bg-slate-200 object-cover shadow-sm dark:bg-slate-800`} />
    : <span className={`${className} grid place-items-center bg-brand/10 text-2xl text-brand dark:bg-sky-400/15 dark:text-sky-300`} aria-hidden>♪</span>
}

function ProgressBar({ value }: { value: number }) {
  return <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
    <span className="block h-full rounded-full bg-brand dark:bg-sky-400" style={{ width: `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%` }} />
  </span>
}

/** Na gorze listy i strony ksiazki, tylko dla niezalogowanych (Marek 2026-12-02): konto = to samo miejsce
 *  w ksiazce na kazdym urzadzeniu. ?wroc= - strona konta po zalogowaniu pokaze przycisk powrotu tutaj. */
function SignInBanner({ back, label }: { back: string; label: string }) {
  const { lang, t } = useI18n()
  if (!ACCOUNTS_ENABLED || wasSignedIn()) return null
  return <div className="mb-5 rounded-2xl bg-brand p-4 text-white shadow-md dark:bg-sky-600">
    <div className="flex items-start gap-3">
      <span className="mt-0.5 grid h-10 w-10 flex-none place-items-center rounded-full bg-white/15"><AppIcon name="account" className="h-6 w-6" /></span>
      <div className="min-w-0">
        <p className="text-lg font-bold leading-snug">{t('audiobooks.signInTitle', 'Słuchaj dalej na każdym urządzeniu')}</p>
        <p className="mt-1 text-sm leading-relaxed text-white/90">{t('audiobooks.signInBody', 'Załóż bezpłatne konto, a aplikacja zapamięta dokładne miejsce w każdej książce – wrócisz do niego na telefonie, tablecie i komputerze. Bez konta miejsce zostaje tylko na tym urządzeniu.')}</p>
      </div>
    </div>
    <Link to={`/${lang}/konto?wroc=${encodeURIComponent(back)}&co=${encodeURIComponent(label)}`} viewTransition
      className="mt-3 block rounded-xl bg-white px-4 py-2.5 text-center font-semibold text-brand shadow-sm hover:bg-white/90 dark:text-sky-700">
      {t('audiobooks.signInButton', 'Załóż konto / zaloguj się')}
    </Link>
  </div>
}

/** Dzialy jak na stronie Pozytywnego Audio (sections w audiobooks.json); bez dzialow - jedna lista. */
function groupBooks(data: AudiobooksFile): { title: string; books: Audiobook[] }[] {
  const bySlug = new Map(data.books.map((b) => [b.slug, b]))
  const groups = (data.sections ?? [])
    .map((s) => ({ title: s.title, books: s.slugs.map((x) => bySlug.get(x)).filter((b): b is Audiobook => !!b) }))
    .filter((g) => g.books.length)
  const placed = new Set(groups.flatMap((g) => g.books.map((b) => b.slug)))
  const rest = data.books.filter((b) => !placed.has(b.slug))
  if (rest.length) groups.push({ title: '', books: rest })
  return groups
}

function BookRow({ book, progress }: { book: Audiobook; progress: BookProgress[] }) {
  const { lang, t } = useI18n()
  const p = progressOf(book.slug, progress)
  const len = bookLength(book)
  const finished = !!p && p.done.length >= book.chapters.length
  return <li>
    <Link to={`/${lang}/audiobooki/${book.slug}`} viewTransition className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm transition hover:border-brand/60 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-sky-300/60">
      <Cover book={book} size="m" className="h-20 w-14 flex-none rounded-md" />
      <span className="min-w-0 flex-1">
        <span className="block font-bold leading-snug text-slate-900 dark:text-white">{book.title}</span>
        <span className="mt-0.5 block truncate text-sm text-slate-600 dark:text-slate-300">{book.author}</span>
        <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">
          {chaptersLabel(book.chapters.length, t)}{len ? ` · ${hoursLabel(len, t)}` : ''}
          {finished ? ` · ${t('audiobooks.finished', 'wysłuchana')}` : p && p.done.length ? ` · ${t('audiobooks.doneOf', 'wysłuchane {d} z {n}').replace('{d}', String(p.done.length)).replace('{n}', String(book.chapters.length))}` : ''}
        </span>
        {p && !finished && <ProgressBar value={p.done.length / book.chapters.length} />}
      </span>
      <span className="text-xl text-brand dark:text-sky-300" aria-hidden>›</span>
    </Link>
  </li>
}

/** Na dole listy audiobookow: wejscie na strone „Pobrane na telefon” (Marek 2026-12-11). */
export function DownloadsLink() {
  const { lang, t } = useI18n()
  const off = useOffline()
  useEffect(() => { void refreshOffline() }, [])
  if (!off.supported) return null
  const bytes = Object.values(off.saved).reduce((s, b) => s + b.bytes, 0)
  return <Link to={`/${lang}/pobrane`} viewTransition className="mt-8 flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm transition hover:border-brand/60 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-sky-300/60">
    <span className="rounded-lg bg-brand/10 p-2 text-brand dark:bg-sky-400/15 dark:text-sky-300"><AppIcon name="download" className="h-5 w-5" /></span>
    <span className="min-w-0 flex-1">
      <span className="block font-semibold text-slate-900 dark:text-white">{t('downloads.title', 'Pobrane na telefon')}</span>
      <span className="block text-sm text-slate-500 dark:text-slate-400">{bytes ? t('downloads.linkUsed', 'Zajmują {s} – sprawdź i usuń').replace('{s}', sizeLabel(bytes)) : t('downloads.linkEmpty', 'Zarządzaj pobranymi plikami')}</span>
    </span>
    <span className="text-xl text-brand dark:text-sky-300" aria-hidden>›</span>
  </Link>
}

/** Strona ksiazki: na poczatku tylko maly przycisk „Sluchaj bez internetu” (Marek 2026-12-11), po kliknieciu
 *  „Pobierz na telefon” i „Zarzadzaj pobranymi plikami”. Postep, pobrana albo czesciowo pobrana ksiazka
 *  i blad pokazuja sie od razu w calosci. */
function BookDownload({ book }: { book: Audiobook }) {
  const { lang, t } = useI18n()
  const off = useOffline()
  const [open, setOpen] = useState(false)
  useEffect(() => { void refreshOffline() }, [])
  useEffect(() => setOpen(false), [book.slug])
  if (!off.supported) return null
  const n = book.chapters.length
  const have = savedCount(book, off.saved)
  const size = bookBytes(book)
  const job = off.job?.slug === book.slug ? off.job : null
  const busyOther = !!off.job && !job
  const err = off.error?.slug === book.slug ? off.error.reason : null
  const btn = 'rounded-full border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:border-brand hover:text-brand disabled:opacity-50 dark:border-slate-600 dark:text-slate-200 dark:hover:text-sky-300'
  const btnDel = 'rounded-full border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:border-rose-400 hover:text-rose-600 dark:border-slate-600 dark:text-slate-200 dark:hover:text-rose-300'
  const remove = () => {
    if (window.confirm(t('downloads.confirmBook', 'Usunąć „{t}” z telefonu? Postęp słuchania zostanie.').replace('{t}', book.title))) void deleteBook(book.slug)
  }
  if (!open && !job && !have && !err) return <button type="button" onClick={() => setOpen(true)} aria-expanded={false}
    className="mt-4 inline-flex items-center gap-2 rounded-full border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-brand hover:text-brand dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:text-sky-300">
    <AppIcon name="download" className="h-4 w-4" />{t('downloads.offer', 'Słuchaj bez internetu')}
  </button>
  return <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-900">
    {job ? <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-slate-700 dark:text-slate-200">{t('downloads.progress', 'Pobieranie: rozdział {c} z {n}').replace('{c}', String(job.ch + 1)).replace('{n}', String(n))}{job.need ? ` · ${Math.min(100, Math.floor(job.got / job.need * 100))}%` : ''}</span>
        <button type="button" onClick={cancelDownload} className={btn}>{t('downloads.cancel', 'Przerwij')}</button>
      </div>
      <ProgressBar value={job.need ? job.got / job.need : (have + 0.5) / n} />
      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{t('downloads.keepOpen', 'Zostaw aplikację otwartą do końca pobierania. Możesz w tym czasie słuchać.')}</p>
    </> : have >= n ? <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="font-semibold text-emerald-700 dark:text-emerald-300">✓ {t('downloads.onPhone', 'Na telefonie')}{off.saved[book.slug]?.bytes ? ` · ${sizeLabel(off.saved[book.slug].bytes)}` : ''}</span>
      <button type="button" onClick={remove} className={btnDel}>{t('downloads.remove', 'Usuń z telefonu')}</button>
    </div> : <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-slate-700 dark:text-slate-200">{have
          ? t('downloads.partial', 'Na telefonie: {h} z {n} rozdziałów').replace('{h}', String(have)).replace('{n}', String(n))
          : t('downloads.offer', 'Słuchaj bez internetu')}</span>
        <span className="flex gap-2">
          {have > 0 && <button type="button" onClick={remove} className={btnDel}>{t('downloads.removeShort', 'Usuń')}</button>}
          <button type="button" disabled={busyOther} onClick={() => void downloadBook(book)} className={btn}>
            {have ? t('downloads.finish', 'Dokończ pobieranie') : size ? t('downloads.getSize', 'Pobierz na telefon ({s})').replace('{s}', sizeLabel(size)) : t('downloads.get', 'Pobierz na telefon')}
          </button>
        </span>
      </div>
      {busyOther && <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{t('downloads.busyOther', 'Pobiera się inna książka – ta będzie mogła po niej.')}</p>}
      {err && <p className="mt-2 text-xs text-red-600 dark:text-red-400">{err === 'space'
        ? t('downloads.noSpace', 'Na telefonie zabrakło miejsca. Usuń coś w „Pobrane na telefon” i spróbuj jeszcze raz.')
        : t('downloads.failed', 'Pobieranie przerwane – sprawdź internet i dotknij „Dokończ pobieranie”.')}</p>}
    </>}
    {!job && <div className="mt-2 text-right"><Link to={`/${lang}/pobrane`} viewTransition className="text-xs text-slate-500 underline-offset-2 hover:underline dark:text-slate-400">{t('downloads.manage', 'Zarządzaj pobranymi plikami')}</Link></div>}
  </div>
}

function Credit() {
  const { t } = useI18n()
  return <p className="mt-8 text-center text-sm text-slate-500 dark:text-slate-400">
    {t('audiobooks.credit', 'Nagrania: ')}<a href={SOURCE} target="_blank" rel="noopener" className="font-semibold text-brand underline-offset-2 hover:underline dark:text-sky-300">Pozytywne Audio</a>
  </p>
}

/** /pl/audiobooki - „Słuchaj dalej” i lista ksiazek. */
export function Audiobooks() {
  const { lang, t } = useI18n()
  const { data, failed } = useBooks()
  const { progress } = useAudiobook()
  useSetPlace(t('audiobooks.title', 'Pozytywne Audio'))
  const started = data ? startedBooks(data.books, progress) : []

  return <section className="mx-auto max-w-xl">
    <BackLink to={`/${lang}/jest-nadzieja`} className="mb-4">#JestNadzieja</BackLink>
    <SignInBanner back={`/${lang}/audiobooki`} label={t('audiobooks.title', 'Pozytywne Audio')} />
    <PageHeading icon="headphones" title={t('audiobooks.title', 'Pozytywne Audio')} />
    <p className="mt-3 text-slate-600 dark:text-slate-300">{t('audiobooks.intro', 'Książki czytane przez lektora. Słuchasz tutaj, a aplikacja zapamiętuje miejsce, w którym przerwiesz – z kontem także na innych urządzeniach.')}</p>

    {failed ? <p className="mt-6 text-slate-500 dark:text-slate-400">{t('audiobooks.unavailable', 'Lista książek jest chwilowo niedostępna.')}</p>
      : !data ? <p className="mt-6 text-slate-500 dark:text-slate-400">{t('common.loading', 'Wczytywanie…')}</p>
      : <>
        {started.length > 0 && <div className="mt-6">
          <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">{t('audiobooks.continue', 'Słuchaj dalej')}</h2>
          <div className="space-y-2">
            {started.slice(0, 3).map(({ book, p }) => <ContinueCard key={book.slug} book={book} p={p} />)}
          </div>
        </div>}
        {groupBooks(data).map(({ title, books }, i) => <div key={i}>
          <h2 className="mb-3 mt-8 border-l-4 border-brand pl-3 text-lg font-bold text-slate-900 dark:border-sky-400 dark:text-white">{title || (i ? t('audiobooks.other', 'Pozostałe') : t('audiobooks.all', 'Wszystkie książki'))}</h2>
          <ul className="space-y-2">
            {books.map((book) => <BookRow key={book.slug} book={book} progress={progress} />)}
          </ul>
        </div>)}
        <DownloadsLink />
        <Credit />
      </>}
  </section>
}

function ContinueCard({ book, p }: { book: Audiobook; p: BookProgress }) {
  const { lang, t } = useI18n()
  const player = useAudiobook()
  const current = player.book?.slug === book.slug
  const ch = current ? player.ch : p.ch
  const pos = current ? player.pos : p.pos
  return <div className="gradient-panel flex items-center gap-3 rounded-2xl border p-3">
    <Link to={`/${lang}/audiobooki/${book.slug}`} viewTransition className="flex min-w-0 flex-1 items-center gap-3">
      <Cover book={book} size="m" className="h-16 w-11 flex-none rounded" />
      <span className="min-w-0">
        <span className="block truncate font-bold text-slate-900 dark:text-white">{book.title}</span>
        <span className="block truncate text-sm text-slate-600 dark:text-slate-300">{t('audiobooks.chapterN', 'Rozdział {n}').replace('{n}', String(ch + 1))}: {book.chapters[ch]?.title}</span>
        <span className="block text-xs tabular-nums text-slate-500 dark:text-slate-400">{clock(pos)}</span>
      </span>
    </Link>
    <PlayButton book={book} size="h-11 w-11" />
  </div>
}

function PlayButton({ book, ch, size = 'h-12 w-12' }: { book: Audiobook; ch?: number; size?: string }) {
  const { t } = useI18n()
  const player = useAudiobook()
  const playing = player.book?.slug === book.slug && player.playing && (ch == null || ch === player.ch)
  return <button type="button" onClick={() => playBook(book, ch)} aria-label={playing ? t('prayerMusic.pause', 'Pauza') : t('prayerMusic.play', 'Odtwórz')}
    className={`grid ${size} flex-none place-items-center rounded-full bg-brand text-white shadow-sm transition hover:bg-brand-light dark:bg-sky-400 dark:text-slate-950`}>
    {player.waiting && player.book?.slug === book.slug && (ch == null || ch === player.ch)
      ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />
      : <PlayPauseIcon playing={playing} className="h-5 w-5" />}
  </button>
}

function SkipIcon({ back, n }: { back?: boolean; n: number }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-7 w-7" aria-hidden>
    {back ? <path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4v3.5H8"/> : <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4v3.5H16"/>}
    <text x="12" y="15" textAnchor="middle" fontSize="7" fontWeight="700" fill="currentColor" stroke="none">{n}</text>
  </svg>
}

const RATE_BTN = 'grid h-8 w-8 place-items-center rounded-full border border-slate-300 text-lg leading-none text-brand hover:bg-slate-100 disabled:opacity-30 dark:border-slate-600 dark:text-sky-300 dark:hover:bg-white/10'
const SELECT = 'rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100'

/** Duzy odtwarzacz na stronie ksiazki - widoczny, gdy gra (albo stoi na pauzie) wlasnie ta ksiazka. */
function BookPlayer({ book }: { book: Audiobook }) {
  const { t } = useI18n()
  const player = useAudiobook()
  const [drag, setDrag] = useState<number | null>(null)
  // wartosc przeciagania takze w ref - zdarzenie puszczenia przychodzi przed ponownym renderem
  const dragRef = useRef<number | null>(null)
  const commit = () => {
    if (dragRef.current != null) seek(dragRef.current)
    dragRef.current = null
    setDrag(null)
  }
  const dur = player.dur || book.chapters[player.ch]?.seconds || 0
  const pos = drag ?? player.pos
  return <div className="gradient-panel mt-5 rounded-2xl border p-4">
    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{t('audiobooks.chapterN', 'Rozdział {n}').replace('{n}', String(player.ch + 1))} / {book.chapters.length}</p>
    <p className="mt-0.5 font-bold text-slate-900 dark:text-white">{book.chapters[player.ch]?.title}</p>
    <input type="range" min={0} max={Math.max(1, Math.floor(dur))} step={1} value={Math.min(Math.floor(pos), Math.floor(dur) || 0)}
      onChange={(e) => { dragRef.current = Number(e.target.value); setDrag(dragRef.current) }}
      onPointerUp={commit} onKeyUp={commit} onTouchEnd={commit} onBlur={commit}
      aria-label={t('audiobooks.position', 'Miejsce w rozdziale')}
      className="mt-3 h-2 w-full cursor-pointer accent-brand dark:accent-sky-400" />
    <div className="flex justify-between text-xs tabular-nums text-slate-500 dark:text-slate-400"><span>{clock(pos)}</span><span>{dur ? `-${clock(dur - pos)}` : ''}</span></div>
    <div className="mt-2 flex items-center justify-center gap-5 text-brand dark:text-sky-300">
      <button type="button" onClick={() => playChapter(player.ch - 1)} disabled={player.ch === 0} aria-label={t('audiobooks.prev', 'Poprzedni rozdział')} className="grid h-10 w-10 place-items-center rounded-full hover:bg-slate-200/60 disabled:opacity-30 dark:hover:bg-white/10">
        <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5" aria-hidden><path d="M18 6.5v11a1 1 0 0 1-1.5.86L9 13.5V17a1 1 0 0 1-2 0V7a1 1 0 0 1 2 0v3.5l7.5-4.86A1 1 0 0 1 18 6.5z"/></svg>
      </button>
      <button type="button" onClick={() => skipBy(-SKIP_BACK)} aria-label={t('audiobooks.back', 'Cofnij {n} s').replace('{n}', String(SKIP_BACK))} className="grid h-11 w-11 place-items-center rounded-full hover:bg-slate-200/60 dark:hover:bg-white/10"><SkipIcon back n={SKIP_BACK} /></button>
      <PlayButton book={book} ch={player.ch} size="h-14 w-14" />
      <button type="button" onClick={() => skipBy(SKIP_FWD)} aria-label={t('audiobooks.fwd', 'Do przodu {n} s').replace('{n}', String(SKIP_FWD))} className="grid h-11 w-11 place-items-center rounded-full hover:bg-slate-200/60 dark:hover:bg-white/10"><SkipIcon n={SKIP_FWD} /></button>
      <button type="button" onClick={() => playChapter(player.ch + 1)} disabled={player.ch >= book.chapters.length - 1} aria-label={t('audiobooks.next', 'Następny rozdział')} className="grid h-10 w-10 place-items-center rounded-full hover:bg-slate-200/60 disabled:opacity-30 dark:hover:bg-white/10">
        <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5" aria-hidden><path d="M6 6.5v11a1 1 0 0 0 1.5.86L15 13.5V17a1 1 0 0 0 2 0V7a1 1 0 0 0-2 0v3.5L7.5 5.64A1 1 0 0 0 6 6.5z"/></svg>
      </button>
    </div>
    {player.failed && <p className="mt-2 text-center text-sm text-red-600 dark:text-red-400">{t('audiobooks.failed', 'Nie udało się wczytać nagrania. Sprawdź internet i spróbuj jeszcze raz.')}</p>}
    <div className="mt-3 flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
      <div className="flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-300">
        <span className="mr-0.5">{t('audiobooks.rate', 'Tempo')}</span>
        <button type="button" onClick={() => setRate(player.rate - RATE_STEP)} disabled={player.rate <= MIN_RATE}
          aria-label={t('audio.slowerHint', 'Wolniej o 5%')} title={t('audio.slowerHint', 'Wolniej o 5%')} className={RATE_BTN}>−</button>
        <button type="button" onClick={() => setRate(1)} disabled={player.rate === 1}
          aria-label={t('audio.speedReset', 'Normalne tempo')} title={t('audio.speedReset', 'Normalne tempo')}
          className="w-14 rounded-lg py-1.5 text-center font-semibold tabular-nums text-slate-900 enabled:bg-brand/10 disabled:cursor-default dark:text-slate-100 dark:enabled:bg-sky-400/15">
          {player.rate.toFixed(2).replace('.', ',')}×
        </button>
        <button type="button" onClick={() => setRate(player.rate + RATE_STEP)} disabled={player.rate >= MAX_RATE}
          aria-label={t('audio.fasterHint', 'Szybciej o 5%')} title={t('audio.fasterHint', 'Szybciej o 5%')} className={RATE_BTN}>+</button>
      </div>
      <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
        {t('prayerMusic.sleep', 'Wyłącz po')}
        <select value={player.sleep ?? ''} onChange={(e) => setSleep(e.target.value === '' ? null : e.target.value === 'chapter' ? 'chapter' : Number(e.target.value))} className={SELECT}>
          <option value="">{t('prayerMusic.sleepOff', 'nie wyłączaj')}</option>
          <option value="chapter">{t('audiobooks.sleepChapter', 'rozdziale')}</option>
          {BOOK_SLEEP.map((m) => <option key={m} value={m}>{t('prayerMusic.minutes', '{n} min').replace('{n}', String(m))}</option>)}
        </select>
      </label>
    </div>
    <SleepLeftBook />
  </div>
}

function SleepLeftBook() {
  const { t } = useI18n()
  const { sleepAt, pos } = useAudiobook()
  void pos // odswiezanie co sekunde razem z odtwarzaczem
  if (sleepAt == null) return null
  return <p className="mt-1 text-center text-xs tabular-nums text-slate-500 dark:text-slate-400">{t('prayerMusic.sleepLeft', 'Wyłączy się za {t}').replace('{t}', clock((sleepAt - Date.now()) / 1000))}</p>
}

/** /pl/audiobooki/:slug */
export function AudiobookPage() {
  const { lang, t } = useI18n()
  const { slug } = useParams()
  const { data, failed } = useBooks()
  const player = useAudiobook()
  const [more, setMore] = useState(false)
  const book = data?.books.find((b) => b.slug === slug)
  useSetPlace(book?.title)

  if (failed || (data && !book)) return <section className="mx-auto max-w-xl">
    <BackLink to={`/${lang}/audiobooki`} className="mb-4">{t('audiobooks.title', 'Pozytywne Audio')}</BackLink>
    <p className="text-slate-500 dark:text-slate-400">{t('audiobooks.unavailable', 'Lista książek jest chwilowo niedostępna.')}</p>
  </section>
  if (!book) return <p className="text-slate-500 dark:text-slate-400">{t('common.loading', 'Wczytywanie…')}</p>

  const p = progressOf(book.slug, player.progress)
  const current = player.book?.slug === book.slug
  const len = bookLength(book)
  const finished = !!p && p.done.length >= book.chapters.length
  const startLabel = current ? null
    : finished ? t('audiobooks.again', 'Słuchaj od początku')
    : p ? t('audiobooks.resume', 'Słuchaj dalej: rozdział {n}, {t}').replace('{n}', String((p.done.includes(p.ch) ? Math.min(p.ch + 1, book.chapters.length - 1) : p.ch) + 1)).replace('{t}', p.done.includes(p.ch) ? '0:00' : clock(p.pos))
    : t('audiobooks.start', 'Zacznij słuchać')

  return <section className="mx-auto max-w-xl">
    <BackLink to={`/${lang}/audiobooki`} className="mb-4">{t('audiobooks.title', 'Pozytywne Audio')}</BackLink>
    <SignInBanner back={`/${lang}/audiobooki/${book.slug}`} label={book.title} />
    <div className="flex gap-4">
      <Cover book={book} size="d" className="h-44 w-32 flex-none rounded-lg" />
      <div className="min-w-0">
        <h1 className="text-2xl font-bold leading-tight text-slate-900 dark:text-white">{book.title}</h1>
        <p className="mt-1 text-slate-700 dark:text-slate-200">{book.author}</p>
        {book.narrator && <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('audiobooks.narrator', 'Czyta: {n}').replace('{n}', book.narrator)}</p>}
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{chaptersLabel(book.chapters.length, t)}{len ? ` · ${hoursLabel(len, t)}` : ''}</p>
        {p && <ProgressBar value={p.done.length / book.chapters.length} />}
      </div>
    </div>

    {startLabel && <button type="button" onClick={() => {
      if (finished) resetBook(book.slug)
      playBook(book)
    }} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 font-semibold text-white shadow-sm transition hover:bg-brand-light dark:bg-sky-400 dark:text-slate-950">
      <PlayPauseIcon playing={false} className="h-5 w-5" />{startLabel}
    </button>}
    {current && <BookPlayer book={book} />}
    <BookDownload book={book} />

    {book.description && <div className="mt-5">
      <p className={`whitespace-pre-line text-slate-700 dark:text-slate-300 ${more ? '' : 'line-clamp-4'}`}>{book.description}</p>
      {book.description.length > 240 && <button type="button" onClick={() => setMore(!more)} className="mt-1 text-sm font-semibold text-brand dark:text-sky-300">{more ? t('audiobooks.less', 'Zwiń opis') : t('audiobooks.more', 'Cały opis')}</button>}
    </div>}

    <h2 className="mb-2 mt-6 text-sm font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">{t('audiobooks.chapters', 'Rozdziały')}</h2>
    <ol className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
      {book.chapters.map((c, i) => {
        const now = current && player.ch === i
        const done = !!p?.done.includes(i)
        return <li key={i} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
          <button type="button" onClick={() => playBook(book, i)} aria-current={now ? 'true' : undefined}
            className={`flex w-full items-center gap-3 px-3 py-2.5 text-left transition hover:bg-slate-50 dark:hover:bg-white/5 ${now ? 'bg-brand/5 dark:bg-sky-400/10' : ''}`}>
            <span className={`w-7 flex-none text-right text-sm tabular-nums ${now ? 'font-bold text-brand dark:text-sky-300' : 'text-slate-400'}`}>{i + 1}</span>
            <span className={`min-w-0 flex-1 text-sm ${now ? 'font-semibold text-brand dark:text-sky-300' : done ? 'text-slate-500 dark:text-slate-400' : 'text-slate-800 dark:text-slate-100'}`}>{c.title}</span>
            {done && <span className="text-sm text-emerald-600 dark:text-emerald-400" aria-label={t('audiobooks.doneOne', 'wysłuchany')}>✓</span>}
            {c.seconds ? <span className="flex-none text-xs tabular-nums text-slate-400">{clock(c.seconds)}</span> : null}
          </button>
        </li>
      })}
    </ol>

    {p && !current && <button type="button" onClick={() => resetBook(book.slug)} className="mt-3 text-sm text-slate-500 underline-offset-2 hover:underline dark:text-slate-400">{t('audiobooks.reset', 'Wyczyść postęp tej książki')}</button>}
    <p className="mt-6 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{t('audiobooks.data', 'Nagrania odtwarzają się z internetu – godzina słuchania to ok. 60 MB. Na danych komórkowych lepiej słuchać przez Wi-Fi albo najpierw pobrać książkę na telefon.')}</p>
    <p className="mt-4 text-center text-sm text-slate-500 dark:text-slate-400">
      {t('audiobooks.credit', 'Nagrania: ')}<a href={book.link || SOURCE} target="_blank" rel="noopener" className="font-semibold text-brand underline-offset-2 hover:underline dark:text-sky-300">Pozytywne Audio</a>
    </p>
  </section>
}
