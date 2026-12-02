# -*- coding: utf-8 -*-
"""Buduje public/content/{lang}/bibles/BE.json (Biblia Ekumeniczna) z lokalnego
zrzutu tekstu (qbible/Robocze/all_data.json) – bez sieci, offline.

Uwzglednia roznice wersyfikacji: Ekumeniczna idzie za tekstem hebrajskim (MT),
a odnosniki `osis` w studiach sa w numeracji protestanckiej (KJV/OSIS):
  * Psalmy z tytulem jako osobnym wersetem 1  -> przesuniecie +1 (czasem +2),
    wykrywane automatycznie (patrz psalm_offset),
  * Joel: OSIS 2,28-32 = BE 3,1-5;  OSIS 3 = BE 4,
  * Malachiasz: OSIS 4,1-6 = BE 3,19-24.
Numery wersetow w wyniku ("(N) tekst") sa podawane w numeracji OSIS – zgodnie
z polem `ref` w scenariuszach.

Uzycie:
  python tools/build_bible_be.py pl [--src SCIEZKA_all_data.json] [--compare UBG]
"""
import json, os, glob, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONTENT = os.path.join(ROOT, 'public', 'content')
DEFAULT_SRC = r'C:\Users\MarekMicyk\AIprojekty\qbible\Robocze\all_data.json'
# Zrzut BE lezy obok repo, w sasiednim projekcie - sciezka bezwzgledna jest z innej
# maszyny, wiec szukamy tez wzgledem katalogu AIprojekty.
SRC_CANDIDATES = (
    DEFAULT_SRC,
    os.path.join(os.path.dirname(os.path.dirname(ROOT)), 'qbible', 'Robocze', 'all_data.json'),
)


def find_src(src=None):
    """Zrodlo tekstu BE: `src`, gdy podany jawnie; inaczej mobi (wymaga pakietu `mobi`),
    epub, a na koncu dawny zrzut z PDF (all_data.json – tylko awaryjnie)."""
    if src:
        cands = (src,)
    else:
        try:
            import mobi  # noqa: F401
            cands = EBOOK_CANDIDATES + SRC_CANDIDATES
        except ImportError:
            cands = EBOOK_CANDIDATES[1:] + SRC_CANDIDATES
    for p in cands:
        if p and os.path.exists(p):
            return p
    raise SystemExit('Nie znajduje zrodla BE (mobi/epub/all_data.json). Podaj --src SCIEZKA.')

TRANSLATION = 'BE'
NAME = 'Biblia Ekumeniczna (2018)'
LICENSE = ('Biblia Ekumeniczna. Pismo Święte Starego i Nowego Testamentu, '
           '© Towarzystwo Biblijne w Polsce. Fragmenty cytowane w celach studyjnych.')

# OSIS -> skrot ksiegi w all_data.json (kanon 66)
OSIS2BE = {
    'Gen': 'Rdz', 'Exod': 'Wj', 'Lev': 'Kpł', 'Num': 'Lb', 'Deut': 'Pwt',
    'Josh': 'Joz', 'Judg': 'Sdz', 'Ruth': 'Rt', '1Sam': '1 Sm', '2Sam': '2 Sm',
    '1Kgs': '1 Krl', '2Kgs': '2 Krl', '1Chr': '1 Krn', '2Chr': '2 Krn',
    'Ezra': 'Ezd', 'Neh': 'Ne', 'Esth': 'Est', 'Job': 'Hi', 'Ps': 'Ps',
    'Prov': 'Prz', 'Eccl': 'Koh', 'Song': 'Pnp', 'Isa': 'Iz', 'Jer': 'Jr',
    'Lam': 'Lm', 'Ezek': 'Ez', 'Dan': 'Dn', 'Hos': 'Oz', 'Joel': 'Jl',
    'Amos': 'Am', 'Obad': 'Ab', 'Jonah': 'Jon', 'Mic': 'Mi', 'Nah': 'Na',
    'Hab': 'Ha', 'Zeph': 'So', 'Hag': 'Ag', 'Zech': 'Za', 'Mal': 'Ml',
    'Matt': 'Mt', 'Mark': 'Mk', 'Luke': 'Łk', 'John': 'J', 'Acts': 'Dz',
    'Rom': 'Rz', '1Cor': '1 Kor', '2Cor': '2 Kor', 'Gal': 'Ga', 'Eph': 'Ef',
    'Phil': 'Flp', 'Col': 'Kol', '1Thess': '1 Tes', '2Thess': '2 Tes',
    '1Tim': '1 Tm', '2Tim': '2 Tm', 'Titus': 'Tt', 'Phlm': 'Flm', 'Heb': 'Hbr',
    'Jas': 'Jk', '1Pet': '1 P', '2Pet': '2 P', '1John': '1 J', '2John': '2 J',
    '3John': '3 J', 'Jude': 'Jud', 'Rev': 'Ap',
}

