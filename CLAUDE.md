# CLAUDE.md – aplikacja „Żywe Słowo" (Aplikacja-nowa)

Reguły tej aplikacji. **Zastępują** zasady z `../CLAUDE.md` wszędzie, gdzie się rozchodzą:
tamten plik opisuje starą `../Aplikacja/` i treść kursu, ten opisuje aplikację, która
powstaje teraz (decyzja autora 2026-08-25: „to jest nowa aplikacja z nowymi regułami").

Opis architektury i wszystkich narzędzi: `README.md` w tym katalogu.
Co zostało otwarte: `_HANDOFF_2026-08-25.md`.

## Komendy

```
npm install
npm run dev        # http://localhost:5173
npm run build      # tsc -b + vite + PWA + prune + gen_og  (jedyna bramka jakości)
npm run preview
bash deploy.sh     # build + publikacja na gh-pages repo pastormarek/aplikacja
bash deploy-ftp.sh # build + wysylka dist/ na jestnadzieja.adwent.pl (adres glowny, SFTP port 10022, klucz)
bash deploy-beta.sh# to samo pod /beta/ - wydanie testowe, glownej strony nie rusza
```

Nie ma lintera ani frameworka testowego. `npm run build` musi przechodzić czysto.

### Wysyłka na serwer – tylko z zapisanego stanu (decyzja Marka 2026-11-25)

Kilka sesji pracuje równolegle w tym repo: jedna w katalogu głównym, często z cudzą niezapisaną pracą
w drzewie (np. przegląd lekcji), inne w osobnej kopii (`git worktree`, `~/AIrobocze/_apka_d29`).
Do 25.11 wysyłka z katalogu z niezapisanymi zmianami wypychała cudzą pracę na serwer, a wysyłka ze
starszej kopii cofała ją i cudze commity – na zmianę. Dlatego `deploy-ftp.sh` **odmawia**, gdy:
- w `src/ public/ tools/` (i plikach konfiguracji) są niezapisane albo nieśledzone zmiany,
- bieżący commit nie zawiera całej gałęzi `main` (stara kopia cofnęłaby cudze zmiany).

Obieg:
1. Commituj **tylko swoje pliki** na `main` w katalogu głównym (`git add <pliki>`, nie `git add -A`).
   Nie commituj w odłączonej kopii – commit poza `main` nie przejdzie kontroli.
2. Jeśli katalog główny jest czysty: `bash deploy-ftp.sh`. Jeśli leży w nim cudza praca, wysyłaj z czystej kopii:
   `git -C ~/AIrobocze/_apka_d29 checkout --detach main && cd ~/AIrobocze/_apka_d29 && bash deploy-ftp.sh`.
   Nagrania i grafiki (`public/audio`, `public/media`) są poza gitem i zostają w kopii, w której powstały.
3. Po wysyłce `git push` (skrypt przypomina, gdy coś nie jest na GitHubie).

`--bez-kontroli` wyłącza obie blokady – tylko awaryjnie i za zgodą Marka.

## Pipeline treści (`tools/`, Python)

```
python tools/extract_spiewnik.py    # PDF -> songs.json (1-700) + Spiewnik/_701-750.json
python tools/extract_youth.py       # śpiewniki obozowe + rozdział 41 -> songs-youth.json
python tools/extract_pray40.py      # one27/Teksty{Short,Long} -> pray40/
python tools/extract_edu.py         # one27/Szkolenia{Short,Long} -> edu/  (--nr 1-7 = tylko te)
python tools/build_edu_audio.py 1 <wzorzec.mp3>  # nagranie -> public/audio/edu/001.mp3 (48 kb/s mono, -16 LUFS)
python tools/build_edu_graphics.py [1]   # one27/HopeGrafiki/NNNa.png -> public/media/edu/NNNa_m.webp, NNNa_d.webp, NNNa.jpg (potem extract_edu.py)
python tools/extract_groups.py      # one27/GrupyBiblijne -> groups/ (Grupy Nadziei)
python tools/build_prayer_texts.py pl  # teksty do modlitwy (United Prayer) -> prayer-texts.json
python tools/extract_sabbath_extra.py  # Szkoła Biblijna, „Materiały dodatkowe”: ~/AIprojekty/one27/szk_sob/<kwartał>/…Calosc kwartalu…vN.md i lekcje (krotka, mlodziezowa) -> sabbath-extra.json
python tools/sync_pozytywne_audio.py  # katalog Pozytywnego Audio -> audiobooks.json + okładki webp (public/media/audiobooki/)
python tools/build_bible_full.py    # pełny przekład -> bible/{KOD}/
python tools/build_bible_be.py pl   # wersety do studiów (Biblia Ekumeniczna)
python tools/build_index.py pl      # lista studiów w index.json
```

**Kolejność ma znaczenie:** `extract_spiewnik.py` przed `extract_youth.py` – ten drugi czyta
plik pośredni `Spiewnik/_701-750.json`, żeby dołożyć rozdział 41 do pieśni młodzieżowych.
Tak samo `build_prayer_texts.py` przed `build_bible_be.py` – ten drugi zbiera odnośniki
z `prayer-texts.json` i dopiero wtedy dokłada do `bibles/BE.json` teksty wersetów.

Na Windowsie dawaj `PYTHONIOENCODING=utf-8`, inaczej konsola psuje polskie znaki.

**Nagrania Człowieka Nadziei (2026-10-09).** `public/audio/` jest w `.gitignore` (repo publiczne,
setki plików po kilka MB): nagrania leżą lokalnie i na serwerze, a `deploy-ftp.sh` wysyła je z `dist/`.
Po `build_edu_audio.py` uruchom `extract_edu.py` – dopisze pole `audio` (ścieżka z sumą `?v=`, długość,
rozmiar). Odtwarzacz `components/AudioPlayer.tsx` gra strumieniowo: `preload="none"`, service worker
nie cache'uje `/audio/edu/`. Od 2026-11-19 (decyzja autora) `.htaccess` daje nagraniom `NNN.mp3`
`Cache-Control: public, max-age=604800` – tydzień w pamięci przeglądarki, potem przeglądarka sama je usuwa.
**Formaty nagrań (decyzja autora 2026-11-19):** mowa (Człowiek Nadziei) 48 kb/s mono – lżej niż 128, przy mowie
wystarcza; muzyka do modlitwy 128 kb/s stereo (`Muzyka_do_modlitwy/katalog.py`).
Wersja testowa na GitHub Pages bierze nagrania ze strony głównej. Flaga `open` w JSON-ie
(`OPEN_NOW` w `extract_edu.py`) otwiera materiał przed jego datą – tak jest z odcinkiem 1.

**Grafiki do udostępniania (2026-10-15).** Pod materiałem sekcja „Podziel się grafiką”
(`components/EduGraphics.tsx`): na telefonie „Udostępnij” wysyła sam plik JPG z adresem
materiału w opisie, na komputerze grafika się pobiera. Pliki jak nagrania: `public/media/` w
`.gitignore`, poza precache service workera, adres przez `lib/media.ts` (GitHub Pages bierze
je ze strony głównej). Tekst grafiki (opis i podpis) z `one27/HopeGrafiki/NNNa.txt`.
Od 2026-10-15 trzy rozmiary (decyzja autora: aplikacja nie może cięższeć z każdą lekcją): pod
tekstem tylko miniatury `NNNa_m.webp` (~15 KB), po dotknięciu okno z podglądem `NNNa_d.webp`
(~80 KB), pełna `NNNa.jpg` (~250 KB) pobiera się dopiero w otwartym oknie, do udostępnienia.
`.htaccess`: miniatury i podglądy tydzień w pamięci przeglądarki, pełne `no-store`.
Źródłowe nagrania materiałów: `one27/HopeMedia/NNN/Jest_Nadzieja_NNN_intro.mp3`.

**Muzyka do modlitwy (2026-11-19).** Strona `/pl/modlitwa/muzyka` (z działu Pieśni: `?z=piesni`, powrót do Pieśni).
20 pętli ok. 5 min w `public/audio/muzyka/NN_nazwa.mp3` (w `.gitignore`, na serwer przez `deploy-ftp.sh`), lista
w `content/pl/prayer-music.json`, ikony w `components/MusicIcon.tsx`. **Źródło wszystkiego jest poza repo:**
`../Muzyka_do_modlitwy/` – `katalog.py` (kolejność, budowa pętli), `do_aplikacji/zbuduj.py` (ikony, tytuły, JSON) –
zmieniaj tam i kopiuj wynik, nie edytuj JSON-a ani `MusicIcon.tsx` ręcznie. Odtwarzacz `lib/prayerMusic.ts` jest jeden
na całą aplikację: muzyka gra dalej po zmianie strony, wtedy pod belką stoi `MusicMiniBar`. „Wyłącz po”: 15/30/45 min,
1–8 godzin, na końcu 12 s wyciszania (na iOS samo zatrzymanie – Safari nie zmienia głośności).
Od 2026-11-19: utwory 1–20 to pętle (plik zaczyna się w najcichszym miejscu pętli), **21–30 to składanki pieśni zboru**
(ok. 9–11 min, własne wejście i zakończenie, `loop: false` w JSON-ie). Odtwarzacz: tryby „powtarzaj ten utwór” /
„wszystkie po kolei” / „ulubione po kolei” / „moja playlista”. Przy każdym utworze serce (ulubione: `lib/favorites.ts`,
kolekcja `music` = `zywe-slowo:fav:music:v1`, synchronizowana z kontem – `fav:music:v1` w `firestore.rules`,
opublikowane w konsoli 2026-11-19) i plus (playlista w kolejności dodawania, `zywe-slowo:music-list:v1`, tylko na
urządzeniu). Ulubiona muzyka jest też na stronie `/ulubione`.
**Muzyka zostaje na telefonie** (decyzja autora 2026-11-19): po 20 s słuchania utwór pobiera się w tle do Cache Storage
`muzyka-do-modlitwy`, service worker (`vite.config.ts`, CacheFirst + rangeRequests) gra go potem stamtąd, także offline.
Adres ma `?v=` z sumą pliku (`zbuduj.py`) – nowa wersja wypiera starą. Na stronie: „Zapisane: n · MB” i „Usuń pobraną
muzykę”. Wersja testowa (GitHub Pages, nagrania z innej domeny) niczego nie zapisuje. Suwak głośności i łagodne wejście/wyciszenie; na iOS strona
nie może zmieniać głośności – suwaka tam nie ma, wyciszeń też nie; łagodność dają same nagrania.

**Audiobooki Pozytywnego Audio (2026-12-01).** Pozytywne Audio to produkcja Marka (repo `Rav2408/pozytywne_audio`,
lokalnie `~/AIprojekty/pozytywneaudio`). Kafelek na `/pl/jest-nadzieja` i pozycja w menu #JestNadzieja pod 40 dniami (Marek 2.12), lista `/pl/audiobooki`, książka
`/pl/audiobooki/:slug`. **Nagrania: oryginały PA, 128 kb/s stereo, prosto z `audio.pozytywneaudio.pl`** (decyzja Marka
2026-12-11 po rozmowie z technikiem audio – 64 kb/s mono bywało słyszalne; to samo na stronie PA, bez przekodowania).
Lekkie kopie 64 kb/s z okresu 2.12–11.12 leżą jeszcze na naszym serwerze w `audio/pa/` – do skasowania za zgodą Marka;
`--lekkie` w skrypcie zostało tylko jako wycofana opcja. **Pobieranie na telefon** (2026-12-11): przycisk „Pobierz na
telefon (254 MB)” na stronie książki, `lib/audiobookOffline.ts` – rozdziały do Cache Storage `audiobooki`, service worker
(`vite.config.ts`, CacheFirst + rangeRequests) gra je stamtąd także offline; zapis z innej domeny działa dzięki nagłówkowi
CORS w `.htaccess` serwera audio PA (`Access-Control-Allow-Origin: *`, kopia poprzedniego pliku `.htaccess.bak_2026-12-11`).
Usuwanie: strona **„Pobrane na telefon”** `/pl/pobrane` (`pages/Downloads.tsx`) – wejścia w Ustawieniach i na dole listy
audiobooków; pokazuje też zapisaną muzykę do modlitwy. Spis ma rozmiar każdego pliku (`bytes`, z HEAD).
Obieg nowej książki: pliki na serwer PA (FTP, dane w `~/.pozytywne-ftp`) → katalog PA (PR, wdrożenie) →
`sync_pozytywne_audio.py` → commit spisu → `deploy-ftp.sh`. Spis i okładki robi
`tools/sync_pozytywne_audio.py` (działy jak na stronie PA – `homeSections`, ich kolejność; pomija `hidden` i serię „Konflikt Wieków” – niepełne nagrania, u PA tylko promocja, decyzja Marka 2.12; kolejność w `ORDER` – najpierw nie-EGW; długości mierzy sam `ffprobe`, bo ich katalog ma błędy); okładki są w `public/media/`
(poza gitem, na serwer przez `deploy-ftp.sh`). Odtwarzacz `lib/audiobook.ts`: jeden na aplikację, pasek
`AudiobookMiniBar`, z muzyką do modlitwy wyklucza się przez `lib/audioFocus.ts`. Postęp: lista `audiobooks:v1`
(synchronizowana z kontem, w `firestore.rules`), dokładne miejsce co 5 s w `audiobook-pos:v1` (tylko urządzenie),
do chmury przy pauzie, zmianie rozdziału, schowaniu aplikacji i co 2 min.

## Twarde reguły

**Treść**
- **Pismo tylko z plików przekładów.** Kod nie zawiera ani jednego wersetu, a wersetów nie
  wolno przepisywać z pamięci. Studium ma wyłącznie odnośnik (`osis` + `ref`).
- **Nie regeneruj studiów PL przez `md2json.py`** i **nie uruchamiaj `*_refs_from_pl.py`** –
  JSON-y są dalej niż źródłowe `.md`, a polskie `ref` są w numeracji Biblii Ekumenicznej.
  Poprawki nanoś na JSON, a na `.md` równolegle.
- **Pisownia „szabat"**, nigdy „sabat".
- **Bez pauzy (em dash).** W polskim składzie stoi półpauza `–`. Ekstraktory czyszczą to same;
  w regexach pauzę zapisuj jako `\u2014`, żeby czyszczenie tekstu nie rozwaliło wzorca.
- **Tytuły pieśni**: wielka litera tylko na początku i w nazwach własnych. Zaimki odnoszące
  się do Boga idą małą literą. Lista nazw własnych: `PROPER` w `tools/extract_youth.py`.
- **Akordy** stoją na końcu swojej linijki, za `//` – nigdy nad wierszem.
- Nie zmyślać cytatów, nazwisk, ID (np. YouTube `videoIds`), bibliografii ani form
  greckich/hebrajskich.

**Kod**
- **Każdy napis UI z `ui.json`.** W kodzie tylko `t('klucz', 'tekst zapasowy')`.
- Nowy język = nowy folder `content/{lang}/` + wpis w `langs.json`. Zero zmian w kodzie.
- Komentarze w kodzie po polsku, bez ogonków (tak jak reszta plików); napisy dla czytelnika
  z pełną polszczyzną.

**Prywatność (nowa reguła, zastępuje „bez kont, profili, zakładek, notatek")**
- Bez analityki śledzącej i bez profilowania – nigdy.
- Notatki, dziennik modlitw, ulubione i zakładki żyją w `localStorage` tego urządzenia.
- **Konto jest opcjonalne** i służy wyłącznie synchronizacji rzeczy czytelnika między jego
  urządzeniami. Bez konta aplikacja działa w całości.
- Adres e-mail wyłącznie technicznie: do logowania. Żadnych list wysyłkowych.
- Szczegóły i stan decyzji: `_PROPOZYCJA_konta-i-powiadomienia.md`.

**Teologia ADS** – bez zmian, szczegóły w `../Materiały/_BRIEF_dla_autorow.md`: oś to wielki
bój; grzech relacyjnie; bóstwo Jezusa i Ducha; sola scriptura; krytyka nauczania i instytucji,
nigdy ludzi; dar proroctwa i EGW bez nacisku, fundamentem Biblia.

## Beta (`/beta/`) – co siedzi za przełącznikiem

> **2026-10-04: beta zdjęta z serwera** (decyzja autora). Wersja testowa = GitHub Pages
> https://tomekd13.github.io/Apka_Marka/ – buduje się sama po każdym `git push` do `main`.
> `deploy-beta.sh` odmawia pracy; `/beta/` na serwerze przekierowuje 301 na `/pl/`.

> **2026-10-02: beta przeniesiona na stronę główną** (decyzja autora). `BETA = true`
> w `src/lib/beta.ts` – wszystko z tabeli niżej działa już na https://jestnadzieja.adwent.pl/.
> Opis zostaje, bo mówi, gdzie co leży. Następna nowość „tylko na betę” = przywróć warunek
> z komentarza w `beta.ts`. Gałęzie `!BETA` w kodzie są teraz martwe – do sprzątnięcia przy okazji.

**Stan na 2026-10-02.** Decyzja autora: nowe funkcje powstają **najpierw tylko na becie**
(https://jestnadzieja.adwent.pl/beta/). Na GitHubie beta **nie jest osobną gałęzią** –
kod leży w `main`, a wyłącza go flaga:

```ts
// src/lib/beta.ts
export const BETA = import.meta.env.DEV || import.meta.env.BASE_URL === '/beta/'
```

`bash deploy-beta.sh` buduje z `VITE_BASE=/beta/`, więc flaga jest włączona.
`bash deploy-ftp.sh` buduje z `/`, więc wydanie strony głównej z tego samego drzewa
**nie pokazuje** niczego z listy niżej. Commity z takimi zmianami mają w tytule `[BETA]`.

Za flagą (`BETA` albo `ACCOUNTS_ENABLED`, które jest jej aliasem):

| funkcja | pliki |
|---|---|
| konto: logowanie Google albo linkiem na e-mail, synchronizacja, usuwanie konta | `lib/account.ts` (Firebase, ładowany leniwie), `lib/accountGate.ts`, `lib/firebaseConfig.ts`, `pages/Account.tsx` |
| synchronizacja list z `localStorage` (scalanie per pozycja, nagrobki usuniętych) | `lib/syncMeta.ts`, wywołanie w `lib/localStore.ts` → `writeList()` |
| plany czytania (10 planów, przeliczanie tempa) i pasek planu przy rozdziale | `lib/readingPlans.ts`, `pages/ReadingPlans.tsx`, `components/PlanBar.tsx`, `content/pl/reading-plans.json` |
| przeczytane i ulubione materiały, strona `/ulubione` | `lib/progress.ts`, `lib/favMaterials.ts`, `components/MaterialActions.tsx`, `pages/Favorites.tsx` |
| pozycje w menu: Plany czytania, Ulubione, Twoje konto | `components/AppNavigation.tsx` |

**Co jedzie do chmury** (`isSyncedKey` w `lib/syncMeta.ts`): notatki, dziennik modlitw,
zakładki w Biblii, ulubione pieśni, ulubione materiały, plany czytania, przeczytane.
Nowa lista danych czytelnika = dopisz jej klucz tam i zapisuj ją przez `writeList()`;
bezpośredni `localStorage.setItem` omija synchronizację.

**Bezpieczeństwo (test 2026-10-02):**
- Na wspólnym urządzeniu dane jednego konta nie mogą wejść na drugie: `account.ts` pamięta
  uid ostatniego konta (`zywe-slowo:sync:uid`) i przy innym czyści lokalne listy
  (`clearSyncedLocal`). Wylogowanie pyta, czy zostawić dane na urządzeniu.
- Ścieżki z danych czytelnika idą do `<Link>` tylko przez `safePath()` (`lib/safePath.ts`).
- Reguły Firestore: **źródłem prawdy jest `firestore.rules` w repo** (od 2026-10-13, po audycie
  Tomka). Wpuszczają tylko właściciela, tylko znane listy (`users/{uid}/lists/{lista}`), tylko
  pola `items`, `d`, `updated`, najwyżej 10 000 pozycji. **Nowa lista w `isSyncedKey` = dopisz
  jej nazwę w `knownList()` i opublikuj plik w konsoli**, inaczej zapis będzie odrzucany.
  Uwaga: do 13.10 w konsoli działała tylko prosta reguła „właściciel” z 1.10 – zaostrzonej
  wersji z 2.10 nikt nie opublikował, a ten plik twierdził, że jest.
- Panel `/stat/` (źródło: `public/stat/` w tym repo, wysyła `deploy-ftp.sh`; na serwerze dodatkowo `config.php` z hasłem):
  limit prób liczony po samym IP, ciasteczko sesji `HttpOnly; SameSite=Strict`.
- Otwarte: CSP (sprawdzić z logowaniem Google i YouTube), ograniczenie klucza API do domeny,
  App Check.

**Adres Człowieka Nadziei (2026-11-20, decyzja autora):** `/pl/seria` i `/pl/seria/NN`; krótki adres do
rozpowszechniania `jestnadzieja.adwent.pl/seria`. Stare `/pl/edukacja/...` **zostaje na zawsze jako przekierowanie**:
301 w `public/.htaccess` (linki w telefonach, Google) i trasa `OldEduPath` w `App.tsx` (zainstalowana PWA, ulubione
materiały z zapisaną ścieżką). Nie usuwać żadnego z nich.

**Adresy działów (2027-01-01, decyzja Marka):** `/pl/szkola-biblijna` (dawniej `/pl/lekcje-biblijne`) i `/pl/poznaj-biblie`
(dawniej `/pl/poznaj-boga-i-biblie`). Stare zostają jako 301 w `public/.htaccess` i trasy `OldPath` – nie usuwać.

**Wyszukiwarki (2026-10-04):** `tools/gen_seo.mjs` (postbuild, tylko base `/`) tworzy
`dist/<ścieżka>/index.html` dla działów, 40 dni, Człowieka Nadziei, Grup Nadziei, lekcji
i pieśni – z własnym tytułem, opisem, adresem kanonicznym i początkiem tekstu – oraz
`sitemap.xml` i `robots.txt`. Wcześniej każda podstrona miała kanoniczny adres strony
głównej i Google traktował ją jak duplikat. Nowy dział = dopisz go w `gen_seo.mjs`.

**Firebase:** projekt `jest-nadzieja`, Firestore `europe-central2` (Warszawa), dane
w `users/{uid}/lists/{lista}`, reguły wpuszczają wyłącznie właściciela. Konsolą zarządza
Marek. Dozwolona domena: `jestnadzieja.adwent.pl`.

**Zanim beta pójdzie na stronę główną** (stan 2026-10-02: poszła, punkty 1–2 zostają otwarte):
1. Plan **Blaze** w Firebase – na darmowym planie Spark idzie najwyżej **5 maili z linkiem
   logowania dziennie** (https://firebase.google.com/docs/auth/limits).
2. Przegląd kolejności planu „Biblia chronologicznie” (`reading-plans.json`) – to porządek
   uproszczony, nie z konkretnego źródła.
3. Zmiana flagi: `BETA = true` (albo usunięcie warunków) i jedno wydanie `deploy-ftp.sh`.
   Dotychczasowe oznaczenia „przeczytane” przeniosą się same (`read:v1` → `read:v2`).

## Publikacja

- Repozytorium: **`pastormarek/aplikacja`, publiczne** (decyzja autora 2026-08-25: podgląd
  i możliwość przesłania linku dalej). Historia zaczyna się od jednego commitu – wcześniejsze
  commity zawierały produkcyjne PDF-y śpiewnika i zostały nadpisane przed upublicznieniem.
- **Źródła śpiewników nie wchodzą do repo.** `Spiewnik/*` i `SpiewnikiYouth/*` są w `.gitignore`
  (wyjątek: `Spiewnik/_701-750.json`). Teksty pieśni są w `public/content` i to wystarcza;
  produkcyjny plik wydawnictwa to co innego niż tekst w aplikacji.
- Aplikacja stoi na **https://pastormarek.github.io/aplikacja/**. Publikuje `bash deploy.sh`
  (build + wypchnięcie `dist/` na gałąź `gh-pages`). Pierwsze przebudowanie po stronie GitHuba
  trwa kilka minut.
- `VITE_BASE` musi pasować do adresu: `/aplikacja/` dla GitHub Pages, `/` dla własnej domeny
  (planowana subdomena w `adwent.pl`).
- **Przy jednym włączonym języku** `LangGate` przechodzi prosto do aplikacji, a nagłówki
  Open Graph w `index.html` są po polsku. Gdy wrócą pozostałe języki, wróć tam po angielski.
