#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Sklada "Materialy dodatkowe" Szkoly Biblijnej z pliku calego kwartalu.

    python tools/extract_sabbath_extra.py                 # najnowszy plik z ~/AIprojekty/one27/szk_sob/<kwartal>
    python tools/extract_sabbath_extra.py <plik.md>       # wskazany plik
    python tools/extract_sabbath_extra.py --check         # sam raport, bez zapisu

Zrodlo: "Szkola Sobotnia RRRR-QN, Calosc kwartalu, <temat>, vN.md". Domyslnie bierzemy
najnowszy kwartal i najwyzsze vN. Uklad pliku:

    # <tytul kwartalu>
    <wiersze naglowka: "Kwartał 4/2026 · lekcje 5–13 · ..." i zdanie wstepu>
    ## Całość kwartału        -> pozycja `calosc`
    ### <tytul>
    ## Wątki                  -> "- id | Tytuł | 5, 6, 11"
    ## Lekcja N · <daty>      -> pozycja `N`
    ### <tytul>
    **Daty:** RRRR-MM-DD RRRR-MM-DD
    **Werset przewodni:** „...” (Ref).
    **Etykieta.** akapit      -> sekcja (Podsumowanie, Ellen White, ...)
    **Pytania:** + lista numerowana
    ## Źródła                 -> lista; wiersz "Cytaty: ..." to nota o przekladzie

Cytaty Pisma w tym materiale sa czescia tresci (autor cytuje Biblie Ekumeniczna),
tak jak w Grupach Nadziei - inaczej niz w `studies/`, gdzie stoja same odnosniki.

Pelna lekcja na kazdy dzien: jesli obok lezy "Szkola Sobotnia RRRR-QN, Lekcja NN, <tytul>,
krotka vN.md" (najwyzsze vN), jej dni trafiaja do pozycji NN jako `days` - aplikacja pokazuje
wtedy dzien po dniu (podsumowanie, ciekawostki, pytania) zamiast samego skrotu z calosci kwartalu:

    ## Sobota, 31 października · Wprowadzenie     -> dzien 0 (kolejne dni = kolejne daty)
    ### <tytul dnia>
    **Teksty:** / **Teksty tygodnia:** ...
    **Werset przewodni:** „...” (Ref).            (zwykle tylko w sobote)
    **Podsumowanie.** / **Ciekawostka.** akapit
    **Pytania:** + lista numerowana
    ## Całość, sobota 7 listopada · ...           -> podsumowanie tygodnia

Lekcja w trzech poziomach (od kwartalu 2027-Q1): plik "Szkola Sobotnia RRRR-QN, Lekcja NN, <tytul>,
mlodziezowa vN.md" ma w kazdym dniu bloki "#### Poziom 1 · Studium" (zwykle akapity i listy "- "),
"#### Poziom 2 · Smaczki" i "#### Poziom 3 · ..." (akapity **Smaczek. Tytul.** / **Glebiej. Tytul.**),
kazdy z wlasnymi pytaniami. Trafiaja do `levels` dnia.

Kwartaly leza w podfolderach (`2026.4Q`, `2027.1Q`). Nowszy kwartal, ktory nie ma jeszcze pliku
"Calosc kwartalu", skladamy z samych plikow lekcji i dolaczamy w `more` - na przelomie kwartalow
aplikacja pokazuje oba.

Od 2027-Q1 jeden kwartal moze miec dwa komplety plikow lekcji: "mlodziezowa" (wersja dla mlodych,
adres /2027-1/) i "krotka" (materialy dodatkowe dla doroslych, adres /2027-1-dodatkowe/).
Trzeci komplet, "inverse" (przeklad programu inVerse, przycisk "Mlodziezowa - inVerse"), ma adres /2027-1-inverse/.

