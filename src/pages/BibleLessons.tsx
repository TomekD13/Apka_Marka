import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { useI18n } from '../i18n'
import { useSetPlace } from '../place'
import { loadSabbathExtra } from '../content'
import { currentExtraId, currentInverse, currentYouth, fallbackUrl, findCurrentLesson, isInverseQuarter, isYouthQuarter, plainSubtitle, type CurrentLesson } from '../lib/sabbathSchool'
import { AppIcon } from '../components/AppNavigation'
import { BackLink } from '../components/BackLink'
import { FontScale } from '../components/FontScale'
import { PageHeading } from '../components/PageHeading'
import type { SabbathExtra, SabbathExtraItem, SabbathExtraLevel } from '../types'

// Hash, pod ktorym blok „Materialy dodatkowe” jest od razu rozwiniety -
// powrot ze strony tematu nie zwija listy, z ktorej czytelnik przyszedl.
// Na przelomie kwartalow bloki sa dwa, wiec w hashu jest tez kwartal.
const extraHash = (quarter: string) => `#materialy-${quarter}`

/** Kwartal glowny i ewentualny nowszy (`more`). */
const allQuarters = (data: SabbathExtra | null): SabbathExtra[] => (data ? [data, ...(data.more ?? [])] : [])

/** Wejście z adresem spisu („Wszystkie”, powrót z lekcji) przewija do jego początku. */
function useScrollToList(quarter: string) {
  const { hash } = useLocation()
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (hash !== extraHash(quarter)) return
    const frame = requestAnimationFrame(() => ref.current?.scrollIntoView?.({ block: 'start' }))
    return () => cancelAnimationFrame(frame)
  }, [hash, quarter])
  return ref
}

function useSabbathExtra() {
  const { lang } = useI18n()
  const [data, setData] = useState<SabbathExtra | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    setData(null)
    setFailed(false)
    loadSabbathExtra(lang).then(setData).catch(() => setFailed(true))
  }, [lang])
  return { data, failed }
}

export function BibleLessons() {
  const { lang, t } = useI18n()
  const [lesson, setLesson] = useState<CurrentLesson | null>(null)

  useEffect(() => {
    let alive = true
    findCurrentLesson(lang).then((value) => alive && setLesson(value)).catch(() => alive && setLesson(null))
    return () => { alive = false }
  }, [lang])

  const { data: extra } = useSabbathExtra()
  const youth = currentYouth(extra)
  const inverse = currentInverse(extra)

  return <section className="mx-auto max-w-xl">
    <BackLink to={`/${lang}/biblia`} className="mb-4">Biblia</BackLink>
    <PageHeading icon="lesson" title={t('sabbathSchool.title', 'Szkoła Biblijna')} />
    <p className="mt-3 text-slate-600 dark:text-slate-300">{t('sabbathSchool.intro', 'Bieżąca lekcja wraz z materiałami do studium.')}</p>
    <article className="gradient-panel mt-6 rounded-2xl border p-5">
      {/* kwartal // tydzien z datami // temat dnia (decyzja autora 2026-10-16) */}
      <p className="text-sm font-semibold text-brand dark:text-sky-300">{lesson?.quarterTitle || t('home.sabbathTitle', 'Bieżąca lekcja')}</p>
      <h2 className="mt-1 text-xl font-bold text-slate-900 dark:text-white">{lesson?.lessonTitle || t('home.sabbathTitle', 'Bieżąca lekcja')}</h2>
      {lesson?.weekRange && <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{lesson.weekRange}</p>}
      {lesson?.dayTitle && (
        <p className="mt-3 text-slate-700 dark:text-slate-200">
          <span className="font-semibold">{t('sabbathSchool.today', 'Dzisiaj')}:</span> {lesson.dayTitle}
        </p>
      )}
      <div className="mt-5 flex flex-wrap gap-2">
        <a href={lesson?.url || fallbackUrl(lang)} target="_blank" rel="noreferrer" className="inline-flex rounded-lg border border-brand/40 px-4 py-2.5 text-sm font-semibold text-brand transition hover:bg-brand/10 dark:border-sky-300/50 dark:text-sky-200 dark:hover:bg-sky-400/10">{t('home.openLesson', 'Otwórz lekcję')} <span className="ml-1" aria-hidden>↗</span></a>
        {youth && <Link to={`/${lang}/szkola-biblijna/${youth.quarter.quarter}/${youth.item.id}`} viewTransition className="jn-button inline-flex rounded-lg border border-transparent px-4 py-2.5 text-sm font-semibold">{t('sabbathSchool.youth', 'Wersja dla młodych')}</Link>}
        {inverse && <Link to={`/${lang}/szkola-biblijna/${inverse.quarter.quarter}/${inverse.item.id}`} viewTransition className="inline-flex rounded-lg border border-emerald-400 bg-emerald-200 px-4 py-2.5 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-300 dark:border-emerald-300 dark:bg-emerald-300 dark:text-slate-950 dark:hover:bg-emerald-200">{t('sabbathSchool.inverse', 'Młodzieżowa – inVerse')}</Link>}
      </div>
      {youth && <YouthList data={youth.quarter} label={t('sabbathSchool.youthAll', 'Wszystkie lekcje dla młodych')} opensOnOldHash />}
      {inverse && <YouthList data={inverse.quarter} label={t('sabbathSchool.inverseAll', 'Wszystkie lekcje inVerse')} tone="text-emerald-700 dark:text-emerald-300" />}
    </article>
    <ExtraBlocks data={extra} merged={[youth?.quarter, inverse?.quarter].filter((q): q is SabbathExtra => !!q)} />
  </section>
}

