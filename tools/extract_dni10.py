"""10 Dni Modlitwy 2027: docx (druk) -> public/content/pl/dni10.json

Uzycie:  python -I tools/extract_dni10.py "<plik.docx>"

Bierze tylko przewodniki na dni 1-10 (styl akapitu 02dzie10 = „Dzien N”). Tekst idzie bez zmian,
zwykly tekst; naglowki (06rdtytu10) to tytuly sekcji. W dniu 10 „Modlitwa Slowem Bozym” jest
w zrodle zwyklym akapitem, nie naglowkiem - skrypt traktuje ja jak naglowek we wszystkich dniach.
"""
import datetime, json, re, sys, zipfile
from pathlib import Path

if len(sys.argv) < 2:
    sys.exit(__doc__)
START = datetime.date(2027, 1, 7)  # dzien 1 (czwartek), dzien 10 = sobota 16.01; decyzja Marka 2026-12-20
OUT = Path(__file__).resolve().parent.parent / 'public' / 'content' / 'pl' / 'dni10.json'

xml = zipfile.ZipFile(sys.argv[1]).read('word/document.xml').decode('utf8')
paras = []
for p in re.findall(r'<w:p[ >].*?</w:p>', xml, flags=re.S):
    st = re.search(r'<w:pStyle w:val="([^"]+)"', p)
    t = ''.join(re.findall(r'<w:t[^>]*>([^<]*)</w:t>', p))
    t = t.replace('&amp;', '&').replace('&lt;', '<').replace('&gt;', '>').replace('&quot;', '"').replace('&apos;', "'")
    t = t.replace(' \u2014 ', ' \u2013 ').replace('\u2014', '\u2013')  # regula projektu: polo-pauza, nie pauza
    paras.append((st.group(1) if st else '-', re.sub(r'[ \t]+', ' ', t).strip()))

days, cur, stage = [], None, None
for style, t in paras:
    if style == '02dzie10' and re.fullmatch(r'Dzień \d+', t):
        cur = {'day': int(t.split()[1]), 'title': '', 'verse': '', 'sections': []}
        days.append(cur)
        stage = 'title'
        continue
    if cur is None or not t:
        continue
    if style == '03Tytu10' and stage == 'title':
        cur['title'] = t; stage = 'verse'; continue
    if style == '04werset10':
        cur['verse'] = t; stage = 'body'; continue
    if t.startswith('F · ') or t.startswith('G · '):
        continue
    if style == '06rdtytu10' or t.startswith('Modlitwa Słowem Bożym'):
        cur['sections'].append({'heading': t, 'paragraphs': []}); continue
    if cur['sections']:
        cur['sections'][-1]['paragraphs'].append(t)

assert [d['day'] for d in days] == list(range(1, 11)), [d['day'] for d in days]
for d in days:
    assert d['title'] and d['verse'] and len(d['sections']) >= 5, d['day']

audio = {}
if OUT.exists():  # nagrania dopisuje build_dni10_audio.py - nie gubic ich przy ponownym wyciagnieciu tekstu
    audio = {d['day']: d['audio'] for d in json.loads(OUT.read_text(encoding='utf-8'))['days'] if 'audio' in d}
for d in days:
    d['date'] = (START + datetime.timedelta(days=d['day'] - 1)).isoformat()
    if d['day'] in audio:
        d['audio'] = audio[d['day']]

OUT.write_text(json.dumps({
    'lang': 'pl',
    'title': '10 Dni Modlitwy 2027',
    'subtitle': 'Wszystko nowe: tu zaczyna się nadzieja',
    'days': days,
}, ensure_ascii=False, indent=1), encoding='utf-8')
print('zapisano', OUT, [(d['day'], d['title'], len(d['sections'])) for d in days])
