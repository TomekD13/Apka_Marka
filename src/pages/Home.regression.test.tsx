import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import extra from '../../public/content/pl/sabbath-extra.json'
import { loadEdu } from '../content'
import { Home } from './Home'

vi.mock('../content', () => ({ loadEdu: vi.fn(), loadSabbathExtra: vi.fn(async () => extra) }))
vi.mock('../i18n', () => ({
  useI18n: () => ({ lang: 'pl', t: (_path: string, fallback = '') => fallback }),
}))
vi.mock('../lib/sabbathSchool', async (original) => ({
  ...(await original<typeof import('../lib/sabbathSchool')>()),
  fallbackUrl: () => 'https://example.com',
  findCurrentLesson: vi.fn().mockResolvedValue(null),
}))
vi.mock('../components/AppNavigation', () => ({ AppIcon: () => <span /> }))
vi.mock('../components/DailyOccasionVerse', () => ({ DailyOccasionVerse: () => <div /> }))
vi.mock('../components/PageHeading', () => ({ PageHeading: () => <div /> }))

const index = {
  lang: 'pl',
  items: [
    { nr: 1, date: '2099-09-05', dateLabel: '5 września', open: true, title: 'Pierwszy materiał', ref: '', audio: true },
    { nr: 2, date: '2099-09-06', dateLabel: '6 września', title: 'Drugi materiał', ref: '' },
  ],
}

describe('strona główna — Szkoła Biblijna w wersji dla młodych', () => {
  beforeEach(() => vi.mocked(loadEdu).mockResolvedValue(index))
  afterEach(() => vi.useRealTimers())

  it('w jednej karcie Szkoły Biblijnej prowadzi też do lekcji dla młodych na ten tydzień', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2027-01-05T10:00:00'))
    render(<MemoryRouter><Home /></MemoryRouter>)

    const youth = await screen.findByRole('link', { name: 'Wersja dla młodych' })
    expect(youth).toHaveAttribute('href', '/pl/szkola-biblijna/2027-1/2')
    expect(youth.closest('article')).toContainElement(screen.getByRole('link', { name: 'Otwórz lekcję' }))
  })
})

describe('strona główna — tekst na dziś z Człowieka Nadziei', () => {
  beforeEach(() => vi.mocked(loadEdu).mockResolvedValue(index))

  it('przed startem cyklu prowadzi do pierwszego (otwartego) materiału i do spisu', async () => {
    render(<MemoryRouter><Home /></MemoryRouter>)

    expect(await screen.findByRole('link', { name: 'Otwórz materiał' })).toHaveAttribute('href', '/pl/seria/1')
    expect(screen.getByRole('link', { name: 'Wszystkie materiały' })).toHaveAttribute('href', '/pl/seria')
    expect(screen.getByText('Pierwszy materiał')).toBeInTheDocument()
  })
})
