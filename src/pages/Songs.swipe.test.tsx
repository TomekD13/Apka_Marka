import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { SongPage } from './Songs'

vi.mock('../i18n', () => ({ useI18n: () => ({ lang: 'pl', t: (_k: string, f = '') => f }) }))
vi.mock('../place', () => ({ useSetPlace: () => {} }))
const song = (nr: number) => ({ nr, title: `Pieśń ${nr}`, stanzas: [{ n: 1, text: `Tekst ${nr}` }] })
vi.mock('../content', () => ({ loadSongs: async () => ({ lang: 'pl', title: 'Śpiewnik', songs: [song(430), song(431), song(432)] }) }))

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>
}

function open(nr: number) {
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo
  render(
    <MemoryRouter initialEntries={[`/pl/spiewnik/${nr}`]}>
      <Routes><Route path="/:lang/spiewnik/:nr" element={<><SongPage /><Where /></>} /></Routes>
    </MemoryRouter>
  )
}

function swipe(dx: number, dy = 0) {
  fireEvent.touchStart(window, { touches: [{ clientX: 200, clientY: 300 }] })
  fireEvent.touchEnd(window, { changedTouches: [{ clientX: 200 + dx, clientY: 300 + dy }] })
}

describe('Spiewnik - przechodzenie miedzy piesniami', () => {
  it('strzalki prowadza do sasiednich piesni', async () => {
    open(431)
    expect(await screen.findByRole('link', { name: /Poprzednia pieśń: 430/ })).toHaveAttribute('href', '/pl/spiewnik/430')
    expect(screen.getByRole('link', { name: /Następna pieśń: 432/ })).toHaveAttribute('href', '/pl/spiewnik/432')
  })

  it('na koncu spiewnika nie ma strzalki dalej', async () => {
    open(432)
    await screen.findByText('Tekst 432')
    expect(screen.queryByRole('link', { name: /Następna pieśń/ })).not.toBeInTheDocument()
  })

  it('przesuniecie palcem w lewo - nastepna, w prawo - poprzednia', async () => {
    open(431)
    await screen.findByText('Tekst 431')
    swipe(-120)
    expect(await screen.findByText('Tekst 432')).toBeInTheDocument()
    expect(screen.getByTestId('where')).toHaveTextContent('/pl/spiewnik/432')
    swipe(120)
    expect(await screen.findByText('Tekst 431')).toBeInTheDocument()
  })

  it('przewijanie w dol i krotki ruch nie zmieniaja piesni', async () => {
    open(431)
    await screen.findByText('Tekst 431')
    swipe(-90, -200)
    swipe(-40)
    expect(screen.getByTestId('where')).toHaveTextContent('/pl/spiewnik/431')
  })

  it('okienko z numerem otwiera inna piesn, nieznany numer nic nie robi', async () => {
    open(431)
    const box = await screen.findByRole('textbox', { name: /Numer pieśni/ })
    fireEvent.change(box, { target: { value: '999' } })
    expect(screen.getByRole('button', { name: 'Otwórz' })).toBeDisabled()
    fireEvent.change(box, { target: { value: '430' } })
    fireEvent.submit(box.closest('form')!)
    expect(await screen.findByText('Tekst 430')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: /Numer pieśni/ })).toHaveValue('')
  })

  it('strzalki z klawiatury', async () => {
    open(431)
    await screen.findByText('Tekst 431')
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(await screen.findByText('Tekst 432')).toBeInTheDocument()
  })
})