/** Bloki „Wersja dla młodych” i „Materiały dodatkowe”: kwartał z lekcją na ten tydzień stoi pierwszy. */
function ExtraBlocks({ data, merged }: { data: SabbathExtra | null; merged: SabbathExtra[] }) {
  // bez pliku dla tego jezyka bloku po prostu nie ma
  // trwajace kwartaly dla mlodych i inVerse siedza juz w karcie biezacej lekcji
  const quarters = allQuarters(data).filter((q) => q.items.length > 0 && !merged.includes(q))
  const isNow = (q: SabbathExtra) => (currentExtraId(q.items) ? 1 : 0)
  return <>{[...quarters].sort((a, b) => isNow(b) - isNow(a)).map((q, i) => <ExtraBlock key={q.quarter} data={q} first={i === 0 && merged.length === 0} />)}</>
}

/** Zwinięty kafelek kwartału; po rozwinięciu wszystkie tematy, bieżący podświetlony. */
function ExtraBlock({ data, first }: { data: SabbathExtra; first: boolean }) {
  const { t } = useI18n()
  const { hash } = useLocation()
  // samo #materialy to dawny adres
  const [open, setOpen] = useState(hash === extraHash(data.quarter) || (first && hash === '#materialy'))
  const youth = isYouthQuarter(data)
  const subtitle = youth ? plainSubtitle(data.subtitle) : data.subtitle
  const ref = useScrollToList(data.quarter)

  return <div ref={ref} className="scroll-mt-20"><section id={extraHash(data.quarter).slice(1)} className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
    <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="gradient-panel flex w-full items-center gap-3 p-4 text-left transition hover:border-brand/60 dark:hover:border-sky-300/60">
      <span className="rounded-xl bg-brand/10 p-2.5 text-brand dark:bg-sky-400/15 dark:text-sky-300"><AppIcon name="lesson" className="h-6 w-6" /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-bold text-slate-900 dark:text-white">{youth ? t('sabbathSchool.youth', 'Wersja dla młodych') : isInverseQuarter(data) ? t('sabbathSchool.inverse', 'Młodzieżowa – inVerse') : t('sabbathSchool.extra', 'Materiały dodatkowe')}</span>
        <span className="mt-0.5 block text-sm text-slate-600 dark:text-slate-300">{data.title}{subtitle ? ` · ${subtitle}` : ''}</span>
      </span>
      <span className={`text-xl text-brand transition-transform dark:text-sky-300 ${open ? 'rotate-90' : ''}`} aria-hidden>›</span>
    </button>
    {open && <ExtraList data={data} />}
  </section></div>
}

