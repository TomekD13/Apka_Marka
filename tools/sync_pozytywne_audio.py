"""Audiobooki Pozytywnego Audio -> public/content/pl/audiobooks.json + okladki w public/media/audiobooki/.

Pozytywne Audio (pozytywneaudio.pl) to nasza produkcja (Marek, 2026-12-01). Nagran NIE kopiujemy:
aplikacja gra pliki MP3 prosto z audio.pozytywneaudio.pl (element <audio> nie potrzebuje do tego CORS).
Tu powstaje tylko lekki spis: tytuly, rozdzialy, adresy i dlugosci oraz male okladki webp
(oryginaly maja ok. 150 KB, lista 23 ksiazek wazylaby 3,5 MB).

Zrodlo katalogu: ten sam catalog.json, ktory czyta aplikacja Pozytywnego Audio (repo Rav2408/pozytywne_audio,
app/assets/catalog.json, na serwerze pod /assets/assets/catalog.json). Ksiazki z `hidden: true` pomijamy
tak jak oni (np. ksiazki A. J. Palli).

Uzycie:
  python tools/sync_pozytywne_audio.py              # pobierz katalog i brakujace okladki
  python tools/sync_pozytywne_audio.py --okladki    # przelicz tez istniejace okladki
  python tools/sync_pozytywne_audio.py --lekkie     # (wycofane) nasze lekkie kopie 64 kb/s zamiast oryginalow PA

Jakosc (decyzja Marka 2026-12-11, po rozmowie z technikiem audio): obie platformy graja ORYGINALY
128 kb/s stereo prosto z audio.pozytywneaudio.pl. Spis podaje tez rozmiar kazdego pliku (bytes) - z niego
aplikacja pokazuje „Pobierz na telefon (244 MB)”. Pobieranie na telefon dziala dzieki naglowkowi CORS
na serwerze PA (.htaccess, od 2026-12-11).

Lekkie wersje (2026-12-02 - 2026-12-11, wycofane): przy --lekkie, jesli ~/PozytywneAudio_64k/audiobooki/<slug>/
ma WSZYSTKIE rozdzialy ksiazki, spis wskazuje https://jestnadzieja.adwent.pl/audio/pa/audiobooki/<slug>/NNN.mp3?v=...
Kopie 64 kb/s leza jeszcze na naszym serwerze (audio/pa/) - do skasowania za zgoda Marka.

Dlugosci rozdzialow mierzymy sami (ffprobe na pliku z serwera), bo durationSec w ich katalogu bywa bledne
(2026-12-02: wstep „Zycie ma sens” - katalog 1199 s, plik 116 s). Pomiary leza w tools/.cache/
kluczowane adresem + ETag, wiec kolejne uruchomienie mierzy tylko nowe albo podmienione pliki.
Gdy pomiar sie nie uda, zostaje dlugosc z katalogu.

Kolejnosc ksiazek: ORDER nizej (zasada „EGW bez nacisku” - najpierw inni autorzy). Ksiazka spoza listy
trafia na koniec, w kolejnosci z katalogu.
"""
from __future__ import annotations

import hashlib
import io
import json
import shutil
import subprocess
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

CATALOG_URL = 'https://pozytywneaudio.pl/assets/assets/catalog.json'
ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'content' / 'pl' / 'audiobooks.json'
COVERS = ROOT / 'public' / 'media' / 'audiobooki'
DUR_CACHE = ROOT / 'tools' / '.cache' / 'pozytywne_audio_dlugosci.json'
# Lekkie wersje (64 kb/s mono, -16 LUFS; decyzja Marka 2026-12-02): przekodowane lokalnie, leza na NASZYM
# serwerze, dopoki Pozytywne Audio nie podmieni plikow u siebie. Wysylka: tools/upload_audiobooki.sh.
PA_AUDIO = 'https://audio.pozytywneaudio.pl/'
LIGHT_DIR = Path.home() / 'PozytywneAudio_64k'
LIGHT_URL = 'https://jestnadzieja.adwent.pl/audio/pa/'

ORDER = [
    'zycie-ma-sens',
    'gdy-wszystko-traci-sens',
    'on-przychodzi-znaki-czasu',
    'nadzieja-na-trudne-czasy',
    'aby-poznac-boga',
    'jak-jezus-traktowal-ludzi',
    'nieslychana-laska',
    'nadzieja-dla-wspolczesnej-rodziny',
    'obiecujaca-przyszlosc',
    'cudowne-rece',
    'podroz-w-swiat-nadprzyrodzony',
    'najbogatszy-jaskiniowiec',
    'niesamowita-moc-modlitwy',
    'nietypowy-bohater',
    'ucieczka-do-boga',
    'poza-wyobraznia',
    'apokalipsa',
    'droga-do-chrystusa',
    'nauki-z-gory-blogoslawienia',
    'wielki-boj',
]
SKIP_SECTION = 'konflikt wiek'

