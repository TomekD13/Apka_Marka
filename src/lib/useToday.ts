// Dzisiejsza data czytelnika jako stan: o polnocy jego czasu ekran przelicza sie sam,
// wiec nowy material Czlowieka Nadziei otwiera sie bez odswiezania strony (autor, 2026-12-26).
// Bez przeladowania - nagranie gra dalej, a czytany tekst zostaje na miejscu.
import { useEffect, useRef, useSyncExternalStore } from 'react'
import { todayIso } from './availability'

const HOUR = 3600_000

/** Ile ms do najblizszej lokalnej polnocy (z sekunda zapasu). Dzien liczy kalendarz, wiec zmiana czasu nie szkodzi. */
export function msToMidnight(now = new Date()): number {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1).getTime() - now.getTime()
}

function subscribe(onChange: () => void): () => void {
  let timer = 0
  // najwyzej godzina naraz: po zmianie strefy albo zegara w telefonie polnoc wypada kiedy indziej
  const plan = () => { timer = window.setTimeout(() => { onChange(); plan() }, Math.min(msToMidnight(), HOUR)) }
  // uspiony telefon nie odlicza czasu - po powrocie do aplikacji sprawdzamy od razu
  const wake = () => { window.clearTimeout(timer); onChange(); plan() }
  plan()
  document.addEventListener('visibilitychange', wake)
  window.addEventListener('focus', wake)
  window.addEventListener('pageshow', wake)
  return () => {
    window.clearTimeout(timer)
    document.removeEventListener('visibilitychange', wake)
    window.removeEventListener('focus', wake)
    window.removeEventListener('pageshow', wake)
  }
}

/** Data RRRR-MM-DD; komponent rysuje sie od nowa tylko wtedy, gdy dzien naprawde sie zmieni. */
export function useToday(): string {
  return useSyncExternalStore(subscribe, () => todayIso())
}

/** Dociaga dane z sieci, gdy przy otwartej stronie zacznie sie nowy dzien. `load` zwraca sprzatanie jak w useEffect. */
export function useOnNewDay(load: () => void | (() => void)): void {
  const today = useToday()
  const last = useRef(today)
  const run = useRef(load)
  run.current = load
  useEffect(() => {
    if (last.current === today) return
    last.current = today
    return run.current()
  }, [today])
}