/** Wszystkie tematy kwartału (wstęp, wątki, lista), bieżący podświetlony. */
function ExtraList({ data }: { data: SabbathExtra }) {
  const { lang, t } = useI18n()
  const [thread, setThread] = useState<string | null>(null)
  const current = currentExtraId(data.items)
  const picked = data.threads.find((th) => th.id === thread)
  const items = picked ? data.items.filter((it) => it.no !== undefined && picked.lessons.includes(it.no)) : data.items

  return <div className="space-y-2 border-t border-slate-200 p-3 dark:border-slate-700">
      {data.lead && <p className="px-1 pb-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{data.lead}</p>}
      {data.threads.length > 0 && <div className="flex flex-wrap gap-1.5 px-1 pb-1" role="group" aria-label={t('sabbathSchool.threads', 'Wątki kwartału')}>
        {data.threads.map((th) => {
          const on = th.id === thread
          return <button key={th.id} type="button" aria-pressed={on} onClick={() => setThread(on ? null : th.id)} className={`rounded-full border px-2.5 py-1 text-xs transition ${on ? 'border-brand bg-brand/15 font-semibold text-brand dark:border-sky-300 dark:text-sky-300' : 'border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800'}`}>{th.title}</button>
        })}
      </div>}
      {items.map((it) => {
        const now = it.id === current
        return <Link key={it.id} to={`/${lang}/szkola-biblijna/${data.quarter}/${it.id}`} viewTransition aria-current={now ? 'true' : undefined} className={`flex items-start gap-3 rounded-lg border px-3 py-2 text-slate-900 transition hover:border-brand hover:shadow-sm dark:text-white ${now ? 'border-brand bg-brand/10 ring-1 ring-brand dark:border-sky-300 dark:bg-sky-400/10 dark:ring-sky-300' : 'gradient-panel border-slate-200 dark:border-slate-700'}`}>
          <span className="w-8 shrink-0 pt-0.5 text-right text-xs tabular-nums text-slate-500 dark:text-slate-400">{it.no ?? '★'}</span>
          <span className="min-w-0 flex-1">
            <span className="block font-medium leading-snug">{it.title}</span>
            <span className="mt-0.5 block text-xs leading-snug text-slate-500 dark:text-slate-400">{it.no === undefined ? it.label : it.range}</span>
          </span>
          {now && <span className="shrink-0 rounded-full bg-brand px-2 py-0.5 text-[0.7rem] font-semibold text-white dark:bg-sky-300 dark:text-slate-950">{t('sabbathSchool.thisWeek', 'Na ten tydzień')}</span>}
        </Link>
      })}
  </div>
}

/** Spis wersji dla młodych rozwijany w karcie bieżącej lekcji. */
function YouthList({ data, label, opensOnOldHash = false, tone = 'text-brand dark:text-sky-300' }: { data: SabbathExtra; label: string; opensOnOldHash?: boolean; tone?: string }) {
  const { hash } = useLocation()
  // samo #materialy to dawny adres
  const [open, setOpen] = useState(hash === extraHash(data.quarter) || (opensOnOldHash && hash === '#materialy'))

  const ref = useScrollToList(data.quarter)

  return <div ref={ref} id={extraHash(data.quarter).slice(1)} className="mt-4 scroll-mt-20">
    <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className={`text-sm font-semibold hover:underline ${tone}`}>{label} <span className={`inline-block transition-transform ${open ? 'rotate-90' : ''}`} aria-hidden>›</span></button>
    {open && <div className="-mx-3 mt-3"><ExtraList data={data} /></div>}
  </div>
}

/** Dzisiejszy dzien lekcji (0 = sobota rozpoczynajaca tydzien) albo -1 poza jej tygodniem. */
function todayIndex(start: string | undefined, count: number, now = new Date()): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(start || '')
  if (!m) return -1
  const diff = Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(+m[1], +m[2] - 1, +m[3])) / 86400000)
  return diff >= 0 && diff < count ? diff : -1
}