# rozmiary okladek: miniatura na liscie i wieksza na stronie ksiazki / ekranie blokady
SIZES = {'m': 160, 'd': 480}


def get(url: str) -> bytes:
    req = urllib.request.Request(url, headers={'User-Agent': 'jestnadzieja-sync/1.0'})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


def cover(slug: str, url: str, force: bool) -> str | None:
    """Zapisuje NNN_m.webp i NNN_d.webp; zwraca krotka sume (do ?v=) albo None, gdy okladki brak."""
    if not url:
        return None
    COVERS.mkdir(parents=True, exist_ok=True)
    paths = {k: COVERS / f'{slug}_{k}.webp' for k in SIZES}
    if force or not all(p.exists() for p in paths.values()):
        try:
            img = Image.open(io.BytesIO(get(url))).convert('RGB')
        except Exception as e:  # noqa: BLE001 - brak okladki nie zatrzymuje calego spisu
            print(f'  ! okladka {slug}: {e}')
            return None
        for k, w in SIZES.items():
            h = round(img.height * w / img.width)
            img.resize((w, h), Image.LANCZOS).save(paths[k], 'WEBP', quality=78, method=6)
    return hashlib.sha1(paths['d'].read_bytes()).hexdigest()[:8]


def head(url: str) -> tuple[str | None, int]:
    """(ETag albo rozmiar, rozmiar w bajtach)"""
    req = urllib.request.Request(url, method='HEAD', headers={'User-Agent': 'jestnadzieja-sync/1.0'})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            size = int(r.headers.get('Content-Length') or 0)
            return r.headers.get('ETag') or (str(size) if size else None), size
    except Exception:  # noqa: BLE001
        return None, 0


def probe(url: str, size: int) -> int | None:
    """Dlugosc z ffprobe. Gdy serwer zerwie polaczenie przy szukaniu konca pliku (duration=N/A,
    np. MP3 320 kb/s „Poza wyobraznia”), liczymy z rozmiaru i bitrate'u - przy CBR to dokladne."""
    for _ in range(2):
        try:
            out = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration,bit_rate', '-of', 'csv=p=0', url],
                                 capture_output=True, text=True, timeout=180).stdout.strip()
        except Exception:  # noqa: BLE001
            continue
        parts = out.split(',') if out else []
        try:
            return round(float(parts[0]))
        except (ValueError, IndexError):
            pass
        try:
            if size and int(parts[1]) > 0:
                return round(size * 8 / int(parts[1]))
        except (ValueError, IndexError):
            pass
    return None


def measure(urls: list[str]) -> tuple[dict[str, int], dict[str, int]]:
    """Prawdziwe dlugosci plikow (sekundy) - z pamieci podrecznej albo z ffprobe - i rozmiary (bajty, z HEAD)."""
    sizes: dict[str, int] = {}
    if not shutil.which('ffprobe'):
        print('  ! brak ffprobe - zostaja dlugosci z katalogu')
        with ThreadPoolExecutor(8) as ex:
            for url, (_, size) in zip(urls, ex.map(head, urls)):
                if size:
                    sizes[url] = size
        return {}, sizes
    cache = json.loads(DUR_CACHE.read_text(encoding='utf-8')) if DUR_CACHE.exists() else {}

    def one(url: str) -> tuple[str, dict | None, int]:
        tag, size = head(url)
        hit = cache.get(url)
        if hit and tag and hit.get('etag') == tag:
            return url, hit, size
        sec = probe(url, size)
        return url, ({'etag': tag, 'sec': sec} if sec else None), size

    with ThreadPoolExecutor(8) as ex:
        for url, rec, size in ex.map(one, urls):
            if rec:
                cache[url] = rec
            if size:
                sizes[url] = size
    DUR_CACHE.parent.mkdir(parents=True, exist_ok=True)
    DUR_CACHE.write_text(json.dumps(cache, ensure_ascii=False, indent=0), encoding='utf-8')
    return {u: cache[u]['sec'] for u in urls if u in cache}, sizes


def local_seconds(f: Path) -> int | None:
    try:
        out = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(f)],
                             capture_output=True, text=True, timeout=60).stdout.strip()
        return round(float(out))
    except Exception:  # noqa: BLE001
        return None