FOOTNOTE = re.compile('\ue000\\d+\ue001')          # placeholder odsylacza do przypisu
PLACEHOLDER_ANY = re.compile('[\ue000-\ue00f]')
# Artefakty ekstrakcji z PDF: naglowek nastepnego psalmu doklejony do ostatniego
# wersetu ("\u2026 Psalm 56 [55]") oraz litery akrostychu jako aparat ("[Alef]").
# --- Miejsca, w ktorych BE ustepuje innemu przekladowi -----------------------
# Cytat spoza BE jest oznaczany skrotem przekladu doklejonym na koncu tekstu.
# Tekst pobiera sie z modulu .yes – nigdy nie wpisujemy Pisma z pamieci.
BOOKS_DIR = r'C:\Users\MarekMicyk\AIprojekty\BibleApp\Books'
# jak przy zrzucie BE: sciezka bezwzgledna jest z innej maszyny, wiec szukamy
# modulow takze we wspolnym katalogu przekladow (BibleBooks/BibliePL, od 2026-12-01 jedyny)
BIBLIEPL = os.path.join(os.path.dirname(os.path.dirname(ROOT)), 'BibleBooks', 'BibliePL')
BOOKS_CANDIDATES = (
    BIBLIEPL,
    BOOKS_DIR,
    os.path.join(os.path.dirname(ROOT), 'Books'),
)
YES_FILES = {'BW': 'Warszawska.yes', 'BT': 'Tysiaclecia.yes'}


def find_yes(name):
    """Pierwszy istniejacy modul .yes o tej nazwie albo None."""
    for d in BOOKS_CANDIDATES:
        p = os.path.join(d, name)
        if os.path.exists(p):
            return p
    return None
_YES_CACHE = {}
FALLBACKS = {
    # osis: (skrot, powod)
    '1Cor.9.25': ('BW', 'BE „wszystko wytrzymuje" gubi gr. enkrateuetai – panowanie nad soba; '
                        'na tym stoi komentarz o wstrzemiezliwosci'),
    'Mark.1.15': ('BW', 'BE „Nadszedl czas" zaciera perfectum peplerotai („wypelnil sie czas"), '
                        'kluczowe dla argumentu o wyznaczonym czasie prorockim'),
    # od 2026-11-26 tylko w. 14-15 z BW (trzeci element = wersety z innego przekladu);
    # w. 16 z BE, jak w L8 i L10 („Wyznawajcie wiec sobie wzajemnie grzechy”)
    'Jas.5.14-16': ('BW', 'BE „zbawi chorego" zamiast „uzdrowi"; komentarz mowi o modlitwie '
                          'o uzdrowienie, a BE ma tez „prezbiterow" zamiast „starszych"', (14, 15)),
    'Acts.8.36-39': ('BW', 'BE (za tekstem krytycznym) opuszcza w. 37 – wyznanie wiary eunucha; '
                           'na nim stoi komentarz o kolejnosci „najpierw wiara, potem chrzest". '
                           'BW ten werset zachowuje'),
}

# Naglowek nastepnego psalmu doklejony do ostatniego wersetu: „… Psalm 5",
# „… Psalm 114 [113A]" (w nawiasie numeracja Septuaginty/Wulgaty).
PSALM_RUNON = re.compile(
    r'\s*Psalm\s+\d+(?:\s*\[\d+[A-Z]?(?:-\d+[A-Z]?)?\])?'
    r'(?:\s+[A-ZĄĆĘŁŃÓŚŹŻ][^.!?]*)?\s*$')      # z tytulem perykopy nastepnego psalmu
# Naglowek czesci ksiegi doklejony do wersetu wraz z tytulem czesci:
# „… Amen. CZĘŚĆ DRUGAZachęta do jedności i nowego życia".
PART_MARKER = re.compile(r'\s*CZĘŚĆ\s+[A-ZĄĆĘŁŃÓŚŹŻ]{3,}.*$')
STRAY_NUMBER = re.compile(r'(?<=[.!?])\s+\d{1,3}$')   # numer strony doklejony na koncu

# Srodtytuly dzialowe (nad perykopami) – nie ma ich w `pericopes`, a ekstraktor
# doklejal je do konca poprzedzajacego wersetu. Lista rosnie w miare dokladania
# studiow; kandydatow pokazuje `--check`.
SECTION_TITLES = (
    'Pierwsze prześladowanie',
    'Trzecia wizja: wielkie zmagania narodów',
    'Pouczenie o nowych relacjach w rodzinie',
    'Pierwotna wspólnota',
    'Mowa misyjna',
    'Bóg ukarze obce narody pogańskie',
)
# Krotsze „tytuly" z `pericopes` to artefakty ekstrakcji (np. samo „PANA.") –
# zdejmowanie ich obcinalo prawdziwe konce wersetow.
MIN_TITLE = 12

