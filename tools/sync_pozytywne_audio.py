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

Kolejnosc ksiazek: ORDER nizej (zasada „EGW bez nacisku” - najpierw inni autorzy). Ksiazka spoza listy
trafia na koniec, w kolejnosci z katalogu.
"""
from __future__ import annotations

import hashlib
import io
import json
import sys
import urllib.request
from pathlib import Path

from PIL import Image

CATALOG_URL = 'https://pozytywneaudio.pl/assets/assets/catalog.json'
ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'content' / 'pl' / 'audiobooks.json'
COVERS = ROOT / 'public' / 'media' / 'audiobooki'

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
    'podroz-w-swiat-nadprzyrodzony',
    'najbogatszy-jaskiniowiec',
    'nietypowy-bohater',
    'ucieczka-do-boga',
    'poza-wyobraznia',
    'apokalipsa',
    'droga-do-chrystusa',
    'zycie-jezusa',
    'nauki-z-gory-blogoslawienia',
    'wybrancy-boga',
    'prorocy-i-krolowie',
    'krzyz-i-miecz',
    'wielki-boj',
    'wielki-boj-2',
]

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


def main() -> None:
    force = '--okladki' in sys.argv
    cat = json.loads(get(CATALOG_URL).decode('utf-8'))
    books = [b for b in cat.get('audiobooks', []) if not b.get('hidden') and b.get('chapters')]
    rank = {s: i for i, s in enumerate(ORDER)}
    books.sort(key=lambda b: rank.get(b['slug'], len(ORDER)))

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
                 **({'seconds': int(c['durationSec'])} if c.get('durationSec') else {})}
                for i, c in enumerate(chapters)
            ],
        })
        n = len(out[-1]['chapters'])
        hours = sum(c.get('seconds', 0) for c in out[-1]['chapters']) / 3600
        print(f'  {slug}: {n} rozdz., {hours:.1f} h')

    missing = [s for s in ORDER if s not in {b['slug'] for b in out}]
    if missing:
        print('  uwaga - w ORDER, ale nie ma w katalogu:', ', '.join(missing))

    data = {'source': 'https://pozytywneaudio.pl', 'generatedAt': cat.get('generatedAt'), 'books': out}
    OUT.write_text(json.dumps(data, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print(f'{OUT.relative_to(ROOT)}: {len(out)} ksiazek, {sum(len(b["chapters"]) for b in out)} rozdzialow')


if __name__ == '__main__':
    main()
