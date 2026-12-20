"""Nagranie czytanki dnia N (10 Dni Modlitwy) -> public/audio/dni10/NN.mp3 + pole `audio` w dni10.json

Uzycie:  python tools/build_dni10_audio.py <N> <nagranie.mp3>

Jak build_edu_audio.py: mowa 48 kb/s mono, -16 LUFS. public/audio/ jest w .gitignore
(nagrania leza lokalnie i na serwerze, wysyla je deploy-ftp.sh). Pole `audio` ma sume pliku
w `?v=`, zeby nowa wersja wypierala starą z pamieci przegladarki.
Tekst lektorski i nagranie ElevenLabs: BibleApp_robocze/Apka_Marka/dni10_audio/ (Konrad W, eleven_v4).
"""
import hashlib, json, subprocess, sys
from pathlib import Path

if len(sys.argv) < 3:
    sys.exit(__doc__)
n, src = int(sys.argv[1]), sys.argv[2]
root = Path(__file__).resolve().parent.parent
out = root / 'public' / 'audio' / 'dni10' / f'{n:02d}.mp3'
out.parent.mkdir(parents=True, exist_ok=True)
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', src, '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11',
                '-ac', '1', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '48k', str(out)], check=True)
sec = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(out)],
                           capture_output=True, text=True, check=True).stdout)
size = out.stat().st_size
h = hashlib.md5(out.read_bytes()).hexdigest()[:8]

js = root / 'public' / 'content' / 'pl' / 'dni10.json'
data = json.loads(js.read_text(encoding='utf-8'))
day = next(d for d in data['days'] if d['day'] == n)
day['audio'] = {'src': f'audio/dni10/{n:02d}.mp3?v={h}', 'seconds': round(sec), 'bytes': size}
js.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding='utf-8')
print(out, f'{sec:.0f} s', f'{size/1024:.0f} KB', day['audio']['src'])
