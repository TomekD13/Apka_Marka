import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useI18n } from '../i18n'
import { useTheme } from '../theme'
import { trackEvent } from '../lib/analytics'
import {
  READING_BGS,
  READING_FONTS,
  getReadingLook,
  setReadingBg,
  setReadingFont,
  subscribeReadingLook,
  type ReadingBg,
  type ReadingFont,
} from '../lib/readingLook'

/**
 * Wybor czcionki i tla do czytania (Marek 2026-12-11). Te same klocki stoja
 * w okienku przycisku „Aa” przy A- / A+ i w Ustawieniach (Wyglad aplikacji,
 * Czcionki) - stan jest jeden (lib/readingLook.ts), wiec zmiana w jednym
 * miejscu od razu widac w drugim.
 */
export function useReadingLook() {
  return useSyncExternalStore(subscribeReadingLook, getReadingLook, getReadingLook)
}

const FONT_DESC: Record<ReadingFont, [string, string]> = {
  baskerville: ['readingLook.fontBaskerville', 'Klasyczna, szeryfowa'],
  literata: ['readingLook.fontLiterata', 'Do długiego czytania'],
  opensans: ['readingLook.fontOpenSans', 'Prosta, bez szeryfów'],
  atkinson: ['readingLook.fontAtkinson', 'Dla słabszego wzroku'],
  lexend: ['readingLook.fontLexend', 'Pogrubiona, grube litery'],
}

const BG_NAME: Record<ReadingBg, [string, string]> = {
  auto: ['readingLook.bgAuto', 'Domyślne'],
  white: ['readingLook.bgWhite', 'Białe'],
  sepia: ['readingLook.bgSepia', 'Sepia'],
  gray: ['readingLook.bgGray', 'Szare'],
  night: ['readingLook.bgNight', 'Nocne'],
  contrast: ['readingLook.bgContrast', 'Kontrast'],
}

const ring = 'border-brand ring-2 ring-brand/25 dark:border-sky-300 dark:ring-sky-300/25'
const idle = 'border-slate-200 hover:border-slate-400 dark:border-slate-700 dark:hover:border-slate-500'

/** Czcionka, ktora naprawde widac: wybrana albo ta z zestawu w Ustawieniach
 *  (zestaw Outfit czyta Newsreaderem, ktorego nie ma na liscie - wtedy nic nie jest zaznaczone). */
function useActiveFont(): ReadingFont | null {
  const { font } = useReadingLook()
  const { fontSet } = useTheme()
  return font ?? (fontSet === 'outfit' ? null : 'baskerville')
}

export function ReadingFontChoices({ compact = false }: { compact?: boolean }) {
  const { t } = useI18n()
  const active = useActiveFont()
  return (
    <div role="radiogroup" aria-label={t('readingLook.font', 'Czcionka do czytania')} className={compact ? 'space-y-1' : 'space-y-2'}>
      {READING_FONTS.map((f) => {
        const on = f.id === active
        const [key, fallback] = FONT_DESC[f.id]
        return (
          <button
            key={f.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => setReadingFont(f.id)}
            className={`flex w-full items-center gap-3 rounded-lg border bg-white text-left transition dark:bg-slate-900 ${compact ? 'px-2.5 py-1.5' : 'px-3 py-2.5'} ${on ? ring : idle}`}
          >
            <span style={{ fontFamily: f.family, fontWeight: f.weight }} className="w-8 shrink-0 text-center text-lg leading-none text-slate-900 dark:text-white">Aa</span>
            <span className="min-w-0 flex-1">
              <span style={{ fontFamily: f.family, fontWeight: f.weight }} className="block truncate text-[0.95rem] text-slate-900 dark:text-white">{f.name}</span>
              <span className="block text-xs text-slate-500 dark:text-slate-400">{t(key, fallback)}</span>
            </span>
            <span className={`h-3.5 w-3.5 shrink-0 rounded-full border-2 ${on ? 'border-brand bg-brand dark:border-sky-300 dark:bg-sky-300' : 'border-slate-300 dark:border-slate-600'}`} />
          </button>
        )
      })}
    </div>
  )
}

export function ReadingBgChoices({ compact = false }: { compact?: boolean }) {
  const { t } = useI18n()
  const { bg: active } = useReadingLook()
  const { theme } = useTheme()
  return (
    <div role="radiogroup" aria-label={t('readingLook.bg', 'Tło tekstu do czytania')} className={`grid grid-cols-3 gap-2 ${compact ? '' : 'sm:grid-cols-6'}`}>
      {READING_BGS.map((b) => {
        const on = b.id === active
        const [key, fallback] = BG_NAME[b.id]
        // „Domyslne” pokazuje to, co daje motyw aplikacji (jasny albo ciemny)
        const bg = b.bg || (theme === 'dark' ? '#0f172a' : '#f8fafc')
        const fg = b.fg || (theme === 'dark' ? '#f1f5f9' : '#0f172a')
        return (
          <button
            key={b.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => setReadingBg(b.id)}
            className="flex flex-col items-center gap-1 rounded-lg p-0.5 text-center"
          >
            <span
              style={{ backgroundColor: bg, color: fg }}
              className={`flex h-11 w-full items-center justify-center rounded-lg border font-serif text-lg font-semibold transition ${on ? ring : idle}`}
            >
              Aa
            </span>
            <span className={`text-[0.7rem] leading-tight ${on ? 'font-semibold text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-300'}`}>{t(key, fallback)}</span>
          </button>
        )
      })}
    </div>
  )
}

