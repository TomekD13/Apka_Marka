import { Link, useParams } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { useI18n } from '../i18n'
import { loadDni10 } from '../content'
import { useSetPlace } from '../place'
import { BackLink } from '../components/BackLink'
import { FontScale } from '../components/FontScale'
import { PageHeading } from '../components/PageHeading'
import { AudioPlayer } from '../components/AudioPlayer'
import { ReadPill, ReadTop } from '../components/MaterialActions'
import { ReadingFooter } from '../components/ReadingFooter'
import { listRead } from '../lib/progress'
import type { Dni10 } from '../types'

// 10 Dni Modlitwy 2027: spis wszystkich dni (kazdy klikalny) i strona dnia.
// Tresc z content/{lang}/dni10.json (tools/extract_dni10.py), zero tekstu w kodzie poza zapasem t().

/** „Środa, 6 stycznia” (z rokiem na stronie dnia): dzien tygodnia i miesiac w jezyku interfejsu. */
function dateLabel(iso: string, lang: string, year = false) {
  const s = new Date(`${iso}T12:00:00`).toLocaleDateString(lang, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...(year ? { year: 'numeric' as const } : {}),
  })
  return s.charAt(0).toLocaleUpperCase(lang) + s.slice(1)
}

function useDni10() {
  const { lang } = useI18n()
  const [data, setData] = useState<Dni10 | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    setData(null)
    setFailed(false)
    loadDni10(lang).then(setData).catch(() => setFailed(true))
  }, [lang])
  return { data, failed }
}

export function Dni10Page() {
  const { lang, t } = useI18n()
  const { data, failed } = useDni10()
  const done = listRead('dni10')
  return (
    <div>
      <BackLink to={`/${lang}/modlitwa`} className="mb-4">
        {t('nav.prayer', 'Modlitwa')}
      </BackLink>
      <PageHeading icon="prayer" title={data?.title || t('dni10.title', '10 Dni Modlitwy 2027')} className="mb-1" />
      {data?.subtitle && <p className="mb-3 text-sm font-semibold text-violet-300">{data.subtitle}</p>}
      <p className="mb-5 text-sm text-slate-300">
        {t('dni10.intro', 'Dziesięć dni wspólnej modlitwy na początek roku. Wybierz dzień, żeby przeczytać przewodnik.')}
      </p>
      {failed && <p className="text-slate-400">{t('dni10.missing', 'Nie ma przewodnika na ten dzień.')}</p>}
      {!data && !failed && <p className="text-slate-400">{t('common.loading', '…')}</p>}
      {data && (
        <ol className="space-y-2">
          {data.days.map((d) => (
            <li key={d.day}>
              <Link
                to={`/${lang}/modlitwa/10dni_2027/${d.day}`}
                viewTransition
                className="gradient-panel flex items-center gap-3 rounded-2xl border p-4 transition hover:-translate-y-0.5 hover:border-brand/60"
              >
                <span className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl bg-brand/10 text-brand dark:bg-sky-400/15 dark:text-sky-300">
                  <span className="text-[0.6rem] font-semibold uppercase leading-none">{t('dni10.day', 'Dzień')}</span>
                  <span className="text-lg font-bold leading-tight">{d.day}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-semibold text-violet-600 dark:text-violet-300">{dateLabel(d.date, lang)}</span>
                  <span className="block font-bold text-slate-900 dark:text-white">{d.title}</span>
                </span>
                {done.has(String(d.day)) && <ReadPill />}
                {d.audio && <span title={t('audio.hasAudio', 'Z nagraniem do posłuchania')} aria-label={t('audio.hasAudio', 'Z nagraniem do posłuchania')}>🎧</span>}
                <span className="text-xl text-brand dark:text-sky-300" aria-hidden>›</span>
              </Link>
            </li>
          ))}
        </ol>
      )}
      {data && <p className="mt-6 text-xs text-slate-500">{t('dni10.source', '')}</p>}
    </div>
  )
}

/** Poczatek akapitu przed pierwszym „: ” (np. „Dziekczynienie i uwielbienie”) pogrubiamy. */
function Lead({ text }: { text: string }) {
  const m = /^([^:„”]{3,60}): (.+)$/s.exec(text)
  if (!m) return <>{text}</>
  return (
    <>
      <strong className="font-semibold text-slate-100">{m[1]}:</strong> {m[2]}
    </>
  )
}