# Ekstraktor gubil spacje przy lamaniu wiersza: „w Panu,abyście", „gniewie:Nie".
SPACE_AFTER_PUNCT = re.compile(r'(?<=[a-ząćęłńóśźż])([.,;:!?])(?=[A-ZĄĆĘŁŃÓŚŹŻa-ząćęłńóśźż])')
# Sklejki, ktorych nie da sie wykryc regula – lista jawna.
TYPOS = {'niegrzeszyli': 'nie grzeszyli'}
ACROSTIC = re.compile(
    r'\s*\[(?:Alef|Bet|Gimel|Dalet|He|Waw|Zajin|Chet|Tet|Jod|Kaf|Lamed|Mem|Nun|'
    r'Samek|Ajin|Pe|Sade|Kof|Resz|Szin|Taw)\]\s*')

# Elementy naglowka psalmu (incipity muzyczne/autorskie). Jesli werset 1 sklada sie
# WYLACZNIE z nich, to w numeracji OSIS jest tytulem, a nie wersetem -> offset +1.
PSALM_HEAD = re.compile(
    r'^\s*(?:'
    r'Przewodnikowi chóru|Psalm|Pieśń|Modlitwa|Maskil|Miktam|Hymn|Lamentacja|'
    r'Dawida|Asafa|Salomona|Mojżesza|Synów Koracha|Jedutuna|Ezrachity|Hemana|Etana|'
    r'Na melodię[^.]*|Według[^.]*|Na instrument[^.]*|Na instrumenty[^.]*|'
    r'Gdy [^.]*|Kiedy [^.]*|Do dyrygenta[^.]*|Pieśń stopni|Pielgrzymek'
    r')\b[^.]*\.\s*', re.U)


def clean(text, titles=()):
    """Usuwa odsylacze do przypisow, aparat i artefakty PDF; normalizuje bialy znak.

    `titles` – tytuly perykop tej ksiegi; ekstraktor doklejal je czasem do konca
    ostatniego wersetu poprzedzajacego perykope (np. Dn 9,27 + „Trzecia wizja…")."""
    t = FOOTNOTE.sub('', text or '')
    t = PLACEHOLDER_ANY.sub('', t)
    t = PSALM_RUNON.sub(' ', t)
    t = ACROSTIC.sub(' ', t)
    t = re.sub(r'\s+', ' ', t).strip()
    t = SPACE_AFTER_PUNCT.sub(r'\1 ', t)
    for bad, good in TYPOS.items():
        t = t.replace(bad, good)
    t = STRAY_NUMBER.sub('', t)
    # srodtytul bywa doklejony bez spacji („CZĘŚĆ DRUGAZachęta do jedności…")
    for title in tuple(titles) + SECTION_TITLES:
        if len(title) < MIN_TITLE:
            continue
        if len(t) > len(title) + 20 and (t.endswith(' ' + title) or t.endswith(title)):
            t = t[:-len(title)].strip()
            break
    # naglowek nastepnego psalmu bywa schowany pod tytulem perykopy („… Psalm 119
    # [118] Doskonałość Prawa Bożego") – po zdjeciu tytulu trzeba sprzatnac ponownie
    t = PSALM_RUNON.sub('', t).strip()
    return PART_MARKER.sub('', t).strip()


# --- Zrodlo z ebooka (mobi/epub) – od 2026-11-26 domyslne (decyzja Marka) ---------
# Mobi (wyd. ebook 2019-04-14) = epub (2019-01-26) + poprawka Mt 21,1; oba bez artefaktow
# zrzutu z PDF (39 urwanych wersetow, doklejone naglowki, numery stron). Kazdy werset ma
# jawny znacznik <sup id="SKROT-r.w">. Opis pulapek: ../../BibleBooks/BibliePL/README.md.
EBOOK_CANDIDATES = (
    os.path.join(BIBLIEPL, 'Biblia-Ekumeniczna.mobi'),
    os.path.join(BIBLIEPL,
                 'Biblia-Ekumeniczna-Pismo-Swiete-Starego-i-Nowego-Testamentu-z-ksiegami-deuterokanonicznymi.epub'),
)
# prefiks id wersetu w ebooku -> skrot ksiegi (wartosci OSIS2BE); ksiegi deuterokanoniczne pomijamy.
# „LJ” to i List Judy, i List Jeremiasza – rozstrzyga tytul ksiegi (<h2 id="start">).
EBOOK2BE = {
    'RDZ': 'Rdz', 'WJ': 'Wj', 'KPL': 'Kpł', 'LB': 'Lb', 'PWT': 'Pwt', 'JOZ': 'Joz', 'SDZ': 'Sdz',
    'RT': 'Rt', 'PSM': '1 Sm', 'DSM': '2 Sm', 'PKRL': '1 Krl', 'DKRL': '2 Krl', 'PKRN': '1 Krn',
    'DKRN': '2 Krn', 'EZD': 'Ezd', 'NE': 'Ne', 'EST': 'Est', 'HI': 'Hi', 'KPS': 'Ps', 'PRZ': 'Prz',
    'KOH': 'Koh', 'PNP': 'Pnp', 'IZ': 'Iz', 'JR': 'Jr', 'LM': 'Lm', 'EZ': 'Ez', 'DN': 'Dn', 'OZ': 'Oz',
    'JL': 'Jl', 'AM': 'Am', 'AB': 'Ab', 'JON': 'Jon', 'MI': 'Mi', 'NA': 'Na', 'HA': 'Ha', 'SO': 'So',
    'AG': 'Ag', 'ZA': 'Za', 'ML': 'Ml', 'MT': 'Mt', 'MK': 'Mk', 'LK': 'Łk', 'J': 'J', 'DZ': 'Dz',
    'RZ': 'Rz', 'PKOR': '1 Kor', 'DKOR': '2 Kor', 'GA': 'Ga', 'EF': 'Ef', 'FLP': 'Flp', 'KOL': 'Kol',
    'PTES': '1 Tes', 'DTES': '2 Tes', 'PTM': '1 Tm', 'DTM': '2 Tm', 'TT': 'Tt', 'FLM': 'Flm',
    'HBR': 'Hbr', 'JK': 'Jk', 'PP': '1 P', 'DP': '2 P', 'PJ': '1 J', 'DJ': '2 J', 'TJ': '3 J',
    'LJ': 'Jud', 'APO': 'Ap',
}
VERSE_SUP = re.compile(r'<sup id="([A-Z0-9]+)-(\d+)\.(\d+)">[^<]*</sup>')
ACROSTIC_HTML = re.compile(r'\[\s*(?:<[^>]+>\s*)*(?:Alef|Bet|Gimel|Dalet|He|Waw|Zajin|Chet|Tet|Jod|Kaf|Lamed|'
                           r'Mem|Nun|Samek|Ajin|Pe|Sade|Kof|Resz|Szin|Taw)\s*(?:</[^>]+>\s*)*\]')