const H2 = 'border-b border-slate-200 pb-1 text-[1.15em] font-semibold text-brand dark:border-slate-700 dark:text-brand-light'

function VerseBox({ verse }: { verse: { text: string; ref: string } }) {
  const { t } = useI18n()
  return <blockquote className="mt-4 rounded-xl border-l-4 border-brand bg-brand/10 px-4 py-3 dark:bg-sky-400/10">
    <p className="text-[0.7em] font-bold uppercase tracking-wide text-brand dark:text-sky-300">{t('sabbathSchool.verse', 'Werset przewodni')}</p>
    <p className="mt-1 text-[1.05em] font-medium leading-relaxed">„{verse.text}”</p>
    <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{verse.ref}</p>
  </blockquote>
}

function Questions({ items, start = 1, title }: { items: string[]; start?: number; title?: string }) {
  const { t } = useI18n()
  if (!items.length) return null
  return <section className="mt-8">
    <h2 className={H2}>{title ?? t('sabbathSchool.questions', 'Pytania do rozmowy')}</h2>
    <ol className="mt-3 space-y-3">{items.map((q, i) => <li key={i} className="flex gap-3 rounded-xl border border-slate-200 bg-white p-3.5 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
      <span className="shrink-0 font-semibold tabular-nums text-brand dark:text-sky-300">{start + i}.</span>
      <span className="leading-relaxed">{inline(q)}</span>
    </li>)}</ol>
  </section>
}

/** Podsumowanie jako zwykly tekst, ciekawostki w osobnych kartach - jak w wydruku lekcji. */
function Sections({ items }: { items: { label: string; text: string }[] }) {
  return <>{items.map((s, i) => s.label === 'Ciekawostka'
    ? <aside key={i} className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-slate-800">
        <p className="text-[0.7em] font-bold uppercase tracking-wide text-amber-800">{s.label}</p>
        {s.text.split('\n\n').map((p, j) => <p key={j} className="mt-1.5 leading-relaxed">{p}</p>)}
      </aside>
    : <section key={i} className="mt-8">
        <h2 className={H2}>{s.label}</h2>
        {s.text.split('\n\n').map((p, j) => p.startsWith('- ')
          ? <Prose key={j} text={p} />
          : <p key={j} className="mt-3 leading-relaxed">{p}</p>)}
      </section>)}</>
}

/** Wyróżnienia z tekstu lekcji: **pogrubienie** i *kursywa* (słowa hebrajskie, greckie, tytuły). */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/).filter(Boolean).map((part, i) =>
    part.startsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong>
      : part.startsWith('*') ? <em key={i}>{part.slice(1, -1)}</em>
        : part)
}

/** Akapity i listy punktowane („- ”). */
function Prose({ text }: { text: string }) {
  return <>{text.split('\n\n').map((p, i) => p.startsWith('- ')
    ? <ul key={i} className="mt-3 list-disc space-y-1.5 pl-6 leading-relaxed marker:text-brand dark:marker:text-sky-300">{p.split('\n').map((l, j) => <li key={j}>{inline(l.replace(/^- /, ''))}</li>)}</ul>
    : <p key={i} className="mt-3 leading-relaxed">{inline(p)}</p>)}</>
}

