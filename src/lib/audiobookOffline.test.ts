import { describe, expect, it } from 'vitest'
import { bookBytes, savedCount, sizeLabel, slugOfUrl } from './audiobookOffline'
import type { Audiobook } from './audiobook'

const book: Audiobook = {
  slug: 'niesamowita-moc-modlitwy',
  title: 'Niesamowita moc modlitwy',
  author: 'Roger Morneau',
  description: '',
  chapters: [
    { title: 'A', url: 'https://audio.pozytywneaudio.pl/audiobooki/niesamowita-moc-modlitwy/001.mp3', bytes: 1000 },
    { title: 'B', url: 'https://audio.pozytywneaudio.pl/audiobooki/niesamowita-moc-modlitwy/002.mp3', bytes: 2000 },
  ],
}

describe('audiobooki na telefonie', () => {
  it('rozpoznaje ksiazke po adresie nagrania', () => {
    expect(slugOfUrl('https://audio.pozytywneaudio.pl/audiobooki/zycie-ma-sens/001.mp3')).toBe('zycie-ma-sens')
    expect(slugOfUrl('https://jestnadzieja.adwent.pl/audio/pa/audiobooki/zycie-ma-sens/002.mp3?v=abc')).toBe('zycie-ma-sens')
    expect(slugOfUrl('https://jestnadzieja.adwent.pl/audio/muzyka/01_cisza.mp3')).toBeNull()
    expect(slugOfUrl('https://audio.pozytywneaudio.pl/audiobooki/001.mp3')).toBeNull()
    expect(slugOfUrl('nie-adres')).toBeNull()
  })

  it('podaje rozmiar po polsku', () => {
    expect(sizeLabel(243_500_000)).toBe('244 MB')
    expect(sizeLabel(1_234_000_000)).toBe('1,2 GB')
    expect(sizeLabel(10)).toBe('1 MB')
  })

  it('sumuje rozmiar ksiazki tylko wtedy, gdy zna wszystkie rozdzialy', () => {
    expect(bookBytes(book)).toBe(3000)
    expect(bookBytes({ ...book, chapters: [book.chapters[0], { title: 'C', url: 'x' }] })).toBeNull()
  })

  it('liczy zapisane rozdzialy ksiazki', () => {
    const saved = { [book.slug]: { urls: [book.chapters[1].url], bytes: 2000 } }
    expect(savedCount(book, saved)).toBe(1)
    expect(savedCount(book, {})).toBe(0)
  })
})