def _ebook_pages(path):
    """Strony XHTML ebooka w kolejnosci czytania. Mobi rozpakowuje pakiet `mobi`
    (KF8 -> epub w katalogu tymczasowym)."""
    import zipfile, shutil
    tmp = None
    if path.lower().endswith('.mobi'):
        import mobi                                     # pip install mobi
        tmp, path = mobi.extract(path)
    try:
        z = zipfile.ZipFile(path)
        opf = [n for n in z.namelist() if n.endswith('.opf')][0]
        o = z.read(opf).decode('utf-8')
        man = {}
        for it in re.findall(r'<item\b[^>]*>', o):
            i, h = re.search(r'\bid="([^"]+)"', it), re.search(r'href="([^"]+)"', it)
            if i and h:
                man[i.group(1)] = h.group(1)
        base = opf.rsplit('/', 1)[0] + '/' if '/' in opf else ''
        return [z.read(base + man[i]).decode('utf-8')
                for i in re.findall(r'<itemref[^>]*idref="([^"]+)"', o) if i in man]
    finally:
        if tmp:
            shutil.rmtree(tmp, ignore_errors=True)


def _ebook_text(fragment):
    """HTML fragmentu wersetu -> czysty tekst."""
    import html
    t = re.sub(r'<a\b[^>]*>\s*<sup>\[\d+\]</sup>\s*</a>', '', fragment)      # odsylacz do przypisu
    t = re.sub(r'<sup>[a-z]{1,2}</sup>', '', t)                               # literowy odsylacz
    t = re.sub(r'<br\s*/?>', ' ', t)
    # kapitaliki: imie Boze zapisane stylem (PAN, PANIE) – rozwijac po html.unescape
    t = re.sub(r'<span style="text-transform:\s*uppercase;?">(.*?)</span>',
               lambda m: html.unescape(re.sub(r'<[^>]+>', '', m.group(1))).upper(), t, flags=re.S)
    t = html.unescape(re.sub(r'<[^>]+>', '', t))
    t = t.replace('­', '').replace(' ', ' ')
    t = re.sub(r'\s+', ' ', t).strip()
    t = re.sub(r'\s+([,.;:!?])', r'\1', t)
    # usterki samego wydania ebooka (te same co w zrzucie z PDF): „w Panu,abyście”,
    # „wolnością.Trwajcie”, „niegrzeszyli” (1 J 2,1)
    t = SPACE_AFTER_PUNCT.sub(r'\1 ', t)
    for bad, good in TYPOS.items():
        t = t.replace(bad, good)
    return t