/**
 * Motyw calej aplikacji (jasny / ciemny) - ten sam co w Ustawieniach.
 * W okienku tla stoi osobno, pod kreska (Marek 2026-12-11): tlo do czytania
 * zmienia sama tresc, a to - tlo calej aplikacji.
 */
export function AppThemeChoices() {
  const { t } = useI18n()
  const { theme, setTheme } = useTheme()
  const items = [
    { id: 'light' as const, name: t('readingLook.appLight', 'Jasne'), bg: '#eef2f7', fg: '#0f172a', icon: '☼' },
    { id: 'dark' as const, name: t('readingLook.appDark', 'Ciemne'), bg: '#0f172a', fg: '#f1f5f9', icon: '◐' },
  ]
  return (
    <div role="radiogroup" aria-label={t('readingLook.app', 'Tło aplikacji')} className="grid grid-cols-2 gap-2">
      {items.map((it) => {
        const on = theme === it.id
        return (
          <button
            key={it.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => { if (!on) trackEvent(it.id === 'light' ? 'theme_light' : 'theme_dark'); setTheme(it.id) }}
            style={{ backgroundColor: it.bg, color: it.fg }}
            className={`flex h-11 items-center justify-center gap-2 rounded-lg border text-sm font-semibold transition ${on ? ring : idle}`}
          >
            <span aria-hidden className="text-base leading-none">{it.icon}</span>
            {it.name}
          </button>
        )
      })}
    </div>
  )
}

/** Ikona przycisku tla: kwadracik podzielony po przekatnej na jasne i ciemne (Marek 2026-12-11). */
function BgIcon() {
  return (
    <span
      aria-hidden
      style={{ background: 'linear-gradient(135deg, #f8fafc 50%, #0f172a 50%)' }}
      className="reading-ui inline-block h-[1.25rem] w-[1.25rem] rounded-[0.3rem] border border-slate-400"
    />
  )
}

/** Ikona przycisku czcionki: dwie male litery A w dwoch krojach, po przekatnej. */
function FontIcon() {
  return (
    <span aria-hidden className="relative inline-block h-[1.25rem] w-[1.25rem] leading-none">
      <span className="absolute left-0 top-0 font-serif text-[0.8rem] font-bold">A</span>
      <span className="absolute bottom-0 right-0 text-[0.8rem] font-bold [font-family:Arial,sans-serif]">A</span>
    </span>
  )
}

/**
 * Dwa przyciski w grupie A- / % / A+ (Marek 2026-12-11): z lewej „Aa” - czcionka,
 * z prawej probka koloru - tlo. Kazdy rozwija swoje okienko. Okienko ma klase
 * .reading-ui: kolory „kartki” z index.css go nie dotycza, wyglada jak reszta
 * aplikacji.
 */
export function ReadingLookButton({ kind, className = '' }: { kind: 'font' | 'bg'; className?: string }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const [alignLeft, setAlignLeft] = useState(kind === 'font')
  const wrap = useRef<HTMLSpanElement>(null)
  const label = kind === 'font' ? t('readingLook.font', 'Czcionka do czytania') : t('readingLook.bgShort', 'Tło i kolor tekstu')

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
    // okienko ma ok. 19rem: czcionka rozwija sie w prawo, tlo w lewo -
    // chyba ze z tej strony zabraknie miejsca na ekranie
    const rect = wrap.current?.getBoundingClientRect()
    if (rect) {
      const fitsRight = rect.left + 310 <= window.innerWidth
      const fitsLeft = rect.right >= 310
      setAlignLeft(kind === 'font' ? fitsRight || !fitsLeft : !fitsLeft && fitsRight)
    }
    setOpen((v) => !v)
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
        className={`inline-flex items-center ${className}`}
      >
        {kind === 'font' ? <FontIcon /> : <BgIcon />}
        <span aria-hidden className="ml-0.5 text-[0.6rem] opacity-70">▾</span>
      </button>
      {open && (
        <div
          role="dialog"
          aria-label={label}
          className={`reading-ui absolute top-full z-50 mt-2 max-h-[75vh] w-[min(19rem,calc(100vw-1.5rem))] overflow-y-auto overscroll-contain rounded-xl border border-slate-200 bg-white p-3 text-left text-base [font-family:var(--font-ui)] text-slate-900 shadow-xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 ${alignLeft ? 'left-0' : 'right-0'}`}
        >
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</p>
          {kind === 'font' ? <ReadingFontChoices compact /> : <>
            <ReadingBgChoices compact />
            <div className="mt-3 border-t border-slate-200 pt-3 dark:border-slate-700">
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{t('readingLook.app', 'Tło aplikacji')}</p>
              <AppThemeChoices />
            </div>
          </>}
        </div>
      )}
    </span>
  )
}