def main() -> None:
    force = '--okladki' in sys.argv
    cat = json.loads(get(CATALOG_URL).decode('utf-8'))
    # Seria „Konflikt Wiekow” (sekcja w ich homeSections) - niepelne nagrania, u nich jako promocja;
    # w aplikacji ich nie ma (Marek 2026-12-02). Pelny „Wielki boj” jest w innej sekcji i zostaje.
    skip = {s for sec in cat.get('homeSections', []) if SKIP_SECTION in sec.get('title', '').lower()
            for s in sec.get('bookSlugs', [])}
    print('  pomijam serie Konflikt Wiekow:', ', '.join(sorted(skip)) or '(nie znaleziono sekcji!)')
    books = [b for b in cat.get('audiobooks', []) if not b.get('hidden') and b.get('chapters') and b['slug'] not in skip]
    rank = {s: i for i, s in enumerate(ORDER)}
    books.sort(key=lambda b: rank.get(b['slug'], len(ORDER)))
    real, sizes = measure([c['audioUrl'] for b in books for c in b['chapters']])
    for b in books:
        for c in b['chapters']:
            sec = real.get(c['audioUrl'])
            if not sec:
                continue
            old = int(c.get('durationSec') or 0)
            if abs(sec - old) > max(5, old * 0.05):
                print(f'  dlugosc {b["slug"]}/{c["audioUrl"].rsplit("/", 1)[-1]}: katalog {old} s, plik {sec} s')
            c['durationSec'] = sec

    # Lekkie wersje z naszego serwera (patrz LIGHT_DIR) - tylko ksiazki przekodowane w calosci
    light_books = 0
    if '--lekkie' in sys.argv:
        for b in books:
            rels = [c['audioUrl'][len(PA_AUDIO):] if c['audioUrl'].startswith(PA_AUDIO) else None for c in b['chapters']]
            if not all(r and (LIGHT_DIR / r).is_file() for r in rels):
                continue
            for c, r in zip(b['chapters'], rels):
                f = LIGHT_DIR / r
                st = f.stat()
                v = hashlib.sha1(f'{st.st_size}:{int(st.st_mtime)}'.encode()).hexdigest()[:8]
                c['audioUrl'] = f'{LIGHT_URL}{r}?v={v}'
                c['durationSec'] = local_seconds(f) or c.get('durationSec')
                c['bytes'] = st.st_size
            light_books += 1
    print(f'  lekkie wersje z naszego serwera: {light_books} z {len(books)} ksiazek')

    out = []
    for b in books:
        slug = b['slug']
        chapters = sorted(b['chapters'], key=lambda c: c.get('index', 0))
        out.append({
            'slug': slug,
            'title': b['title'].strip(),
            'author': (b.get('author') or '').strip().rstrip('.'),
            **({'narrator': b['narrator'].strip()} if b.get('narrator') else {}),
            'description': (b.get('description') or '').strip(),
            **({'link': b['canonicalUrl']} if b.get('canonicalUrl') else {}),
            **({'cover': cover(slug, b.get('coverUrl', ''), force)} if b.get('coverUrl') else {}),
            'chapters': [
                {'title': (c.get('title') or f'Rozdział {i + 1}').strip(), 'url': c['audioUrl'],
                 **({'seconds': int(c['durationSec'])} if c.get('durationSec') else {}),
                 **({'bytes': b_} if (b_ := c.get('bytes') or sizes.get(c['audioUrl'])) else {})}
                for i, c in enumerate(chapters)
            ],
        })
        n = len(out[-1]['chapters'])
        hours = sum(c.get('seconds', 0) for c in out[-1]['chapters']) / 3600
        print(f'  {slug}: {n} rozdz., {hours:.1f} h')

    missing = [s for s in ORDER if s not in {b['slug'] for b in out}]
    if missing:
        print('  uwaga - w ORDER, ale nie ma w katalogu:', ', '.join(missing))

    # Dzialy jak na stronie glownej Pozytywnego Audio (homeSections, ich kolejnosc; Marek 2026-12-02).
    # Ksiazki spoza dzialow trafiaja do ostatniego, bez tytulu („Pozostale” w aplikacji).
    have = {b['slug'] for b in out}
    sections, placed = [], set()
    for sec in cat.get('homeSections', []):
        slugs = [s for s in sec.get('bookSlugs', []) if s in have and s not in placed]
        if slugs:
            sections.append({'title': sec['title'].strip(), 'slugs': slugs})
            placed.update(slugs)
    rest = [b['slug'] for b in out if b['slug'] not in placed]
    if rest:
        sections.append({'title': '', 'slugs': rest})
    for s in sections:
        print(f'  dzial {s["title"] or "(pozostale)"}: {len(s["slugs"])}')

    data = {'source': 'https://pozytywneaudio.pl', 'generatedAt': cat.get('generatedAt'), 'sections': sections, 'books': out}
    OUT.write_text(json.dumps(data, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print(f'{OUT.relative_to(ROOT)}: {len(out)} ksiazek, {sum(len(b["chapters"]) for b in out)} rozdzialow')


if __name__ == '__main__':
    main()