def load_be_ebook(path):
    """mobi/epub -> {skrot: {rozdzial(int): {werset(int): tekst}}}.
    Tekst wersetu = od znacznika <sup id> do nastepnego, przez kolejne akapity prose/poetry.
    Srodtytuly (headital, headcaps…), odsylacze paralelne (wersital) i naglowki rozdzialow
    NIE koncza wersetu – sa po prostu pomijane."""
    out, cur, buf = {}, None, []

    def flush():
        if cur and buf:
            ab, c, v = cur
            t = _ebook_text(' '.join(buf))
            if t:
                out.setdefault(ab, {}).setdefault(c, {})[v] = t

    for page in _ebook_pages(path):
        if not VERSE_SUP.search(page):
            continue
        h2 = re.search(r'<h2 id="start"[^>]*>(.*?)</h2>', page, re.S)
        tytul = re.sub(r'<[^>]+>', '', h2.group(1)).upper() if h2 else ''
        page = ACROSTIC_HTML.sub(' ', page)
        for m in re.finditer(r'<(p|h1|h2)\b([^>]*)>(.*?)</\1>', page, re.S):
            tag, attr, inner = m.groups()
            cls = (re.search(r'class="([^"]*)"', attr) or [None, ''])[1]
            if tag != 'p':                      # tytul ksiegi albo wstepu – koniec biezacego wersetu
                flush(); cur, buf = None, []
                continue
            if cls not in ('prose', 'poetry'):
                continue
            pos = 0
            for s in VERSE_SUP.finditer(inner):
                buf.append(inner[pos:s.start()])
                flush()
                pre, c, v = s.group(1), int(s.group(2)), int(s.group(3))
                ab = EBOOK2BE.get(pre)
                if pre == 'LJ' and 'JUDY' not in tytul:
                    ab = None                   # List Jeremiasza (deuterokanoniczny)
                cur, buf = ((ab, c, v) if ab else None), []
                pos = s.end()
            buf.append(inner[pos:])
        flush(); cur, buf = None, []
    return out


def load_any(src):
    return load_be_ebook(src) if src.lower().endswith(('.mobi', '.epub')) else load_be(src)


def load_be(src):
    """all_data.json (albo mobi/epub) -> {skrot: {rozdzial(int): {werset(int): tekst}}}.
    Inne narzedzia (build_prayer_texts, fix_refs_be, zainstaluj_lekcje) wolaja
    load_be(find_src()) – find_src zwraca dzis mobi, wiec rozpoznajemy format tutaj."""
    if src.lower().endswith(('.mobi', '.epub')):
        return load_be_ebook(src)
    data = json.load(open(src, encoding='utf-8'))
    out = {}
    for b in data:
        ab = b['meta']['abbreviation']
        titles = sorted({p[2] for p in b.get('pericopes', []) if p[2]},
                        key=len, reverse=True)
        out[ab] = {int(c): {r['verse']: clean(r['text'], titles) for r in rows}
                   for c, rows in b['chapters'].items()}
    return out


# Pelny Psalterz w numeracji OSIS (UBG lezy w repo) – wzorzec, do ktorego
# dopasowuje sie numeracje BE. Sama heurystyka slowna nie wystarcza: raz tytul ma
# forme calego zdania (Ps 18, 38), raz prawdziwy werset zaczyna sie jak naglowek
# (Ps 126 „Gdy PAN sprawil…"), a liczba wersetow bywa rowna mimo przesuniecia (Ps 13).
REF_PSALMS_FILE = os.path.join(CONTENT, 'pl', 'bible', 'UBG', 'Ps.json')
_REF_PSALMS = None
_OFFSETS = {}


def ref_psalms():
    """[[werset, …], …] wedlug rozdzialow; pusta lista, gdy brak pliku."""
    global _REF_PSALMS
    if _REF_PSALMS is None:
        try:
            raw = json.load(open(REF_PSALMS_FILE, encoding='utf-8')).get('chapters', [])
        except Exception:
            raw = []
        _REF_PSALMS = [[re.sub(r'<[^>]+>', ' ', v) for v in ch] for ch in raw]
    return _REF_PSALMS


def psalm_offset(chapters, ps_num):
    """Ile wersetow tytulu ma psalm w BE (0/1/2) – czyli o ile przesunieta jest
    numeracja BE wzgledem OSIS."""
    rows = chapters.get(ps_num) or {}
    key = (id(chapters), ps_num)
    if key in _OFFSETS:
        return _OFFSETS[key]

    # najpierw dopasowanie tresci do wzorca – rozstrzyga najpewniej
    ref = ref_psalms()
    ref_rows = ref[ps_num - 1] if 0 < ps_num <= len(ref) else []
    if ref_rows and rows:
        best, score = None, 0.0
        for cand in (0, 1, 2):
            pairs = [(rows[v + cand], ref_rows[v - 1])
                     for v in range(1, min(8, len(ref_rows)) + 1) if rows.get(v + cand)]
            if not pairs:
                continue
            s = sum(similarity(a, b) for a, b in pairs) / len(pairs)
            if s > score:
                best, score = cand, s
        if best is not None and score >= 0.3:
            _OFFSETS[key] = best
            return best

    off = 0
    for v in (1, 2):
        t = rows.get(v, '')
        if not t:
            break
        rest, prev = t, None
        while rest != prev:                      # zdejmuj kolejne czlony naglowka
            prev = rest
            rest = PSALM_HEAD.sub('', rest, count=1)
        if rest.strip():                         # zostal tekst wlasciwy -> to juz werset
            break
        off = v
    _OFFSETS[key] = off
    return off


