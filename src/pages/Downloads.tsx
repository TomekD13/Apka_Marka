import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useI18n } from '../i18n'
import { useSetPlace } from '../place'
import { loadAudiobooks } from '../content'
import { BackLink } from '../components/BackLink'
import { PageHeading } from '../components/PageHeading'
import { Cover } from './Audiobooks'
import type { Audiobook } from '../lib/audiobook'
import { deleteAllBooks, deleteBook, refreshOffline, savedCount, sizeLabel, useOffline } from '../lib/audiobookOffline'
import { clearSaved, refreshSaved, useMusic } from '../lib/prayerMusic'

// „Pobrane na telefon” (/pl/pobrane, Marek 2026-12-11): co aplikacja trzyma na urzadzeniu i przyciski,
// zeby to usunac. Wejscia: Ustawienia i dol listy audiobookow. Audiobooki: lib/audiobookOffline.ts,
// muzyka do modlitwy: lib/prayerMusic.ts (sama zapisuje sluchane utwory). Postepu sluchania, notatek
// ani tresci offline (Biblia, materialy) tu nie ruszamy.

const DEL = 'flex-none rounded-full border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:border-rose-400 hover:text-rose-600 dark:border-slate-600 dark:text-slate-200 dark:hover:text-rose-300'

function useUsage(deps: unknown[]) {
  const [usage, setUsage] = useState<{ used: number; quota: number } | null>(null)
  useEffect(() => {
    navigator.storage?.estimate?.()
      .then((e) => setUsage(e.usage != null && e.quota ? { used: e.usage, quota: e.quota } : null))
      .catch(() => setUsage(null))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return usage
}

export function Downloads() {
  const { lang, t } = useI18n()
  const off = useOffline()
  const music = useMusic()
  const [books, setBooks] = useState<Audiobook[]>([])
  useSetPlace(t('downloads.title', 'Pobrane na telefon'))
  useEffect(() => {
    void refreshOffline()
    void refreshSaved()
    loadAudiobooks(lang).then((d) => setBooks(d.books)).catch(() => setBooks([]))
  }, [lang])
  const usage = useUsage([off.saved, music.savedBytes])

  const bySlug = new Map(books.map((b) => [b.slug, b]))
  const saved = Object.entries(off.saved).filter(([, s]) => s.urls.length)
  const booksBytes = saved.reduce((s, [, b]) => s + b.bytes, 0)
  const nothing = !saved.length && !music.saved.length

  const removeBook = (slug: string, title: string) => {
    if (window.confirm(t('downloads.confirmBook', 'Usunąć „{t}” z telefonu? Postęp słuchania zostanie.').replace('{t}', title))) void deleteBook(slug)
  }
  const removeAll = () => {
    if (!window.confirm(t('downloads.confirmAll', 'Usunąć z telefonu wszystkie pobrane audiobooki i muzykę? Postęp słuchania, notatki i ulubione zostaną.'))) return
    void deleteAllBooks()
    void clearSaved()
  }

  return <section className="mx-auto max-w-xl">
    <BackLink to={`/${lang}/audiobooki`} className="mb-4">{t('audiobooks.title', 'Pozytywne Audio')}</BackLink>
    <PageHeading icon="download" title={t('downloads.title', 'Pobrane na telefon')} />
    <p className="mt-3 text-slate-600 dark:text-slate-300">{t('downloads.intro', 'Tu widać, co aplikacja zapisała na tym urządzeniu do słuchania bez internetu. Usunięcie zwalnia miejsce – postęp słuchania, notatki i ulubione zostają.')}</p>
    {usage && <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">{t('downloads.usage', 'Aplikacja zajmuje w sumie {u} (dostępne dla niej: {q}).').replace('{u}', sizeLabel(usage.used)).replace('{q}', sizeLabel(usage.quota))}</p>}

    {!off.supported ? <p className="mt-6 text-slate-500 dark:text-slate-400">{t('downloads.unsupported', 'Ta przeglądarka nie pozwala zapisywać nagrań – wszystko odtwarza się z internetu.')}</p>
      : nothing ? <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
        <p>{t('downloads.empty', 'Nic nie jest pobrane.')}</p>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('downloads.emptyHint', 'Audiobook pobierzesz przyciskiem „Pobierz na telefon” na stronie książki.')}</p>
      </div>
      : <>
        <h2 className="mb-2 mt-6 text-sm font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">{t('downloads.books', 'Audiobooki')}{booksBytes ? ` · ${sizeLabel(booksBytes)}` : ''}</h2>
        {saved.length ? <ul className="space-y-2">
          {saved.map(([slug, s]) => {
            const book = bySlug.get(slug)
            const title = book?.title ?? slug
            const have = book ? savedCount(book, off.saved) : s.urls.length
            return <li key={slug} className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-700 dark:bg-slate-900">
              {book ? <Cover book={book} size="m" className="h-16 w-11 flex-none rounded" /> : null}
              <span className="min-w-0 flex-1">
                {book ? <Link to={`/${lang}/audiobooki/${slug}`} viewTransition className="block font-bold leading-snug text-slate-900 hover:text-brand dark:text-white dark:hover:text-sky-300">{title}</Link>
                  : <span className="block font-bold leading-snug text-slate-900 dark:text-white">{title}</span>}
                <span className="mt-0.5 block text-sm text-slate-500 dark:text-slate-400">
                  {book && have < book.chapters.length ? t('downloads.partialShort', '{h} z {n} rozdziałów').replace('{h}', String(have)).replace('{n}', String(book.chapters.length)) : t('downloads.whole', 'cała książka')}
                  {s.bytes ? ` · ${sizeLabel(s.bytes)}` : ''}
                  {off.job?.slug === slug ? ` · ${t('downloads.busy', 'pobiera się…')}` : ''}
                </span>
              </span>
              <button type="button" onClick={() => removeBook(slug, title)} className={DEL}>{t('downloads.removeShort', 'Usuń')}</button>
            </li>
          })}
        </ul> : <p className="text-sm text-slate-500 dark:text-slate-400">{t('downloads.noBooks', 'Żaden audiobook nie jest pobrany.')}</p>}

        <h2 className="mb-2 mt-6 text-sm font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">{t('favorites.music', 'Muzyka do modlitwy')}</h2>
        <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-700 dark:bg-slate-900">
          <span className="min-w-0 flex-1 text-sm text-slate-600 dark:text-slate-300">{music.saved.length
            ? t('prayerMusic.savedSize', 'Zapisane: {n} · {mb} MB').replace('{n}', String(music.saved.length)).replace('{mb}', (music.savedBytes / 1048576).toFixed(0))
            : t('downloads.noMusic', 'Żaden utwór nie jest zapisany.')}</span>
          {music.saved.length > 0 && <button type="button" onClick={() => void clearSaved()} className={DEL}>{t('downloads.removeShort', 'Usuń')}</button>}
        </div>

        <button type="button" onClick={removeAll} className="mt-6 w-full rounded-xl border border-rose-300 px-4 py-2.5 font-semibold text-rose-700 transition hover:bg-rose-50 dark:border-rose-400/50 dark:text-rose-300 dark:hover:bg-rose-400/10">
          {t('downloads.removeAll', 'Usuń wszystkie pobrane pliki')}
        </button>
      </>}
    {off.supported && <p className="mt-6 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{t('downloads.iosNote', 'Na iPhonie dodaj aplikację do ekranu początkowego – inaczej Safari może sam usunąć pobrane pliki, jeśli długo z niej nie korzystasz.')}</p>}
  </section>
}
