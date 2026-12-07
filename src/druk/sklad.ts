/**
 * Sklad D2 lekcji do druku / PDF (Marek 7.12.2026: „ktos zaznaczy poziomy, ktore chce wydrukowac,
 * i taki sklad dostanie do PDF”). Wierne przeniesienie skryptu BibleApp_robocze/lekcje biblijne/pdf/sklad_D.py
 * (klasy Sklad -> Wariant -> D): ten sam HTML i ten sam CSS (sklad.css), wiec przegladarka sklada strony
 * tak samo jak Chrome w skrypcie. Jedyna roznica: wybrane poziomy (skrypt drukuje zawsze wszystkie).
 * Zmieniasz sklad w skrypcie - zmien tu i w sklad.css.
 */
import type { Bible, Item, Level, NoteItem, OriginalForm, PassageItem, Study } from '../types'

export const LEVELS: Level[] = ['base', 'extended', 'advanced']

export interface Napisy {
  lv: Record<Level, string>
  lekcja: string          // stopka: „Lekcja 1 · tytul”
  ok: string              // „ok.” przed czasem
  min: string
  noty: (n: number) => string   // „12 not”
  zastosowanie: string
  wyzwanie: string
  copyright: string
}

export interface Opcje {
  lang: string
  poziomy: Level[]
  seria?: string
  napisy: Napisy
  /** dzielenie jednego slowa miekkimi lacznikami (pyphen w skrypcie); bez niego tekst idzie bez dzielenia */
  dziel?: (slowo: string) => string
  /** adres katalogu public/druk/ (grafika naglowka) */
  druk: string
}

const NB = ' '
const NIE_SLOWO = '(?<![\\p{L}\\p{N}_])'

function twardePl(t: string) {
  // twarde spacje: spojniki jednoliterowe, odnosniki (Mt 6,26; 1 J 4,8), w. 9, polpauza
  for (let i = 0; i < 2; i++) t = t.replace(new RegExp(NIE_SLOWO + '([aiowuzAIOWUZ]) (?=\\S)', 'gu'), '$1' + NB)
  t = t.replace(new RegExp(NIE_SLOWO + '([1-5]) (?=[A-ZŁ][a-z]{0,3} \\d)', 'gu'), '$1' + NB)
  t = t.replace(new RegExp(NIE_SLOWO + '([A-ZŁ][a-zł]{0,3}) (?=\\d+,\\d)', 'gu'), '$1' + NB)
  t = t.replace(new RegExp(NIE_SLOWO + 'w\\. (?=\\d)', 'gu'), 'w.' + NB)
  return t.split(' –').join(NB + '–')
}

