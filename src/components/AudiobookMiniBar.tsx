import { Link, useLocation } from 'react-router-dom'
import { useI18n } from '../i18n'
import { PlayPauseIcon } from '../pages/PrayerMusic'
import { clock, coverUrl, playBook, stop, useAudiobook } from '../lib/audiobook'

// Audiobook gra dalej na innych stronach. Wtedy pod belka aplikacji stoi waski pasek: okladka i tytul
// (link do strony ksiazki), rozdzial z czasem, pauza i zamkniecie. Na stronie tej ksiazki paska nie ma -
// tam jest duzy odtwarzacz. Z paskiem muzyki sie nie spotka: gra tylko jedno naraz (lib/audioFocus.ts).
export function AudiobookMiniBar() {
  const { lang, t } = useI18n()
  const { pathname } = useLocation()
  const player = useAudiobook()
  const book = player.book
  if (!book || pathname.replace(/\/$/, '').endsWith(`/audiobooki/${book.slug}`)) return null
  const cover = coverUrl(book, 'm')
  return <div className="no-print fixed inset-x-0 top-14 z-30 px-2 pt-1">
    <div className="mx-auto flex max-w-3xl items-center gap-2 rounded-xl border border-slate-200 bg-white/95 px-2 py-1.5 shadow-md backdrop-blur dark:border-slate-700 dark:bg-slate-900/95">
      <Link to={`/${lang}/audiobooki/${book.slug}`} viewTransition className="flex min-w-0 flex-1 items-center gap-2">
        {cover && <img src={cover} alt="" onError={e => { e.currentTarget.style.display = 'none' }} className="h-9 w-7 flex-none rounded object-cover" />}
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold text-slate-900 dark:text-white">{book.title}</span>
          <span className="block truncate text-xs tabular-nums text-slate-500 dark:text-slate-400">{t('audiobooks.chapterN', 'Rozdział {n}').replace('{n}', String(player.ch + 1))} · {clock(player.pos)}</span>
        </span>
      </Link>
      <button type="button" onClick={() => playBook(book, player.ch)} aria-label={player.playing ? t('prayerMusic.pause', 'Pauza') : t('prayerMusic.play', 'Odtwórz')}
        className="grid h-9 w-9 place-items-center rounded-full bg-brand text-white dark:bg-sky-500 dark:text-slate-950">
        <PlayPauseIcon playing={player.playing} className="h-4 w-4" />
      </button>
      <button type="button" onClick={stop} aria-label={t('prayerMusic.stop', 'Zatrzymaj i zamknij')}
        className="grid h-9 w-9 place-items-center rounded-full text-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/10">×</button>
    </div>
  </div>
}
