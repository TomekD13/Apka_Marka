import { useEffect, useState } from 'react'
import { useI18n } from '../i18n'
import { loadIndex } from '../content'
import { levelRank } from './LevelToggle'
import { drukujLekcje } from '../druk/drukuj'
import { LEVELS, notyPl } from '../druk/sklad'
import type { Bible, Level, Study } from '../types'

// Druk / PDF lekcji w skladzie D2 (src/druk/). Czytelnik zaznacza poziomy - dowolny zestaw,
// domyslnie ten, ktory wlasnie czyta (poziomy sa addytywne: Wiecej = Prosto + Wiecej).
const KOLOR: Record<Level, string> = { base: '#cfe8c9', extended: '#cfe2f5', advanced: '#f6d0d0' }

type Props = { open: boolean; onClose: () => void; study: Study; bible?: Bible; level: Level }

export function PrintDialog({ open, onClose, study, bible, level }: Props) {
  const { t, lang } = useI18n()
  const [wybor, setWybor] = useState<Level[]>([])
  const [czekam, setCzekam] = useState(false)

  useEffect(() => {
    if (open) setWybor(LEVELS.filter((l) => levelRank(l) <= levelRank(level)))
  }, [open, level])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  const przelacz = (l: Level) => setWybor((w) => (w.includes(l) ? w.filter((x) => x !== l) : LEVELS.filter((x) => x === l || w.includes(x))))

  const drukuj = async () => {
    setCzekam(true)
    try {
      const seria = study.seriesId ? (await loadIndex(lang).catch(() => null))?.series.find((s) => s.id === study.seriesId)?.title : undefined
      await drukujLekcje({
        study, bible, lang, poziomy: wybor, seria,
        napisy: {
          lv: { base: t('reader.base', 'Prosto'), extended: t('reader.extended', 'Więcej'), advanced: t('reader.advanced', 'Ekspert') },
          lekcja: t('print.lesson', 'Lekcja'),
          ok: t('print.approx', 'ok.'),
          min: t('reader.minutes', 'min'),
          noty: lang === 'pl' ? notyPl : (n) => `${n} ${n === 1 ? 'note' : 'notes'}`,
          zastosowanie: t('print.application', 'Zastosowanie'),
          wyzwanie: t('reader.challenge', 'Wyzwanie'),
          copyright: t('print.copyright', bible?.license ?? ''),
        },
      })
      onClose()
    } finally {
      setCzekam(false)
    }
  }

  return (
    <div
      className="no-print fixed inset-0 z-40 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="w-full max-w-md rounded-t-2xl bg-white p-5 text-slate-800 shadow-xl [color-scheme:light] sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-lg font-bold text-slate-900">{t('print.title', 'Drukuj / PDF')}</h2>
        <p className="mt-1 text-sm text-slate-500">{t('print.choose', 'Zaznacz poziomy, które chcesz mieć na wydruku.')}</p>

        <div className="mt-3 space-y-2">
          {LEVELS.map((l) => (
            <label key={l} className="flex items-center gap-3 rounded-lg border border-slate-200 px-3 py-2 text-sm">
              <input
                type="checkbox"
                checked={wybor.includes(l)}
                onChange={() => przelacz(l)}
                className="h-4 w-4 rounded border-slate-300 text-brand focus:ring-brand"
              />
              <span className="rounded-full px-2.5 py-0.5 font-semibold" style={{ background: KOLOR[l] }}>{t(`reader.${l}`, l)}</span>
            </label>
          ))}
        </div>

        <p className="mt-3 text-xs text-slate-500">
          {t('print.hint', 'W oknie drukowania wybierz drukarkę albo „Zapisz jako PDF”.')}
        </p>

        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <button onClick={onClose} className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100">
            {t('share.cancel', 'Anuluj')}
          </button>
          <button
            onClick={drukuj}
            disabled={!wybor.length || czekam}
            className="rounded-md bg-brand px-4 py-1.5 text-sm font-semibold text-white hover:bg-brand-light disabled:opacity-50"
          >
            {czekam ? t('common.loading', '…') : t('print.go', 'Drukuj')}
          </button>
        </div>
      </div>
    </div>
  )
}