export function Dni10DayPage() {
  const { day = '1' } = useParams()
  const { lang, t } = useI18n()
  const { data, failed } = useDni10()
  const n = Number(day)
  const entry = data?.days.find((d) => d.day === n)
  const total = data?.days.length ?? 10
  const backTo = `/${lang}/modlitwa/10dni_2027`

  useSetPlace(entry ? `${t('dni10.day', 'Dzień')} ${entry.day} – ${entry.title}` : undefined)

  if (failed || (data && !entry))
    return (
      <div>
        <p className="text-slate-400">{t('dni10.missing', 'Nie ma przewodnika na ten dzień.')}</p>
        <BackLink to={backTo} className="mt-3">
          {t('dni10.backToList', 'Wróć do spisu dni')}
        </BackLink>
      </div>
    )
  if (!entry) return <p className="text-slate-400">{t('common.loading', '…')}</p>

  // listy propozycji: akapity po naglowkach „Inne propozycje…” i „Propozycje piesni”
  const isList = (h: string) => /^(Inne propozycje|Propozycje pieśni)/.test(h)

  return (
    <article className="reading">
      <BackLink to={backTo}>{t('dni10.backToList', 'Wróć do spisu dni')}</BackLink>

      <header className="mb-4 mt-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-violet-300">
          {t('dni10.day', 'Dzień')} {entry.day} {t('dni10.of', 'z')} {total}
        </p>
        <p className="mt-0.5 text-sm font-semibold text-slate-300">{dateLabel(entry.date, lang, true)}</p>
        <ReadTop kind="dni10" id={entry.day} />
        <h1 className="mt-1 text-[1.5em] font-bold text-slate-100">{entry.title}</h1>
      </header>

      {entry.audio && (
        <AudioPlayer
          src={entry.audio.src}
          seconds={entry.audio.seconds}
          bytes={entry.audio.bytes}
          title={`${t('dni10.day', 'Dzień')} ${entry.day}. ${entry.title}`}
          note={t('dni10.audioNote', 'nagranie czytanki')}
        />
      )}

      <div className="mb-5 flex justify-end">
        <FontScale className="ml-auto" />
      </div>

      <blockquote className="mb-5 rounded-xl border border-violet-500/30 bg-violet-500/10 p-4 italic leading-relaxed text-slate-100">
        {entry.verse}
      </blockquote>

      <div className="space-y-4">
        {entry.sections.map((s, i) => (
          <section key={i}>
            <h2 className="mb-1 font-bold text-slate-100">{s.heading}</h2>
            {s.paragraphs.map((p, j) => (
              <p key={j} className={`mb-2 leading-relaxed text-slate-200 ${isList(s.heading) ? 'pl-3' : ''}`}>
                {isList(s.heading) ? <Lead text={p} /> : p}
              </p>
            ))}
          </section>
        ))}
      </div>

      <ReadingFooter
        kind="dni10"
        id={entry.day}
        title={entry.title}
        showFull={false}
        onShowFull={() => undefined}
        shareTitle={`${t('dni10.title', '10 Dni Modlitwy 2027')}, ${t('dni10.day', 'dzień').toLowerCase()} ${entry.day}: ${entry.title}`}
        shareText={dateLabel(entry.date, lang, true)}
      />

      <nav className="no-print mt-6 flex items-center justify-between text-sm">
        {entry.day > 1 ? (
          <Link to={`/${lang}/modlitwa/10dni_2027/${entry.day - 1}`} className="text-brand-light hover:underline">
            ‹ {t('dni10.prev', 'Poprzedni dzień')}
          </Link>
        ) : (
          <span />
        )}
        {entry.day < total ? (
          <Link to={`/${lang}/modlitwa/10dni_2027/${entry.day + 1}`} className="text-brand-light hover:underline">
            {t('dni10.next', 'Następny dzień')} ›
          </Link>
        ) : (
          <span />
        )}
      </nav>

      <div className="no-print mt-6 flex justify-center">
        <BackLink to={backTo}>{t('dni10.backToList', 'Wróć do spisu dni')}</BackLink>
      </div>
    </article>
  )
}