function twardeEn(t: string) {
  // odnosniki (Ps 139:1-4, 1 John 4:8, v. 9), polpauza
  t = t.replace(new RegExp(NIE_SLOWO + '([1-3]) (?=[A-Z][a-z]{1,10} \\d)', 'gu'), '$1' + NB)
  t = t.replace(new RegExp(NIE_SLOWO + '([A-Z][a-z]{0,10}) (?=\\d+:\\d)', 'gu'), '$1' + NB)
  t = t.replace(new RegExp(NIE_SLOWO + '(vv?\\.) (?=\\d)', 'gu'), '$1' + NB)
  return t.split(' –').join(NB + '–')
}

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const escAttr = (t: string) => esc(t).replace(/"/g, '&quot;')

export function zbudujLekcje(d: Study, bible: Bible | undefined, o: Opcje) {
  const twarde = o.lang === 'pl' ? twardePl : twardeEn
  const LV = o.napisy.lv
  const wybrane = new Set(o.poziomy)

  const txt = (t: string, dziel = true) => {
    let s = twarde(esc(t ?? ''))
    if (dziel && o.dziel) s = s.replace(/[A-Za-zÀ-ſ]{6,}/g, (w) => o.dziel!(w))
    s = s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    return s.replace(/\*(.+?)\*/g, '<i>$1</i>')
  }
  const werset = (t: string) => txt(t).replace(/\((\d+)\)\s*/g, '<sup>$1</sup>')
  const verse = (osis: string) => (bible?.verses?.[osis] ?? '…').replace(/¶/g, '')

  const orig = (lst: OriginalForm[]) =>
    '<p class="orig">' +
    lst.map((x) => {
      const rtl = x.lang === 'grc' ? '' : ' dir="rtl"'
      return `<span class="${x.lang}" lang="${x.lang}"${rtl}>${x.text}</span> <i>${x.translit ?? ''}</i>`
    }).join(' <span class="sep">·</span> ') + '</p>'

  const pismo = (it: PassageItem) =>
    it.passage.map((p) => {
      const lab = it.passage.length > 1 ? `<b class="lab">${twarde(p.ref)}</b> ` : ''
      return `<p>${lab}${werset(verse(p.osis))}</p>`
    }).join('')

  const pyt = (it: Item) => (it.questions ?? []).map((q) => `<div class="q"><p>${txt(q.text)}</p></div>`).join('')

  const passage = (it: PassageItem) => {
    // dlugi tekst Pisma wolno podzielic miedzy strony
    const dl = it.passage.reduce((s, p) => s + verse(p.osis).length, 0) > 650 ? ' dl' : ''
    const ref = it.passage.map((p) => p.ref.split(' ').join(NB)).join('; ')
    return `<div class="u ${it.level}${dl}"><div class="l"><h3><span>${ref}</span><span class="tag">${LV[it.level]}</span></h3>` +
      `<div class="pismo">${pismo(it)}</div></div><div class="r"><p class="kom">${txt(it.comment)}</p>${pyt(it)}</div></div>`
  }

  const nota = (it: NoteItem) => {
    const og = it.original?.length ? orig(it.original) : ''
    const lab = it.label.charAt(0).toUpperCase() + it.label.slice(1)
    const dl = it.content.length > 1100 ? ' dl' : ''
    return `<div class="n${dl}"><div class="nh"><h4><span>${txt(lab, false)}</span><span class="tag">${LV[it.level]}</span></h4>${og}</div>` +
      `<div class="nb"><p>${txt(it.content)}</p>${pyt(it)}</div></div>`
  }

  const n = d.order
  const m = d.minutes
  const ile = d.sections.reduce((s, x) => s + x.items.filter((i) => i.level === 'advanced').length, 0)
  const leg = ([
    ['base', `${o.napisy.ok}&nbsp;${m?.base}&nbsp;${o.napisy.min}`],
    ['extended', `${o.napisy.ok}&nbsp;${m?.extended}&nbsp;${o.napisy.min}`],
    ['advanced', o.napisy.noty(ile).replace(' ', '&nbsp;')],
  ] as [Level, string][]).filter(([k]) => wybrane.has(k)).map(([k, t]) => `<span class="${k}"><b>${LV[k]}</b> ${t}</span>`).join('')

  const dzialy = d.sections.map((x) => ({ ...x, items: x.items.filter((i) => wybrane.has(i.level)) })).filter((x) => x.items.length)

  const tyt = `<p class="ser">${esc(o.seria ?? '')}</p><p class="num">${n}</p><h1>${twarde(esc(d.title))}</h1>` +
    `<p class="sum">${txt(d.summary)}</p><p class="leg">${leg}</p>`
  const spis = dzialy.map((x, i) => `<li><span>${i + 1}</span>${twarde(esc(x.heading))}</li>`).join('')
  let h = `<section class="lek" style="page:l${n}"><header><img class="bg" src="${o.druk}niebo.jpg" alt="">` +
    `<img class="art" src="${o.druk}ksiega.svg" alt=""><div class="tyt">${tyt}</div></header><ol class="spis">${spis}</ol><div class="tresc">`
  dzialy.forEach((x, i) => {
    h += `<h2><span>${i + 1}</span>${twarde(esc(x.heading))}</h2>`
    h += x.items.map((it) => (it.type === 'passage' ? passage(it) : nota(it))).join('')
  })
  const a = d.application
  h += `</div><div class="app"><h2 class="zas">${esc(o.napisy.zastosowanie)}</h2><p>${txt(a?.text ?? '')}</p>` +
    `<div class="wyz"><b>${esc(o.napisy.wyzwanie)}</b><p>${txt(a?.challenge ?? '')}</p></div></div>` +
    `<p class="cop">${esc(o.napisy.copyright)}</p></section>`

  const stopka = `${o.napisy.lekcja} ${n}  ·  ${d.title}`.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
  const css = `@page l${n}{@bottom-left{content:"${stopka}"}@bottom-right{content:counter(page)}}`
  return { body: h, css, tytul: `${o.napisy.lekcja} ${n} – ${d.title}` }
}

/** Pelny dokument HTML do druku. `arkusz` = tresc sklad.css. */
export function dokument(d: Study, bible: Bible | undefined, o: Opcje, arkusz: string) {
  const { body, css, tytul } = zbudujLekcje(d, bible, o)
  return `<!doctype html><html lang="${o.lang}"><meta charset="utf-8"><title>${escAttr(tytul)}</title>` +
    `<style>${arkusz.split('__DRUK__').join(o.druk)}${css}</style><body class="D">${body}</body></html>`
}

/** Polska odmiana: 1 nota, 2-4 noty, 5+ not (12 not, 22 noty). */
export function notyPl(n: number) {
  const f = n === 1 ? 'nota' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'noty' : 'not'
  return `${n} ${f}`
}