const LEVEL_KEY = 'szk-poziom'
const LEVEL_CARD = [
  '',
  'border-amber-200 bg-amber-50 text-slate-800',
  'border-violet-200 bg-violet-50 text-slate-800',
]
const LEVEL_TAG = ['', 'text-amber-800', 'text-violet-800']

/** Wybrana głębokość studium (1–3), wspólna dla wszystkich dni i zapamiętana w urządzeniu. */
function useDepth(): [number, (n: number) => void] {
  const [depth, setDepth] = useState(() => {
    try {
      const n = Number(localStorage.getItem(LEVEL_KEY))
      return n >= 1 && n <= 3 ? n : 1
    } catch { return 1 }
  })
  return [depth, (n) => {
    setDepth(n)
    try { localStorage.setItem(LEVEL_KEY, String(n)) } catch { /* tryb prywatny */ }
  }]
}

/** Dzień w trzech poziomach: studium zawsze, kolejne poziomy dokładają się pod nim. */
function Levels({ levels }: { levels: SabbathExtraLevel[] }) {
  const { t } = useI18n()
  const [depth, setDepth] = useDepth()
  const level = t('sabbathSchool.level', 'Poziom')
  const next = levels.find((lv) => lv.no === depth + 1)
  let start = 1
  return <>
    <div className="no-print mt-5 grid grid-cols-3 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-800" role="group" aria-label={t('sabbathSchool.depth', 'Jak głęboko chcesz wejść?')}>
      {levels.map((lv) => <button key={lv.no} type="button" aria-pressed={lv.no === depth} onClick={() => setDepth(lv.no)}
        className={`rounded-lg px-1.5 py-1.5 text-center text-sm leading-tight transition ${lv.no === depth ? 'bg-brand font-semibold text-white dark:bg-sky-300 dark:text-slate-950' : 'text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-700'}`}>
        <span className="block text-[0.7rem] opacity-80">{level} {lv.no}</span>{lv.title}
      </button>)}
    </div>
    {levels.filter((lv) => lv.no <= depth).map((lv) => {
      const from = start
      start += lv.questions.length
      return <section key={lv.no} aria-label={`${level} ${lv.no}: ${lv.title}`} className={lv.no > 1 ? 'mt-10' : 'mt-6'}>
        {lv.no > 1 && <h2 className={H2}>{level} {lv.no} · {lv.title}</h2>}
        {lv.sections.map((s, i) => lv.no === 1
          ? <Prose key={i} text={s.text} />
          : <aside key={i} className={`mt-5 rounded-xl border p-4 ${LEVEL_CARD[lv.no - 1] ?? LEVEL_CARD[1]}`}>
              <p className={`text-[0.7em] font-bold uppercase tracking-wide ${LEVEL_TAG[lv.no - 1] ?? LEVEL_TAG[1]}`}>{s.label}</p>
              {s.title && <h3 className="mt-0.5 font-bold leading-snug">{s.title}</h3>}
              {s.text.split('\n\n').map((p, j) => <p key={j} className="mt-1.5 leading-relaxed">{inline(p)}</p>)}
            </aside>)}
        <Questions items={lv.questions} start={from} title={lv.questions.length === 1 ? t('sabbathSchool.question', 'Pytanie do rozmowy') : undefined} />
      </section>
    })}
    {next && <button type="button" onClick={() => setDepth(next.no)} className="no-print mt-8 flex w-full items-center justify-center gap-2 rounded-xl border border-brand/40 px-4 py-3 font-semibold text-brand transition hover:bg-brand/10 dark:border-sky-300/50 dark:text-sky-300">
      {t('sabbathSchool.deeper', 'Wejdź głębiej')}: {next.title} <span aria-hidden>↓</span>
    </button>}
  </>
}

