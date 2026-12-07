/**
 * Druk lekcji w skladzie D2: buduje dokument (sklad.ts + sklad.css) i drukuje go w ukrytej ramce,
 * zeby style aplikacji (Tailwind, motyw) nie mieszaly sie ze skladem. PDF = „Zapisz jako PDF” w oknie druku.
 * Na iPhonie/iPadzie Safari drukuje z ramki cala strone, dlatego tam dokument idzie do nowej karty.
 */
import arkusz from './sklad.css?raw'
import { dokument, type Napisy } from './sklad'
import type { Bible, Level, Study } from '../types'

const SHY = '­'

type Dzielnik = { hyphenateSync: (t: string, o?: { hyphenChar?: string; minWordLength?: number }) => string }

/** Dzielenie jak pyphen w skrypcie: slowa od 6 liter, min. 2 litery przed i 3 po przeniesieniu. */
async function dzielnik(lang: string): Promise<((w: string) => string) | undefined> {
  let mod: unknown
  try {
    if (lang === 'pl') mod = await import('hyphen/pl')
    else if (lang === 'en') mod = await import('hyphen/en-us')
    else return undefined
  } catch {
    return undefined   // bez sieci i bez cache - drukujemy bez dzielenia
  }
  const h = ((mod as { default?: Dzielnik }).default ?? mod) as Dzielnik
  return (w) => {
    const cz = h.hyphenateSync(w, { hyphenChar: SHY, minWordLength: 6 }).split(SHY)
    let wynik = cz[0]
    let lewa = cz[0].length
    for (let i = 1; i < cz.length; i++) {
      const prawa = w.length - lewa
      wynik += (lewa >= 2 && prawa >= 3 ? SHY : '') + cz[i]
      lewa += cz[i].length
    }
    return wynik
  }
}

const iOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

async function gotowe(doc: Document) {
  const obrazy = Array.from(doc.images).map((i) => (i.complete ? null : new Promise((r) => { i.onload = i.onerror = r })))
  await Promise.all(obrazy)
  // czcionki (unicode-range) przegladarka pobiera dopiero przy ukladzie strony - wymuszamy go przed fonts.ready
  void doc.body?.offsetHeight
  await new Promise((r) => requestAnimationFrame(() => r(null)))
  await doc.fonts?.ready
}

/** Sugerowana nazwa PDF (Marek 7.12.2026): LekcjaBiblijna_01_AB_JestNadzieja - A Prosto, B Wiecej, C Ekspert. */
export function nazwaPliku(nr: number, poziomy: Level[]) {
  const lit = (['base', 'extended', 'advanced'] as Level[]).map((l, i) => (poziomy.includes(l) ? 'ABC'[i] : '')).join('')
  return `LekcjaBiblijna_${String(nr).padStart(2, '0')}_${lit}_JestNadzieja`
}

export interface Zlecenie {
  study: Study
  bible?: Bible
  lang: string
  poziomy: Level[]
  seria?: string
  napisy: Napisy
}

export async function drukujLekcje(z: Zlecenie) {
  // nowa karta musi powstac od razu po kliknieciu, inaczej Safari ja zablokuje
  const okno = iOS() ? window.open('', '_blank') : null
  const druk = new URL(`${import.meta.env.BASE_URL}druk/`, window.location.origin).href
  const dziel = await dzielnik(z.lang)
  const plik = nazwaPliku(z.study.order, z.poziomy)
  const html = dokument(z.study, z.bible, { lang: z.lang, poziomy: z.poziomy, seria: z.seria, napisy: z.napisy, dziel, druk }, arkusz)
    .replace(/<title>[^<]*<\/title>/, `<title>${plik}</title>`)

  if (okno) {
    okno.document.open()
    okno.document.write(html)
    okno.document.close()
    await gotowe(okno.document)
    okno.focus()
    okno.print()
    return
  }

  const ramka = document.createElement('iframe')
  ramka.setAttribute('aria-hidden', 'true')
  ramka.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'
  document.body.appendChild(ramka)
  const doc = ramka.contentDocument!
  doc.open()
  doc.write(html)
  doc.close()
  await gotowe(doc)
  const w = ramka.contentWindow!
  // nazwe pliku PDF przegladarki biora z tytulu dokumentu - czesc z ramki, czesc ze strony glownej
  const stary = document.title
  document.title = plik
  const sprzatnij = () => { document.title = stary; window.setTimeout(() => ramka.remove(), 1000) }
  w.addEventListener('afterprint', sprzatnij)
  w.focus()
  w.print()
  // print() w wiekszosci przegladarek czeka, az okno druku sie zamknie
  document.title = stary
  // przegladarki bez afterprint w ramce - sprzatamy po minucie
  window.setTimeout(() => ramka.isConnected && ramka.remove(), 60000)
}
