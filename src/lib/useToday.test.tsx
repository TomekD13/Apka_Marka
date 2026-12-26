import { act, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EduTodayActions } from '../components/EduTodayActions'
import { EduList } from '../pages/Edu'
import type { EduIndex } from '../types'
import { msToMidnight, useToday } from './useToday'

const index = { items: [
  { nr: 74, date: '2026-12-27', dateLabel: '27 grudnia', title: 'Dobro', ref: '' },
  { nr: 75, date: '2026-12-28', dateLabel: '28 grudnia', title: 'List', ref: '' },
] } as unknown as EduIndex
const loadEdu = vi.fn((..._a: unknown[]) => Promise.resolve(index))

vi.mock('../i18n', () => ({ useI18n: () => ({ lang: 'pl', t: (_p: string, f = '') => f }) }))
vi.mock('../content', () => ({ loadEdu: (...a: unknown[]) => loadEdu(...a), loadEduItem: vi.fn() }))

let draws = 0
function Day() { draws++; return <p>{useToday()}</p> }

describe('nowy dzien o polnocy czytelnika', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 11, 27, 23, 58, 0)); draws = 0; loadEdu.mockClear() })
  afterEach(() => vi.useRealTimers())

  it('liczy czas do lokalnej polnocy', () => {
    expect(msToMidnight(new Date(2026, 11, 27, 23, 59, 0))).toBe(61_000)
  })
  it('data zmienia sie sama, a w ciagu dnia nic nie rysuje sie od nowa', () => {
    vi.setSystemTime(new Date(2026, 11, 27, 9, 0, 0))
    render(<Day />)
    act(() => { vi.advanceTimersByTime(14 * 3600_000) })
    expect(draws).toBe(1)
    act(() => { vi.advanceTimersByTime(3600_000 + 2000) })
    expect(screen.getByText('2026-12-28')).toBeTruthy()
    expect(draws).toBe(2)
  })
  it('po wybudzeniu telefonu sprawdza date od razu', () => {
    render(<Day />)
    vi.setSystemTime(new Date(2026, 11, 28, 7, 0, 0))
    act(() => { document.dispatchEvent(new Event('visibilitychange')) })
    expect(screen.getByText('2026-12-28')).toBeTruthy()
  })
  it('kafelek „Dzisiaj” przechodzi na nowy material', () => {
    render(<MemoryRouter><EduTodayActions index={index} lang="pl" /></MemoryRouter>)
    expect(screen.getByText('Dobro')).toBeTruthy()
    act(() => { vi.advanceTimersByTime(122_000) })
    expect(screen.getByText('List')).toBeTruthy()
  })
  it('na spisie znika klodka, a spis dociaga sie z sieci', async () => {
    render(<MemoryRouter><EduList limit={5} /></MemoryRouter>)
    await act(async () => { await Promise.resolve() })
    expect(screen.queryByRole('link', { name: /List/ })).toBeNull()
    await act(async () => { vi.advanceTimersByTime(122_000) })
    expect(screen.getByRole('link', { name: /List/ })).toBeTruthy()
    expect(loadEdu).toHaveBeenLastCalledWith('pl', true)
  })
})