Wynik: public/content/pl/sabbath-extra.json (biezacy kwartal, ewentualnie z `more`).
"""
from __future__ import annotations

import io
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC_DIR = Path.home() / "AIprojekty" / "one27" / "szk_sob"
OUT = ROOT / "public" / "content" / "pl" / "sabbath-extra.json"

NAME_RE = re.compile(r"Szkola Sobotnia (\d{4})-Q(\d), Calosc kwartalu, .*?v(\d+)\.md$")
LESSON_RE = re.compile(r"Szkola Sobotnia (\d{4})-Q(\d), Lekcja (\d+), .*?, (krotka|mlodziezowa|inverse) v(\d+)\.md$")
QUARTER_RE = re.compile(r"Kwarta[lł]\s+(\d)/(\d{4})")
VERSE_RE = re.compile(r"^„(.+)”\s*\(([^()]+)\)\.?$")
DATE_RE = re.compile(r"^(\d{4}-\d{2}-\d{2})\s+(\d{4}-\d{2}-\d{2})$")
LABEL_RE = re.compile(r"^\*\*([^*]+?)[.:]\*\*\s*(.*)$")
LEVEL_RE = re.compile(r"^#### Poziom (\d) · (.+)$")
# "... · Lekcja 1 · 26 grudnia 2026 – 1 stycznia 2027"
LESSON_HEAD_RE = re.compile(r"Lekcja\s+(\d+)\s*·\s*(.+)$")
MONTHS = ["stycznia", "lutego", "marca", "kwietnia", "maja", "czerwca", "lipca", "sierpnia",
          "września", "października", "listopada", "grudnia"]


def quarter_files(pattern: str) -> list[Path]:
    """Pliki kwartalow: wprost w szk_sob i w podfolderach kwartalow (bez glebszych, np. Archiwum)."""
    return [*SRC_DIR.glob(pattern), *(p for p in SRC_DIR.glob(f"*/{pattern}") if p.parent.name != "Archiwum")]


def newest_source() -> Path:
    best = None
    for p in quarter_files("Szkola Sobotnia *, Calosc kwartalu, *.md"):
        m = NAME_RE.search(p.name)
        if m:
            key = (int(m[1]), int(m[2]), int(m[3]))
            if best is None or key > best[0]:
                best = (key, p)
    if not best:
        sys.exit(f"brak pliku 'Szkola Sobotnia ..., Calosc kwartalu, ..., vN.md' w {SRC_DIR}")
    return best[1]


def clean(s: str) -> str:
    # w polskim skladzie polpauza, nie pauza
    return s.replace("—", "–").strip()


def split_doc(text: str) -> tuple[list[str], list[tuple[str, list[str]]]]:
    """Naglowek (wiersze przed pierwszym "## ") i bloki "## " z trescia."""
    lines = [clean(l) for l in text.splitlines()]
    first = next((i for i, l in enumerate(lines) if l.startswith("## ")), len(lines))
    head = [l for l in lines[:first] if l]
    blocks: list[tuple[str, list[str]]] = []
    for l in lines[first:]:
        if l.startswith("## "):
            blocks.append((l[3:].strip(), []))
        elif blocks:
            blocks[-1][1].append(l)
    return head, blocks


def head_lead(head: list[str], subtitle: str) -> str:
    # wiersz kapitalikami ("SZKOŁA SOBOTNIA · CAŁOŚĆ KWARTAŁU") to etykieta dokumentu, nie tresc
    return " ".join(l for l in head if not l.startswith("# ") and l != subtitle and l != l.upper())


def parse_sources(body: list[str]) -> tuple[list[str], str]:
    sources: list[str] = []
    note = ""
    for l in body:
        if l.startswith("- "):
            sources.append(l[2:].strip())
        elif l:
            note = (note + " " + l).strip()
    return sources, note


def parse_levels(body: list[str], problems: list[str], where: str) -> list[dict]:
    """Bloki "#### Poziom N · Nazwa" jednego dnia."""
    levels: list[dict] = []
    in_questions = False
    for l in body:
        m = LEVEL_RE.match(l)
        if m:
            levels.append({"no": int(m[1]), "title": m[2].strip(), "sections": [], "questions": []})
            in_questions = False
            continue
        if not l:
            continue
        lv = levels[-1]
        qm = re.match(r"^\d+\.\s+(.+)$", l)
        lab = LABEL_RE.match(l)
        if lab and lab[1].strip() in ("Pytania", "Pytanie"):
            in_questions = True
        elif in_questions and qm:
            lv["questions"].append(qm[1].strip())
        elif lab and lab[1].startswith(("Smaczek. ", "Głębiej. ")):
            kind, title = lab[1].split(". ", 1)
            lv["sections"].append({"label": kind, "title": title.strip(), "text": lab[2].strip()})
        elif in_questions:
            problems.append(f"{where}, poziom {lv['no']}: luzny wiersz po pytaniach '{l[:50]}'")
        elif lv["sections"]:
            s = lv["sections"][-1]
            # kolejne punkty listy trzymamy w jednym akapicie, osobno od zwyklego tekstu
            glue = "\n" if l.startswith("- ") and s["text"].split("\n")[-1].startswith("- ") else "\n\n"
            s["text"] += glue + l
        else:
            lv["sections"].append({"label": lv["title"], "text": l})
    if [lv["no"] for lv in levels] != list(range(1, len(levels) + 1)):
        problems.append(f"{where}: poziomy nie po kolei")
    for lv in levels:
        if not lv["sections"] or not lv["questions"]:
            problems.append(f"{where}, poziom {lv['no']}: brak tresci albo pytan")
    return levels


def parse_body(item: dict, body: list[str], problems: list[str], where: str) -> None:
    """Tytul (### ), pola **Etykieta:** i akapity **Etykieta.** jednego bloku - wpisuje do `item`."""
    sections: list[dict] = []
    questions: list[str] = []
    in_questions = False
    first_level = next((i for i, l in enumerate(body) if LEVEL_RE.match(l)), None)
    if first_level is not None:
        item["levels"] = parse_levels(body[first_level:], problems, where)
        body = body[:first_level]
    for l in body:
        if not l:
            continue
        if l.startswith("### "):
            item["title"] = l[4:].strip()
            continue
        m = LABEL_RE.match(l)
        if m:
            label, rest = m[1].strip(), m[2].strip()
            in_questions = False
            if label == "Daty":
                dm = DATE_RE.match(rest)
                if dm:
                    item["start"], item["end"] = dm[1], dm[2]
                else:
                    problems.append(f"{where}: zle daty '{rest}'")
            elif label == "Werset przewodni":
                vm = VERSE_RE.match(rest)
                if vm:
                    item["verse"] = {"text": vm[1].strip(), "ref": vm[2].strip()}
                else:
                    problems.append(f"{where}: werset przewodni bez „...” (ref)")
            elif label in ("Teksty", "Teksty tygodnia"):
                item["texts"] = rest.rstrip(".")
            elif label == "Teksty dodatkowe":
                item["reading"] = rest
            elif label == "Pytania":
                in_questions = True
            else:
                sections.append({"label": label, "text": rest})
            continue
        qm = re.match(r"^\d+\.\s+(.+)$", l)
        if in_questions and qm:
            questions.append(qm[1].strip())
        elif sections:
            # akapit bez etykiety - dalszy ciag poprzedniej sekcji
            # kolejne punkty listy trzymamy w jednym akapicie
            listy = l.startswith("- ") and sections[-1]["text"].split("\n")[-1].startswith("- ")
            sections[-1]["text"] += ("\n" if listy else "\n\n") + l
        else:
            problems.append(f"{where}: luzny wiersz '{l[:50]}'")
    for s in sections:
        s["text"] = s["text"].strip()
    item["sections"] = sections
    item["questions"] = questions
    if not item.get("title"):
        problems.append(f"{where}: brak tytulu (### ...)")
    if not sections and not item.get("levels"):
        problems.append(f"{where}: brak tresci")


def parse(text: str) -> tuple[dict, list[str]]:
    problems: list[str] = []
    head, blocks = split_doc(text)
    title = next((l[2:].strip() for l in head if l.startswith("# ")), "")
    subtitle = next((l for l in head if QUARTER_RE.search(l)), "")
    lead = head_lead(head, subtitle)
    qm = QUARTER_RE.search(subtitle)
    quarter = f"{qm[2]}-{qm[1]}" if qm else ""
    if not title:
        problems.append("brak tytulu kwartalu (# ...)")
    if not quarter:
        problems.append("brak wiersza 'Kwartał N/RRRR' w naglowku")

    items: list[dict] = []
    threads: list[dict] = []
    sources: list[str] = []
    note = ""

    for heading, body in blocks:
        low = heading.lower()
        if low.startswith("wątki"):
            for l in body:
                if not l.startswith("- "):
                    continue
                parts = [p.strip() for p in l[2:].split("|")]
                if len(parts) != 3:
                    problems.append(f"Wątki: zly wiersz '{l}'")
                    continue
                nums = [int(n) for n in re.findall(r"\d+", parts[2])]
                threads.append({"id": parts[0], "title": parts[1], "lessons": nums})
            continue
        if low.startswith("źródła"):
            sources, note = parse_sources(body)
            continue

        lm = re.match(r"^Lekcja\s+(\d+)\s*·\s*(.+)$", heading)
        if lm:
            item: dict = {"id": lm[1], "no": int(lm[1]), "label": f"Lekcja {lm[1]}", "range": lm[2].strip()}
        elif low.startswith("całość"):
            item = {"id": "calosc", "label": heading}
        else:
            problems.append(f"nieznana sekcja '## {heading}' - pomijam")
            continue
        parse_body(item, body, problems, item["label"])
        if "no" in item and "start" not in item:
            problems.append(f"{item['label']}: brak dat - nie podswietli sie jako biezaca")
        items.append(item)

    known = {it["no"] for it in items if "no" in it}
    for th in threads:
        missing = [n for n in th["lessons"] if n not in known]
        if missing:
            problems.append(f"wątek '{th['id']}': lekcje {missing} nie istnieja")

    data = {
        "quarter": quarter,
        "title": title,
        "subtitle": subtitle,
        "lead": lead,
        "items": items,
        "threads": threads,
        "sources": sources,
        "note": note,
    }
    return data, problems


def lesson_files(src_dir: Path, quarter: str, kind: str) -> dict[int, Path]:
    """Najwyzsze vN pliku "krotka" albo "mlodziezowa" dla kazdej lekcji kwartalu ("2026-4")."""
    best: dict[int, tuple[int, Path]] = {}
    for p in src_dir.glob("Szkola Sobotnia *, Lekcja *.md"):
        m = LESSON_RE.search(p.name)
        if not m or f"{m[1]}-{m[2]}" != quarter or m[4] != kind:
            continue
        no, v = int(m[3]), int(m[5])
        if no not in best or v > best[no][0]:
            best[no] = (v, p)
    return {no: p for no, (_, p) in best.items()}


def parse_lesson(text: str, item: dict, problems: list[str]) -> None:
    """Plik lekcji "krotka" -> item["days"] oraz wstep i zrodla lekcji."""
    head, blocks = split_doc(text)
    subtitle = next((l for l in head if QUARTER_RE.search(l)), "")
    item["lead"] = head_lead(head, subtitle)
    days: list[dict] = []
    for heading, body in blocks:
        if heading.lower().startswith("źródła"):
            item["sources"], item["note"] = parse_sources(body)
            continue
        # "Sobota, 31 października · Wprowadzenie" / "Całość, sobota 7 listopada · Na zakończenie lekcji"
        when, _, kind = heading.partition(" · ")
        day: dict = {"when": when.strip(), "kind": kind.strip()}
        if when.lower().startswith("całość"):
            day["summary"] = True
        parse_body(day, body, problems, f"Lekcja {item['no']}, {when.strip()}")
        days.append(day)
    if not days:
        problems.append(f"Lekcja {item['no']}: plik dni bez sekcji '## '")
    item["days"] = days


def iso_range(text: str) -> tuple[str, str] | None:
    """"26 grudnia 2026 – 1 stycznia 2027" / "2–8 stycznia 2027" -> daty RRRR-MM-DD."""
    parts = [p.strip() for p in re.split(r"\s*–\s*", text.strip())]
    if len(parts) != 2:
        return None
    m2 = re.match(r"^(\d{1,2}) (\w+) (\d{4})$", parts[1])
    m1 = re.match(r"^(\d{1,2})(?: (\w+))?(?: (\d{4}))?$", parts[0])
    if not m1 or not m2 or m2[2] not in MONTHS or (m1[2] or m2[2]) not in MONTHS:
        return None
    end = (int(m2[3]), MONTHS.index(m2[2]) + 1, int(m2[1]))
    start = (int(m1[3] or m2[3]), MONTHS.index(m1[2] or m2[2]) + 1, int(m1[1]))
    return "%04d-%02d-%02d" % start, "%04d-%02d-%02d" % end


def quarter_from_lessons(src_dir: Path, quarter: str, files: str, problems: list[str]) -> dict | None:
    """Kwartal bez pliku "Calosc kwartalu": pozycje z samych plikow lekcji."""
    items: list[dict] = []
    title = kind = ""
    for no, path in sorted(lesson_files(src_dir, quarter, files).items()):
        text = path.read_text(encoding="utf-8")
        head, _ = split_doc(text)
        sub = next((l for l in head if QUARTER_RE.search(l)), "")
        hm = LESSON_HEAD_RE.search(sub)
        dates = iso_range(hm[2]) if hm else None
        if not hm or int(hm[1]) != no or not dates:
            problems.append(f"{path.name}: zly wiersz 'Kwartał N/RRRR „...” · Lekcja {no} · daty'")
            continue
        tm = re.search(r"„(.+?)”", sub)
        title = title or (tm[1] if tm else "")
        # "SZKOŁA SOBOTNIA · WERSJA MŁODZIEŻOWA · TRZY POZIOMY" -> "wersja młodzieżowa"
        caps = next((l for l in head if l == l.upper() and "·" in l and not l.startswith("#")), "")
        kind = kind or next((p.strip().lower() for p in caps.split("·") if "WERSJA" in p), "")
        item: dict = {"id": str(no), "no": no, "label": f"Lekcja {no}", "range": hm[2].strip(),
                      "title": next(l[2:].strip() for l in head if l.startswith("# ")),
                      "start": dates[0], "end": dates[1], "sections": [], "questions": []}
        parse_lesson(text, item, problems)
        items.append(item)
        print(f"  + kwartal {quarter}, dni lekcji {no}: {path.name}")
    if not items:
        return None
    y, q = quarter.split("-")
    if files == "inverse":
        kind = "inVerse"
    return {"quarter": quarter, "title": title, "subtitle": " · ".join(filter(None, [f"Kwartał {q}/{y}", kind])),
            "lead": items[0].get("lead", ""), "items": items, "threads": [], "sources": [], "note": ""}


def newer_quarters(quarter: str) -> list[tuple[str, Path]]:
    """Kwartaly nowsze niz `quarter`, ktore maja juz pliki lekcji."""
    found: dict[str, Path] = {}
    for p in quarter_files("Szkola Sobotnia *, Lekcja *.md"):
        m = LESSON_RE.search(p.name)
        if m and (int(m[1]), int(m[2])) > tuple(int(x) for x in quarter.split("-")):
            found[f"{m[1]}-{m[2]}"] = p.parent
    return sorted(found.items())


def main() -> None:
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8")
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    check = "--check" in sys.argv
    src = Path(args[0]) if args else newest_source()
    data, problems = parse(src.read_text(encoding="utf-8"))

    print(f"zrodlo: {src.name}")
    by_no = {it["no"]: it for it in data["items"] if "no" in it}
    for no, path in sorted(lesson_files(src.parent, data["quarter"], "krotka").items()):
        if no not in by_no:
            print(f"  (pomijam {path.name} - lekcji {no} nie ma w calosci kwartalu)")
            continue
        parse_lesson(path.read_text(encoding="utf-8"), by_no[no], problems)
        print(f"  + dni lekcji {no}: {path.name}")

    print(f"kwartal {data['quarter']}: {data['title']} - {len(data['items'])} pozycji, {len(data['threads'])} wątków")
    for it in data["items"]:
        days = f", {len(it['days'])} dni" if it.get("days") else ""
        print(f"  {it['id']:>7}  {it.get('start', ''):10}  {it.get('title', '?')}  ({len(it['questions'])} pytań{days})")
    # najpierw wersja dla mlodych, pod nia materialy dodatkowe tego samego kwartalu
    more = []
    for q, folder in newer_quarters(data["quarter"]):
        youth = quarter_from_lessons(folder, q, "mlodziezowa", problems)
        adult = quarter_from_lessons(folder, q, "krotka", problems)
        if adult:
            adult["quarter"] = f"{q}-dodatkowe"
        inverse = quarter_from_lessons(folder, q, "inverse", problems)
        if inverse:
            inverse["quarter"] = f"{q}-inverse"
        more += [d for d in (youth, inverse, adult) if d]
    # gdy kwartal z pliku calosci ma tez wersje dla mlodych, ona bierze adres kwartalu
    youth = quarter_from_lessons(src.parent, data["quarter"], "mlodziezowa", problems)
    if youth:
        data["quarter"] += "-dodatkowe"
        more.insert(0, youth)
    if more:
        data["more"] = more
        for d in more:
            print(f"kwartal {d['quarter']}: {d['title']} - {len(d['items'])} lekcji (bez pliku calosci)")

    for p in problems:
        print(f"  ! {p}")
    if check:
        return
    if not data["items"]:
        sys.exit("nic do zapisu")
    OUT.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"zapisano {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