# Pozostale roznice numeracji KJV (osis) -> tekst hebrajski (BE), standardowe tabele wersyfikacji.
# (ksiega, rozdz. KJV, od, do, rozdz. BE, przesuniecie wersetu). Kazdy wpis sprawdza `--verify`
# (podobienstwo do UBG w numeracji KJV); wpis, ktorego BE nie potwierdza, nie zostaje uzyty.
MT_SHIFTS = [
    ('Gen', 31, 55, 55, 32, -54), ('Gen', 32, 1, 32, 32, 1),
    ('Exod', 8, 1, 4, 7, 25), ('Exod', 8, 5, 32, 8, -4), ('Exod', 22, 1, 1, 21, 36), ('Exod', 22, 2, 31, 22, -1),
    ('Lev', 6, 1, 7, 5, 19), ('Lev', 6, 8, 30, 6, -7),
    ('Num', 16, 36, 50, 17, -35), ('Num', 17, 1, 13, 17, 15), ('Num', 29, 40, 40, 30, -39), ('Num', 30, 1, 16, 30, 1),
    ('Deut', 12, 32, 32, 13, -31), ('Deut', 13, 1, 18, 13, 1), ('Deut', 22, 30, 30, 23, -29), ('Deut', 23, 1, 25, 23, 1),
    ('Deut', 29, 1, 1, 28, 68), ('Deut', 29, 2, 29, 29, -1),
    ('1Sam', 21, 1, 15, 21, 1), ('1Sam', 23, 29, 29, 24, -28), ('1Sam', 24, 1, 22, 24, 1),
    ('2Sam', 18, 33, 33, 19, -32), ('2Sam', 19, 1, 43, 19, 1),
    ('1Kgs', 4, 21, 34, 5, -20), ('1Kgs', 5, 1, 18, 5, 14), ('1Kgs', 22, 44, 53, 22, 1),
    ('2Kgs', 11, 21, 21, 12, -20), ('2Kgs', 12, 1, 21, 12, 1),
    ('1Chr', 6, 1, 15, 5, 26), ('1Chr', 6, 16, 81, 6, -15),
    ('2Chr', 2, 1, 1, 1, 17), ('2Chr', 2, 2, 18, 2, -1), ('2Chr', 14, 1, 1, 13, 22), ('2Chr', 14, 2, 15, 14, -1),
    ('Neh', 4, 1, 6, 3, 32), ('Neh', 4, 7, 23, 4, -6), ('Neh', 9, 38, 38, 10, -37), ('Neh', 10, 1, 39, 10, 1),
    ('Job', 41, 1, 8, 40, 24), ('Job', 41, 9, 34, 41, -8),
    ('Eccl', 5, 1, 1, 4, 16), ('Eccl', 5, 2, 20, 5, -1),
    ('Song', 6, 13, 13, 7, -12), ('Song', 7, 1, 13, 7, 1),
    ('Jer', 9, 1, 1, 8, 22), ('Jer', 9, 2, 26, 9, -1),
    ('Ezek', 20, 45, 49, 21, -44), ('Ezek', 21, 1, 32, 21, 5),
    ('Dan', 4, 1, 3, 3, 30), ('Dan', 4, 4, 37, 4, -3), ('Dan', 5, 31, 31, 6, -30), ('Dan', 6, 1, 28, 6, 1),
    ('Hos', 1, 10, 11, 2, -9), ('Hos', 2, 1, 23, 2, 2), ('Hos', 11, 12, 12, 12, -11), ('Hos', 12, 1, 14, 12, 1),
    ('Hos', 13, 16, 16, 14, -15), ('Hos', 14, 1, 9, 14, 1),
    ('Jonah', 1, 17, 17, 2, -16), ('Jonah', 2, 1, 10, 2, 1),
    ('Mic', 5, 1, 1, 4, 13), ('Mic', 5, 2, 15, 5, -1),
    ('Nah', 1, 15, 15, 2, -14), ('Nah', 2, 1, 13, 2, 1),
    ('Zech', 1, 18, 21, 2, -17), ('Zech', 2, 1, 13, 2, 4),
]
MT_DISABLED = set()   # (ksiega, rozdz. KJV) – wpisy, ktorych BE nie potwierdzilo (wypelnia verify_mt)


def mt_shift(book, ch, v):
    for b, c, a, z, mc, d in MT_SHIFTS:
        if b == book and c == ch and a <= v <= z and (b, c) not in MT_DISABLED:
            return mc, v + d
    return None


def map_ref(book, ch, v, chapters):
    """(ksiega OSIS, rozdzial, werset) -> (rozdzial BE, werset BE)."""
    s = mt_shift(book, ch, v)
    if s:
        return s
    if book == 'Ps':
        return ch, v + psalm_offset(chapters, ch)
    if book == 'Joel':
        if ch == 2 and v >= 28:                  # OSIS Jl 2,28-32 = BE 3,1-5
            return 3, v - 27
        if ch == 3:                              # OSIS Jl 3 = BE 4
            return 4, v
        return ch, v
    if book == 'Mal':
        if ch == 4:                              # OSIS Ml 4,1-6 = BE 3,19-24
            return 3, v + 18
        return ch, v
    if book == 'Isa' and ch == 64:               # OSIS Iz 64,1 = BE 63,19b; dalej -1
        return (63, 19) if v == 1 else (64, v - 1)
    if book == 'Isa' and ch == 9:                # OSIS Iz 9,1 = BE 8,23; dalej -1
        return (8, 23) if v == 1 else (9, v - 1)
    return ch, v