/** Poprzedni temat, spis tematów, następny temat; na skraju kwartału przycisk jest wyszarzony. */
function TopicNav({ prev, all, next }: { prev?: string; all: string; next?: string }) {
  const { t } = useI18n()
  const base = 'whitespace-nowrap rounded-lg border px-1 py-2 text-center text-sm font-semibold'
  const on = `${base} border-brand/40 text-brand transition hover:bg-brand/10 dark:border-sky-300/50 dark:text-sky-200 dark:hover:bg-sky-400/10`
  const off = `${base} border-slate-200 text-slate-400 dark:border-slate-700 dark:text-slate-500`
  const prevLabel = <>‹ {t('sabbathSchool.prevTopic', 'Poprzedni')}</>
  const nextLabel = <>{t('sabbathSchool.nextTopic', 'Następny')} ›</>
  return <nav className="no-print mt-3 grid grid-cols-[1.15fr_1fr_1.15fr] gap-1.5" aria-label={t('sabbathSchool.topics', 'Tematy kwartału')}>
    {prev ? <Link to={prev} className={on}>{prevLabel}</Link> : <span aria-disabled="true" className={off}>{prevLabel}</span>}
    <Link to={all} className={on}>{t('sabbathSchool.allTopics', 'Wszystkie')}</Link>
    {next ? <Link to={next} className={on}>{nextLabel}</Link> : <span aria-disabled="true" className={off}>{nextLabel}</span>}
  </nav>
}

