"""Kontrola quizow pod studiami (content/{lang}/quizzes/).

  python tools/check_quizzes.py pl

Sprawdza: spis index.json (kazdy id ma plik i studium), po 7 pytan na poziom (basic, advanced),
po 4 rozne odpowiedzi, poprawny indeks, niepuste wyjasnienie, brak pauzy (U+2014),
oraz ze kazdy cytat w polskich cudzyslowach wystepuje doslownie w tekscie studium
albo w wersetach jego odnosnikow (cytat skrocony "(...)" - kazda czesc osobno).
Kod wyjscia 1, gdy cos nie przejdzie.
"""
import json, os, re, sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "content")
N_PER_LEVEL = 7
N_OPTIONS = 4


def tekst_studium(st, verses):
    czesci = [st.get("title", ""), st.get("summary", "")]
    for sec in st["sections"]:
        for it in sec["items"]:
            czesci += [it.get("comment", ""), it.get("content", "")]
            for p in it.get("passage", []) or []:
                czesci.append(verses.get(p["osis"], ""))
    app = st.get("application", {})
    czesci += [app.get("text", ""), app.get("challenge", "")]
    return " ".join(czesci)


def norm(s):
    s = re.sub(r"\(\d+\)\s*", "", s)  # numery wersetow w tekscie BE
    return re.sub(r"\s+", " ", s).strip().lower()


def main(lang):
    base = os.path.join(ROOT, lang)
    qdir = os.path.join(base, "quizzes")
    bledy = []
    ix = json.load(open(os.path.join(qdir, "index.json"), encoding="utf-8"))
    langs = json.load(open(os.path.join(ROOT, "langs.json"), encoding="utf-8"))
    tr = next(l for l in langs["languages"] if l["code"] == lang).get("defaultTranslation")
    verses = json.load(open(os.path.join(base, "bibles", f"{tr}.json"), encoding="utf-8"))["verses"]
    for sid in ix["ids"]:
        qp = os.path.join(qdir, sid + ".json")
        sp = os.path.join(base, "studies", sid + ".json")
        if not os.path.exists(qp):
            bledy.append(f"{sid}: brak pliku quizu"); continue
        if not os.path.exists(sp):
            bledy.append(f"{sid}: brak studium o tym id"); continue
        quiz = json.load(open(qp, encoding="utf-8"))
        zrodlo = norm(tekst_studium(json.load(open(sp, encoding="utf-8")), verses))
        if quiz.get("id") != sid:
            bledy.append(f"{sid}: pole id = {quiz.get('id')!r}")
        for lv in ("basic", "advanced"):
            qs = quiz.get(lv, [])
            if len(qs) != N_PER_LEVEL:
                bledy.append(f"{sid}/{lv}: {len(qs)} pytan zamiast {N_PER_LEVEL}")
            for i, q in enumerate(qs, 1):
                gdzie = f"{sid}/{lv}/{i}"
                opts = q.get("options", [])
                if len(opts) != N_OPTIONS or len(set(opts)) != N_OPTIONS:
                    bledy.append(f"{gdzie}: odpowiedzi musza byc {N_OPTIONS} i rozne")
                if not isinstance(q.get("answer"), int) or not 0 <= q["answer"] < len(opts):
                    bledy.append(f"{gdzie}: zly indeks answer")
                if not q.get("q") or not q.get("explain"):
                    bledy.append(f"{gdzie}: puste pytanie albo wyjasnienie")
                caly = " ".join([q.get("q", ""), q.get("explain", "")] + opts)
                if "—" in caly:
                    bledy.append(f"{gdzie}: pauza zamiast polpauzy")
                for cyt in re.findall(r"„([^”]+)”", caly):
                    for kawalek in re.split(r"\s*\(\.\.\.\)\s*", cyt):
                        if kawalek.strip() and norm(kawalek) not in zrodlo:
                            bledy.append(f"{gdzie}: cytatu nie ma w studium ani w wersetach: „{kawalek}”")
    for b in bledy:
        print(b)
    print(f"{lang}: quizow {len(ix['ids'])}, bledow {len(bledy)}")
    return 1 if bledy else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else "pl"))