def resolve(osis, be):
    """osis -> (tekst, lista brakow). Zakresy sklejane jako '(N) tekst ...'."""
    book, ch, vs = osis.split('.')
    ab = OSIS2BE.get(book)
    if not ab or ab not in be:
        return None, [osis]
    chapters = be[ab]
    ch = int(ch)
    v0, v1 = (int(x) for x in (vs.split('-') if '-' in vs else (vs, vs)))
    parts, missing = [], []
    for v in range(v0, v1 + 1):
        bch, bv = map_ref(book, ch, v, chapters)
        t = (chapters.get(bch) or {}).get(bv, '')
        if t:
            parts.append((bv, t))
        else:
            missing.append('%s.%d.%d' % (book, ch, v))
    if not parts:
        return None, missing
    if len(parts) == 1 and v0 == v1:
        return parts[0][1], missing
    # numery w okienku w numeracji BE – tak jak polskie `ref` w studiach (fix_refs_be.py);
    # do 2026-11-26 byly w numeracji OSIS i np. przy „Ps 8,4-7” okienko zaczynalo sie od „(3)”
    return ' '.join('(%d) %s' % (bv, t) for bv, t in parts), missing


def ubg_chapter(book, ch):
    """Rozdzial UBG (numeracja KJV) z pelnego przekladu w repo: [werset, …] albo []."""
    p = os.path.join(CONTENT, 'pl', 'bible', 'UBG', book + '.json')
    try:
        rows = json.load(open(p, encoding='utf-8')).get('chapters', [])[ch - 1]
    except Exception:
        return []
    return [re.sub(r'<[^>]+>', ' ', v) for v in rows]


def verify_mt(be):
    """Kazdy rozdzial z MT_SHIFTS: czy tekst BE pod przesunietym numerem jest blizszy UBG
    niz pod numerem bez przesuniecia. Jesli nie – wpis wylaczony (MT_DISABLED) i zgloszony."""
    for book, ch in sorted({(b, c) for b, c, *_ in MT_SHIFTS}):
        chapters = be.get(OSIS2BE.get(book, ''), {})
        ref = ubg_chapter(book, ch)
        if not chapters or not ref:
            continue
        z = bez = n = 0
        for v in range(1, len(ref) + 1):
            s = mt_shift(book, ch, v)
            if not s:
                continue
            a = (chapters.get(s[0]) or {}).get(s[1], '')
            b = (chapters.get(ch) or {}).get(v, '')
            if a:
                z += similarity(a, ref[v - 1]); n += 1
            if b:
                bez += similarity(b, ref[v - 1])
        if n and z < bez:
            MT_DISABLED.add((book, ch))
            print('  UWAGA: BE nie potwierdza przesuniecia %s %d – bez zmiany numeracji' % (book, ch))


def collect_osis(lang):
    """Wszystkie odnosniki uzywane przez aplikacje: studia, okazje, fiszki
    i teksty do modlitwy."""
    s = set()
    for f in glob.glob(os.path.join(CONTENT, lang, 'studies', '*.json')):
        d = json.load(open(f, encoding='utf-8'))
        for sec in d.get('sections', []):
            for it in sec.get('items', []):
                for p in it.get('passage', []) or []:
                    if p.get('osis'):
                        s.add(p['osis'])
    oc = os.path.join(CONTENT, lang, 'occasions.json')
    if os.path.exists(oc):
        for c in (json.load(open(oc, encoding='utf-8')) or {}).get('categories', []):
            for v in c.get('verses', []):
                if v.get('osis'):
                    s.add(v['osis'])
    pt = os.path.join(CONTENT, lang, 'prayer-texts.json')
    if os.path.exists(pt):
        for g in (json.load(open(pt, encoding='utf-8')) or {}).get('groups', []):
            for v in g.get('verses', []):
                if v.get('osis'):
                    s.add(v['osis'])
    fc = os.path.join(CONTENT, lang, 'flashcards.json')
    if os.path.exists(fc):
        for th in (json.load(open(fc, encoding='utf-8')) or {}).get('themes', []):
            for card in th.get('cards', []):
                for o in card.get('osis', []) or []:
                    s.add(o)
    return sorted(s)