/** Lekcja dzien po dniu: przelacznik dni (dzisiejszy podswietlony i otwarty na start) i tresc wybranego dnia. */
function LessonDays({ item, prev, all, next }: { item: SabbathExtraItem; prev?: string; all: string; next?: string }) {
  const { t } = useI18n()
  const days = item.days ?? []
  const today = todayIndex(item.start, days.length)
  const [pick, setPick] = useState(today >= 0 ? today : 0)
  const day = days[pick]
  if (!day) return null
  const go = (i: number) => {
    setPick(i)
    document.getElementById('dzien')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return <>
    <nav id="dzien" className="no-print mt-5 flex scroll-mt-20 flex-wrap gap-1.5" aria-label={t('sabbathSchool.days', 'Dni lekcji')}>
      {days.map((d, i) => {
        const on = i === pick
        const now = i === today
        return <button key={i} type="button" onClick={() => setPick(i)} aria-pressed={on} aria-current={now ? 'date' : undefined}
          className={`rounded-full border px-3 py-1 text-sm transition ${on ? 'border-brand bg-brand font-semibold text-white dark:border-sky-300 dark:bg-sky-300 dark:text-slate-950' : now ? 'border-brand text-brand ring-1 ring-brand dark:border-sky-300 dark:text-sky-300 dark:ring-sky-300' : 'border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800'}`}>
          {d.when.split(/[ ,]/)[0]}
        </button>
      })}
    </nav>

    <TopicNav prev={prev} all={all} next={next} />

    <section className="mt-6">
      <p className="text-xs font-semibold uppercase tracking-wide text-brand dark:text-sky-300">{day.when}{day.kind ? ` · ${day.kind}` : ''}</p>
      <h2 className="mt-1 text-[1.3em] font-bold leading-tight">{day.title}</h2>
      {pick === today && <p className="mt-2"><span className="rounded-full bg-brand px-2.5 py-0.5 text-xs font-semibold text-white dark:bg-sky-300 dark:text-slate-950">{t('sabbathSchool.today', 'Dzisiaj')}</span></p>}
      {day.texts && <p className="mt-3 text-sm text-slate-600 dark:text-slate-300"><span className="font-semibold">{t('sabbathSchool.texts', 'Teksty')}:</span> {day.texts}</p>}
      {day.reading && <p className="mt-1 text-sm text-slate-600 dark:text-slate-300"><span className="font-semibold">{t('sabbathSchool.reading', 'Do przeczytania')}:</span> {inline(day.reading)}</p>}
      {day.verse && <VerseBox verse={day.verse} />}
      {day.levels?.length
        ? <Levels levels={day.levels} />
        : <>
            <Sections items={day.sections} />
            <Questions items={day.questions} />
          </>}
    </section>

    <nav className="no-print mt-8 flex items-center justify-between gap-3 text-sm">
      {pick > 0 ? <button type="button" onClick={() => go(pick - 1)} className="text-left text-brand-light hover:underline">‹ {days[pick - 1].when.split(',')[0]}</button> : <span />}
      {pick < days.length - 1 ? <button type="button" onClick={() => go(pick + 1)} className="text-right text-brand-light hover:underline">{days[pick + 1].when.split(',')[0]} ›</button> : <span />}
    </nav>
  </>
}

export function SabbathExtraPage() {
  const { quarter = '', id = '' } = useParams()
  const { lang, t } = useI18n()
  const { data: file, failed } = useSabbathExtra()
  const data = allQuarters(file).find((q) => q.quarter === quarter)
  const item = data?.items.find((it) => it.id === id)

  useSetPlace(item?.title)

  const backTo = `/${lang}/szkola-biblijna${data ? extraHash(data.quarter) : '#materialy'}`
  const back = <BackLink to={backTo}>{t('sabbathSchool.title', 'Szkoła Biblijna')}</BackLink>
  if (!file && !failed) return <p className="text-slate-400">{t('common.loading', '…')}</p>
  if (!data || !item) return <div><p className="text-slate-400">{t('sabbathSchool.missing', 'Nie ma takiego materiału. Możliwe, że należy do poprzedniego kwartału.')}</p><div className="mt-3">{back}</div></div>

  const pos = data.items.indexOf(item)
  const prev = pos > 0 ? data.items[pos - 1] : null
  const next = pos < data.items.length - 1 ? data.items[pos + 1] : null
  const now = item.id === currentExtraId(data.items)
  const href = (it: SabbathExtraItem) => `/${lang}/szkola-biblijna/${data.quarter}/${it.id}`
  const sources = item.sources?.length ? item.sources : data.sources
  const note = item.note || data.note
  const hasDays = (item.days?.length ?? 0) > 0

  return <article className="reading">
    {back}

    <header className="mb-4 mt-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-brand dark:text-sky-300">{data.title} · {item.label}{item.range ? ` · ${item.range}` : ''}</p>
      <h1 className="mt-1 text-[1.5em] font-bold leading-tight">{item.title}</h1>
      {now && <p className="mt-2"><span className="rounded-full bg-brand px-2.5 py-0.5 text-xs font-semibold text-white dark:bg-sky-300 dark:text-slate-950">{t('sabbathSchool.thisWeek', 'Na ten tydzień')}</span></p>}
      {hasDays && item.lead && <p className="mt-3 leading-relaxed text-slate-600 dark:text-slate-300">{item.lead}</p>}
    </header>

    <div className="no-print flex justify-end"><FontScale /></div>

    {hasDays
      ? <LessonDays key={item.id} item={item} prev={prev ? href(prev) : undefined} all={backTo} next={next ? href(next) : undefined} />
      : <>
          {item.verse && <VerseBox verse={item.verse} />}
          <Sections items={item.sections} />
          <Questions items={item.questions} />
        </>}

    <nav className="no-print mt-10 flex items-center justify-between gap-3 border-t border-slate-200 pt-4 text-sm dark:border-slate-700">
      {prev ? <Link to={href(prev)} className="text-brand-light hover:underline">‹ {prev.title}</Link> : <span />}
      {next ? <Link to={href(next)} className="text-right text-brand-light hover:underline">{next.title} ›</Link> : <span />}
    </nav>

    <div className="no-print mt-6 flex justify-center">{back}</div>
    {(sources.length > 0 || note) && <div className="mt-8 space-y-1 text-xs text-slate-500">
      {sources.map((s, i) => <p key={i}>{t('sabbathSchool.source', 'Źródło')}: {inline(s)}</p>)}
      {note && <p>{note}</p>}
    </div>}
  </article>
}
