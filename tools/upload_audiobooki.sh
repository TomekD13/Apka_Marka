#!/usr/bin/env bash
# Wysyla lekkie wersje audiobookow Pozytywnego Audio (64 kb/s mono, -16 LUFS) na NASZ serwer:
#   ~/PozytywneAudio_64k/audiobooki/<slug>/NNN.mp3  ->  public_html/audio/pa/audiobooki/<slug>/NNN.mp3
# Tylko pliki, na ktore wskazuje public/content/pl/audiobooks.json (bez serii Konflikt Wiekow),
# i tylko nowe albo zmienione od ostatniej wysylki (rejestr w ~/.jestnadzieja-audiobooki-state).
# Poza buildem i poza gitem: to ok. 3,4 GB, nie moga jechac z kazdym deploy-ftp.sh.
#
# Kolejnosc (decyzja Marka 2026-12-02): python tools/sync_pozytywne_audio.py -> bash tools/upload_audiobooki.sh
# -> commit spisu -> deploy-ftp.sh. Najpierw pliki, potem spis, ktory na nie wskazuje.
# Dane logowania jak w deploy-ftp.sh: ~/.jestnadzieja-ftp (SFTP_HOST, SFTP_PORT, SFTP_USER, SFTP_KEY, SFTP_DIR).
set -euo pipefail
export MSYS_NO_PATHCONV=1
export MSYS2_ARG_CONV_EXCL='*'

cd "$(dirname "$0")/.."
CRED="$HOME/.jestnadzieja-ftp"
STATE="$HOME/.jestnadzieja-audiobooki-state"
SRC="$HOME/PozytywneAudio_64k"
PREFIX='https://jestnadzieja.adwent.pl/audio/pa/'
REMOTE='audio/pa'

[ -f "$CRED" ] || { echo "brak $CRED (dane SFTP, jak dla deploy-ftp.sh)" >&2; exit 1; }
# shellcheck disable=SC1090
source "$CRED"
: "${SFTP_PORT:=22}"

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

# sciezki wzgledne (audiobooki/<slug>/NNN.mp3) ze spisu, ktore wskazuja nasz serwer
python - "$PREFIX" <<'EOF' | tr -d '\r' > "$TMP/files.txt"
import json, sys
pre = sys.argv[1]
d = json.load(open('public/content/pl/audiobooks.json', encoding='utf-8'))
for b in d['books']:
    for c in b['chapters']:
        if c['url'].startswith(pre):
            print(c['url'][len(pre):].split('?')[0])
EOF
[ -s "$TMP/files.txt" ] || { echo "spis nie wskazuje jeszcze naszego serwera - najpierw sync_pozytywne_audio.py"; exit 0; }

# rejestr: rozmiar + czas modyfikacji + sciezka
while IFS= read -r f; do
  [ -f "$SRC/$f" ] || { echo "brak pliku lokalnie: $SRC/$f" >&2; exit 1; }
  printf '%s %s  %s\n' "$(stat -c %s "$SRC/$f")" "$(stat -c %Y "$SRC/$f")" "$f"
done < "$TMP/files.txt" > "$TMP/manifest.txt"
touch "$STATE"
comm -13 <(sort "$STATE") <(sort "$TMP/manifest.txt") | sed 's/^[0-9]* [0-9]*  //' | sort -u > "$TMP/todo.txt"
TOTAL=$(wc -l < "$TMP/todo.txt")
if [ "$TOTAL" = 0 ]; then echo ">> wszystko juz na serwerze ($(wc -l < "$TMP/files.txt") plikow)"; exit 0; fi
SIZE=$(cd "$SRC" && xargs -d '\n' stat -c %s < "$TMP/todo.txt" | awk '{s+=$1} END {printf "%.2f", s/1e9}')
echo ">> do wyslania: $TOTAL plikow, $SIZE GB"

{
  printf 'cd "%s"\n' "$SFTP_DIR"
  { echo audio; echo "$REMOTE"; echo "$REMOTE/audiobooki"; sed 's|/[^/]*$||' "$TMP/todo.txt" | sort -u | sed "s|^|$REMOTE/|"; } \
    | awk '!seen[$0]++' | while IFS= read -r d; do printf -- '-mkdir "%s"\n' "$d"; done
  # wgranie pod nazwa .part i zmiana nazwy - sluchacz nigdy nie dostaje polowy pliku
  while IFS= read -r f; do
    printf 'put "%s" "%s.part"\n' "$SRC/$f" "$REMOTE/$f"
    printf -- '-rm "%s"\n' "$REMOTE/$f"
    printf 'rename "%s.part" "%s"\n' "$REMOTE/$f" "$REMOTE/$f"
  done < "$TMP/todo.txt"
} > "$TMP/batch"

if command -v cygpath >/dev/null 2>&1; then BATCH_ARG="$(cygpath -m "$TMP/batch")"; else BATCH_ARG="$TMP/batch"; fi
echo ">> sftp ${SFTP_USER}@${SFTP_HOST}:${SFTP_PORT}/${SFTP_DIR}/$REMOTE"
sftp -q -b "$BATCH_ARG" -i "$SFTP_KEY" -P "$SFTP_PORT" \
  -o BatchMode=yes -o ConnectTimeout=20 -o ServerAliveInterval=30 -o StrictHostKeyChecking=accept-new \
  "${SFTP_USER}@${SFTP_HOST}" > "$TMP/sftp.log" 2>&1 || {
    echo "BLAD sftp - rejestr NIE zapisany, ponowne uruchomienie wysle te pliki jeszcze raz:" >&2
    grep -vE '^sftp> (put|-mkdir|-rm|rename|cd)' "$TMP/sftp.log" | tail -20 >&2
    exit 1
  }

# sftp przeszedl bez bledu: wszystko z manifestu jest na serwerze (reszta byla tam wczesniej)
cp "$TMP/manifest.txt" "$STATE"
echo ">> wyslano $TOTAL plikow"

# kontrola: pierwszy wyslany plik ma byc dostepny pod adresem ze spisu
first="$(head -1 "$TMP/todo.txt")"
# -o do pliku w $TMP, nie /dev/null: przy MSYS2_ARG_CONV_EXCL Windowsowy curl nie zna /dev/null (kod 23)
code=$(curl -s -o "$TMP/kontrola" -w '%{http_code} %{size_download}' -r 0-1023 "$PREFIX$first" || true)
echo ">> kontrola $PREFIX$first -> $code"