def similarity(a, b):
    """Zgrubne podobienstwo dwoch tlumaczen tego samego wersetu – udzial wspolnych
    rdzeni dluzszych slow. Sluzy tylko do wylapania bledow mapowania."""
    def stems(t):
        t = re.sub(r'\(\d+\)', ' ', t.lower())
        return {w[:5] for w in re.findall(r'[a-ząćęłńóśźż]{6,}', t)}
    x, y = stems(a), stems(b)
    if not x or not y:
        return 1.0
    return len(x & y) / min(len(x), len(y))


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    lang = args[0] if args else 'pl'
    src = None
    compare = None
    for i, a in enumerate(sys.argv):
        if a == '--src' and i + 1 < len(sys.argv):
            src = sys.argv[i + 1]
        if a == '--compare' and i + 1 < len(sys.argv):
            compare = sys.argv[i + 1]

    src = find_src(src)
    print('Zrodlo BE: %s' % src)
    be = load_any(src)
    verify_mt(be)
    osis_list = collect_osis(lang)
    verses, missing = {}, []
    for osis in osis_list:
        txt, miss = resolve(osis, be)
        if txt:
            verses[osis] = txt
        missing.extend(miss)

    # podmiana pojedynczych miejsc na inny przeklad (oznaczona skrotem)
    used_fb = []
    for osis, (short, _why, *tylko) in FALLBACKS.items():
        if osis not in verses:
            continue
        try:
            sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
            from yes_bible import YesBible
            path = find_yes(YES_FILES[short])
            if not path:
                raise FileNotFoundError(YES_FILES[short])
            bible = _YES_CACHE.get(short) or YesBible(path)
            _YES_CACHE[short] = bible
        except Exception as e:
            print('  UWAGA: nie moge otworzyc %s (%s) – zostaje BE dla %s' % (short, e, osis))
            continue
        book, ch, vs = osis.split('.')
        v0, v1 = (int(x) for x in (vs.split('-') if '-' in vs else (vs, vs)))
        # moduly .yes (BW, BT) maja numeracje zgodna z osis – bez map_ref (to mapa na BE)
        if tylko:
            # czesc wersetow z innego przekladu, reszta z BE: „(14) … (15) … (BW) (16) …”
            w0, w1 = tylko[0][0], tylko[0][-1]
            obcy = bible.passage(book, int(ch), w0, w1)
            reszta = [resolve('%s.%s.%d' % (book, ch, v), be)[0] for v in range(v0, v1 + 1) if not w0 <= v <= w1]
            if obcy and all(reszta):
                if w0 == w1:
                    obcy = '(%d) %s' % (w0, obcy)
                numery = [v for v in range(v0, v1 + 1) if not w0 <= v <= w1]
                po = ' '.join('(%d) %s' % (v, t) for v, t in zip(numery, reszta) if v > w1)
                przed = ' '.join('(%d) %s' % (v, t) for v, t in zip(numery, reszta) if v < w0)
                txt = ' '.join(x for x in (przed, '%s (%s)' % (obcy, short), po) if x)
                verses[osis] = txt
                used_fb.append('%s -> %s (w. %d-%d)' % (osis, short, w0, w1))
            else:
                print('  UWAGA: nie zlozylem %s – zostaje BE' % osis)
            continue
        txt = bible.passage(book, int(ch), v0, v1)
        if txt:
            verses[osis] = '%s (%s)' % (txt, short)
            used_fb.append('%s -> %s' % (osis, short))
        else:
            print('  UWAGA: brak %s w %s – zostaje BE' % (osis, short))

    d = os.path.join(CONTENT, lang, 'bibles')
    os.makedirs(d, exist_ok=True)
    outp = os.path.join(d, TRANSLATION + '.json')
    with open(outp, 'w', encoding='utf-8') as f:
        json.dump({'translation': TRANSLATION, 'name': NAME, 'lang': lang,
                   'license': LICENSE, 'verses': verses}, f, ensure_ascii=False, indent=2)
        f.write('\n')
    print('Zapisano %s: %d / %d odnosnikow' % (outp, len(verses), len(osis_list)))
    if used_fb:
        print('Z innego przekladu: ' + ', '.join(used_fb))
    if missing:
        print('BRAK w BE (%d): %s' % (len(missing), ', '.join(missing)))

    # przesuniecia psalmow – do kontroli
    shifts = {}
    for osis in osis_list:
        if osis.startswith('Ps.'):
            ch = int(osis.split('.')[1])
            o = psalm_offset(be['Ps'], ch)
            if o:
                shifts[ch] = o
    if shifts:
        print('Przesuniecia Psalmow (OSIS -> BE): ' +
              ', '.join('Ps %d: +%d' % (k, v) for k, v in sorted(shifts.items())))

    if '--check' in sys.argv:
        print('\n=== Konce bez interpunkcji (kandydaci na doklejony srodtytul) ===')
        for osis, t in sorted(verses.items()):
            if t and t[-1] not in '.!?,:;\u2014–”)':
                print('  %-18s …%s' % (osis, t[-70:]))

    if compare:
        cp = os.path.join(d, compare + '.json')
        if os.path.exists(cp):
            other = (json.load(open(cp, encoding='utf-8')) or {}).get('verses', {})
            rows = []
            for osis, t in verses.items():
                if osis in other:
                    rows.append((similarity(t, other[osis]), osis))
            rows.sort()
            print('\n=== Najnizsze podobienstwo do %s (kandydaci na blad mapowania) ===' % compare)
            for sim, osis in rows[:30]:
                print('  %.2f  %s' % (sim, osis))


if __name__ == '__main__':
    main()
