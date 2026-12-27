import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import extra from '../../public/content/pl/sabbath-extra.json'
import { BibleLessons, SabbathExtraPage } from './BibleLessons'

vi.mock('../i18n', () => ({ useI18n: () => ({ lang: 'pl', t: (_p: string, f = '') => f }) }))
vi.mock('../place', () => ({ useSetPlace: () => {} }))
vi.mock('../content', () => ({ loadSabbathExtra: async () => extra }))
vi.mock('../components/FontScale', () => ({ FontScale: () => null }))

const open = (path: string) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/:lang/lekcje-biblijne" element={<BibleLessons />} />
      <Route path="/:lang/lekcje-biblijne/:quarter/:id" element={<SabbathExtraPage />} />
    </Routes>
  </MemoryRouter>
)
const at = (iso: string) => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(iso)) }

describe('Szkoła Biblijna - lekcja w trzech poziomach', () => {
  beforeEach(() => { localStorage.clear(); vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline'))) })
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

  it('zaczyna od studium z dwoma pytaniami, kolejne poziomy dokładają po jednym', async () => {
    at('2026-12-29T10:00:00')
    open('/pl/lekcje-biblijne/2027-1/1')
    expect(await screen.findByRole('heading', { name: 'Legenda do mapy' })).toBeInTheDocument() // wtorek
    expect(screen.getByText('2.')).toBeInTheDocument()
    expect(screen.queryByText('3.')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Wejdź głębiej/ }))
    expect(screen.getByRole('heading', { name: 'Lwy z Babilonu' })).toBeInTheDocument()
    expect(screen.getByText('3.')).toBeInTheDocument()
    expect(screen.queryByText('4.')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Poziom 3/ }))
    expect(screen.getByRole('heading', { name: 'Księga bez cytatów' })).toBeInTheDocument()
    expect(screen.getByText('4.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Wejdź głębiej/ })).not.toBeInTheDocument()
    expect(document.body.textContent).not.toContain('*')
    expect(localStorage.getItem('szk-poziom')).toBe('3')
  })

  it('każdy dzień ma układ pytań 2 + 1 + 1', () => {
    const days = extra.more[0].items[0].days
    expect(days).toHaveLength(8)
    for (const d of days as { levels: { questions: string[] }[] }[]) expect(d.levels.map((lv) => lv.questions.length)).toEqual([2, 1, 1])
  })

  it('stara lekcja bez poziomów wygląda jak dotąd', async () => {
    at('2026-12-22T10:00:00')
    open('/pl/lekcje-biblijne/2026-4/13')
    expect(await screen.findByRole('heading', { name: 'Podsumowanie' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Poziom/ })).not.toBeInTheDocument()
  })

  it('przed startem wersja dla młodych stoi osobno, pod materiałami do trwającego kwartału', async () => {
    at('2026-12-22T10:00:00')
    open('/pl/lekcje-biblijne')
    const blocks = await screen.findAllByRole('button', { name: /Materiały dodatkowe|Wersja dla młodych/ })
    expect(blocks).toHaveLength(3)
    expect(blocks[0]).toHaveTextContent('Dar proroctwa')
    expect(blocks[1]).toHaveTextContent('Wersja dla młodych')
    expect(blocks[2]).toHaveTextContent('Wielkie proroctwa apokaliptyczne')
    expect(screen.queryByRole('link', { name: 'Wersja dla młodych' })).not.toBeInTheDocument()
  })

  it('w trakcie kwartału wersja dla młodych siedzi w karcie bieżącej lekcji', async () => {
    at('2026-12-28T10:00:00')
    open('/pl/lekcje-biblijne')
    const link = await screen.findByRole('link', { name: 'Wersja dla młodych' })
    expect(link).toHaveAttribute('href', '/pl/lekcje-biblijne/2027-1/1')
    expect(screen.queryByRole('button', { name: /Wersja dla młodych/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Abecadło proroctw/ })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Wszystkie lekcje dla młodych/ }))
    expect(screen.getByRole('link', { name: /Abecadło proroctw/ })).toHaveAttribute('href', '/pl/lekcje-biblijne/2027-1/2')
  })

  it('materiały dodatkowe 2027/I mają tydzień 1 z dniami, bez poziomów', async () => {
    at('2026-12-28T10:00:00')
    open('/pl/lekcje-biblijne')
    const blocks = await screen.findAllByRole('button', { name: /Materiały dodatkowe/ })
    expect(blocks[0]).toHaveTextContent('Wielkie proroctwa apokaliptyczne')
    fireEvent.click(blocks[0])
    fireEvent.click(screen.getByRole('link', { name: /Interpretowanie proroctw apokaliptycznych/ }))
    expect(await screen.findByRole('heading', { name: 'Ostrzeżenie, które ratuje życie' })).toBeInTheDocument() // poniedziałek
    expect(screen.getAllByText('Ciekawostka')).toHaveLength(2)
    expect(screen.queryByRole('button', { name: /Poziom/ })).not.toBeInTheDocument()
  })

  it('powrót z lekcji dla młodych zastaje spis rozwinięty', async () => {
    at('2026-12-28T10:00:00')
    open('/pl/lekcje-biblijne#materialy-2027-1')
    expect(await screen.findByRole('link', { name: /Abecadło proroctw/ })).toBeInTheDocument()
  })
})
