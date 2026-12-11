import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useI18n } from '../i18n'
import { clearBibleHistory, getBibleHistory, type HistoryEntry } from '../lib/bookmarks'

/**
 * Przycisk „…” w srodku « ‹ … › » przy rozdziale (Marek 2026-12-11).
 * Rozwija liste ostatnio czytanych rozdzialow (lib/bookmarks.ts, tylko na tym
 * urzadzeniu). Okienko ma klase .reading-ui - kolory „kartki” go nie dotycza.
 */
export function BibleHistoryButton({
  books,
  basePath,
  current,
  className = '',
}: {
  books: { osis: string; name: string }[]
  basePath: string
  current: { osis: string; chapter: number }
  className?: string
}) {
  const { t, lang } = useI18n()
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<HistoryEntry[]>([])
  const wrap = useRef<HTMLSpanElement>(null)
  const label = t('bible.history', 'Historia czytania')

  useEffect(() => {
    if (!open) return
    function onDown(e: PointerEvent) {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false)
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  function toggle() {
    if (!open) setItems(getBibleHistory())
    setOpen((v) => !v)
  }

  const nameOf = (e: HistoryEntry) => {
    const b = books.find((x) => x.osis === e.osis)
    return b ? `${b.name} ${e.chapter}` : e.ref
  }
  const when = (iso: string) => {
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return ''
    const today = new Date().toDateString() === d.toDateString()
    return today
      ? d.toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' })
      : d.toLocaleDateString(lang, { day: 'numeric', month: 'short' })
  }

  return (
    <span ref={wrap} className="relative inline-flex">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-haspopup="dialog"
        title={label}
        aria-label={label}
        className={className}
      >
        …
      </button>
      {open && (
        <div
          role="dialog"
          aria-label={label}
          className="reading-ui absolute left-0 top-full z-50 mt-2 max-h-[70vh] w-[min(18rem,calc(100vw-1.5rem))] overflow-y-auto overscroll-contain rounded-xl border border-slate-200 bg-white p-2 text-left text-base [font-family:var(--font-ui)] text-slate-900 shadow-xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        >
          <p className="px-1.5 pb-1.5 pt-1 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</p>
          {items.length === 0 ? (
            <p className="px-1.5 pb-2 text-sm text-slate-500 dark:text-slate-400">{t('bible.historyEmpty', 'Historia jest pusta.')}</p>
          ) : (
            <ul>
              {items.map((e) => {
                const here = e.osis === current.osis && e.chapter === current.chapter
                return (
                  <li key={`${e.osis}.${e.chapter}`}>
                    <Link
                      to={`${basePath}/${e.osis}/${e.chapter}`}
                      onClick={() => setOpen(false)}
                      aria-current={here ? 'page' : undefined}
                      className={`flex items-baseline justify-between gap-3 rounded-lg px-2 py-1.5 text-sm transition hover:bg-slate-100 dark:hover:bg-white/10 ${here ? 'font-semibold text-brand dark:text-sky-300' : 'text-slate-800 dark:text-slate-100'}`}
                    >
                      <span className="truncate">{nameOf(e)}</span>
                      <span className="shrink-0 text-xs font-normal text-slate-500 dark:text-slate-400">{when(e.at)}</span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
          {items.length > 0 && (
            <button
              type="button"
              onClick={() => {
                clearBibleHistory()
                setItems([])
              }}
              className="mt-1 w-full rounded-lg border-t border-slate-200 px-2 pb-1 pt-2 text-left text-xs text-slate-500 hover:text-rose-700 dark:border-slate-700 dark:text-slate-400 dark:hover:text-rose-300"
            >
              {t('bible.historyClear', 'Wyczyść historię')}
            </button>
          )}
        </div>
      )}
    </span>
  )
}
