import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { loadPray40 } from '../content'
import { Hope } from './Hope'

vi.mock('../content', () => ({ loadPray40: vi.fn() }))
vi.mock('../i18n', () => ({
  useI18n: () => ({ lang: 'pl', t: (_path: string, fallback = '') => fallback }),
}))

const index = {
  lang: 'pl',
  days: [
    { day: 1, date: '2099-09-05', dateLabel: '5 września', title: 'Pierwszy materiał', ref: 'Rdz 1', lead: '...' },
    { day: 2, date: '2099-09-06', dateLabel: '6 września', title: 'Ten tytuł ma pozostać na liście', ref: 'Rdz 2', lead: '...' },
  ],
}

describe('#JestNadzieja — regresja strony wyboru', () => {
  beforeEach(() => vi.mocked(loadPray40).mockResolvedValue(index))

  it('prowadzi do 40 dni jednym kafelkiem i nie rozwija listy na stronie wyboru', async () => {
    render(<MemoryRouter><Hope /></MemoryRouter>)

    expect(await screen.findByRole('link', { name: /40 dni modlitwy/ })).toHaveAttribute('href', '/pl/40-dni')
    expect(screen.queryByText('Ten tytuł ma pozostać na liście')).not.toBeInTheDocument()
  })

  it('ma wejście do 10 Dni Modlitwy 2027 zaraz pod Człowiekiem Nadziei', async () => {
    render(<MemoryRouter><Hope /></MemoryRouter>)

    const dni10 = await screen.findByRole('link', { name: /10 Dni Modlitwy 2027/ })
    expect(dni10).toHaveAttribute('href', '/pl/modlitwa/10dni_2027')
    const links = screen.getAllByRole('link')
    expect(links.indexOf(dni10)).toBe(links.indexOf(screen.getByRole('link', { name: /Człowiek Nadziei/ })) + 1)
  })

  it('prowadzi do listy materiałów edukacyjnych, nie do konkretnego materiału', async () => {
    render(<MemoryRouter><Hope /></MemoryRouter>)

    await waitFor(() => expect(screen.getByRole('link', { name: /Człowiek Nadziei/ })).toHaveAttribute('href', '/pl/seria'))
  })

  it('zachowuje widoczną drogę powrotu do menu głównego', async () => {
    render(<MemoryRouter><Hope /></MemoryRouter>)

    expect(await screen.findByRole('link', { name: /Menu główne/ })).toHaveAttribute('href', '/pl')
  })
})
