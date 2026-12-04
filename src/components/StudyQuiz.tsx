import { useEffect, useRef, useState } from 'react'
import { useI18n } from '../i18n'
import { loadQuiz, loadQuizIndex } from '../content'
import type { Quiz, QuizLevel, QuizQuestion } from '../types'

/**
 * Quiz pod studium - dla chetnych (2026-12-05, na razie tylko wersja testowa).
 * Dwa poziomy: prosty i zaawansowany, po 7 pytan z czterema odpowiedziami.
 * Kolejnosc odpowiedzi tasujemy przy kazdym podejsciu. Wynikow nigdzie nie zapisujemy.
 */

type Shown = { q: QuizQuestion; order: number[] }

function shuffled(n: number): number[] {
  const a = Array.from({ length: n }, (_, i) => i)
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']

export function StudyQuiz({ studyId }: { studyId: string }) {
  const { lang, t } = useI18n()
  const [quiz, setQuiz] = useState<Quiz | null>(null)
  const [level, setLevel] = useState<QuizLevel | null>(null)
  const [round, setRound] = useState<Shown[]>([])
  const [idx, setIdx] = useState(0)
  const [chosen, setChosen] = useState<number | null>(null)
  const [score, setScore] = useState(0)
  const box = useRef<HTMLElement>(null)

  useEffect(() => {
    let live = true
    setQuiz(null)
    setLevel(null)
    loadQuizIndex(lang)
      .then((ix) => (ix.ids.includes(studyId) ? loadQuiz(lang, studyId) : null))
      .then((q) => { if (live) setQuiz(q) })
      .catch(() => { if (live) setQuiz(null) })
    return () => { live = false }
  }, [lang, studyId])

  if (!quiz) return null

  const levelName = (l: QuizLevel) => (l === 'basic' ? t('quiz.basic', 'Prosty') : t('quiz.advanced', 'Zaawansowany'))
  const keepInView = () => window.setTimeout(() => box.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 0)

  const start = (l: QuizLevel) => {
    const qs = quiz[l] ?? []
    setRound(qs.map((q) => ({ q, order: shuffled(q.options.length) })))
    setLevel(l)
    setIdx(0)
    setChosen(null)
    setScore(0)
    keepInView()
  }

  const pick = (opt: number) => {
    if (chosen !== null) return
    setChosen(opt)
    if (opt === round[idx].q.answer) setScore((s) => s + 1)
  }

  const next = () => {
    setIdx((i) => i + 1)
    setChosen(null)
    keepInView()
  }

  const total = round.length
  const finished = level !== null && idx >= total
  const cur = level !== null && !finished ? round[idx] : null

  const btn =
    'rounded-lg px-4 py-2 text-sm font-medium border transition-colors '
  const primary = btn + 'bg-indigo-600 border-indigo-600 text-white hover:bg-indigo-700'
  const secondary = btn + 'bg-white border-indigo-300 text-indigo-900 hover:bg-indigo-100'

  return (
    <section ref={box} className="no-print mt-8 scroll-mt-20 rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-slate-800">
      <h2 className="text-[1.15em] font-semibold text-indigo-900">{t('quiz.title', 'Quiz dla chętnych')}</h2>

      {level === null && (
        <>
          <p className="mt-2 study-prose">
            {t('quiz.intro', 'Sprawdź, co zostało Ci z tej lekcji. Siedem pytań, przy każdym cztery odpowiedzi. Wybierz poziom.')}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button className={primary} onClick={() => start('basic')}>{levelName('basic')}</button>
            <button className={primary} onClick={() => start('advanced')}>{levelName('advanced')}</button>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            {t('quiz.levelsHint', 'Prosty – z głównego toku lekcji. Zaawansowany – także z poziomów Więcej i Ekspert.')}
          </p>
        </>
      )}

      {cur && (
        <div className="mt-2">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>{levelName(level!)}</span>
            <span>
              {t('quiz.question', 'Pytanie')} {idx + 1} / {total}
            </span>
          </div>
          <div className="mt-1 flex gap-1" aria-hidden="true">
            {round.map((_, i) => (
              <span key={i} className={'h-1.5 flex-1 rounded-full ' + (i < idx ? 'bg-indigo-500' : i === idx ? 'bg-indigo-300' : 'bg-indigo-100')} />
            ))}
          </div>

          <p className="mt-3 font-medium study-prose">{cur.q.q}</p>

          <div className="mt-3 grid gap-2" role="group">
            {cur.order.map((opt, pos) => {
              const isAnswer = opt === cur.q.answer
              const isChosen = opt === chosen
              let cls = 'border-slate-300 bg-white hover:bg-indigo-100'
              if (chosen !== null) {
                if (isAnswer) cls = 'border-emerald-500 bg-emerald-100 text-emerald-950'
                else if (isChosen) cls = 'border-rose-400 bg-rose-100 text-rose-950'
                else cls = 'border-slate-200 bg-white text-slate-500'
              }
              return (
                <button
                  key={opt}
                  onClick={() => pick(opt)}
                  disabled={chosen !== null}
                  aria-pressed={isChosen}
                  className={'flex items-start gap-3 rounded-lg border px-3 py-2 text-left disabled:cursor-default ' + cls}
                >
                  <span className="mt-0.5 shrink-0 text-xs font-semibold text-slate-400">{LETTERS[pos]}</span>
                  <span className="flex-1">{cur.q.options[opt]}</span>
                  {chosen !== null && isAnswer && <span aria-hidden="true">✓</span>}
                  {chosen !== null && isChosen && !isAnswer && <span aria-hidden="true">✗</span>}
                </button>
              )
            })}
          </div>

          <div aria-live="polite">
            {chosen !== null && (
              <div className="mt-3 rounded-lg bg-white/70 p-3">
                <p className={'font-semibold ' + (chosen === cur.q.answer ? 'text-emerald-800' : 'text-rose-800')}>
                  {chosen === cur.q.answer ? t('quiz.correct', 'Dobrze!') : t('quiz.wrong', 'Nie tym razem.')}
                </p>
                <p className="mt-1 study-prose">
                  {cur.q.explain}
                  {cur.q.ref ? <span className="text-slate-500"> ({cur.q.ref})</span> : null}
                </p>
                <button className={primary + ' mt-3'} onClick={next}>
                  {idx + 1 < total ? t('quiz.next', 'Dalej') : t('quiz.result', 'Zobacz wynik')}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {finished && (
        <div className="mt-2" aria-live="polite">
          <p className="text-xs text-slate-500">{levelName(level!)}</p>
          <p className="mt-1 text-[1.4em] font-semibold text-indigo-900">
            {t('quiz.score', 'Twój wynik')}: {score} / {total}
          </p>
          <p className="mt-1 study-prose">
            {score === total
              ? t('quiz.msgAll', 'Wszystko dobrze. Ta lekcja została z Tobą.')
              : score >= Math.ceil(total / 2)
                ? t('quiz.msgMost', 'Dobry wynik. Do pytań, które sprawiły kłopot, warto wrócić w lekcji.')
                : t('quiz.msgFew', 'To nie egzamin. Wróć spokojnie do lekcji i spróbuj jeszcze raz.')}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button className={primary} onClick={() => start(level!)}>{t('quiz.again', 'Jeszcze raz')}</button>
            <button className={secondary} onClick={() => start(level === 'basic' ? 'advanced' : 'basic')}>
              {t('quiz.switchTo', 'Poziom')}: {levelName(level === 'basic' ? 'advanced' : 'basic')}
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
