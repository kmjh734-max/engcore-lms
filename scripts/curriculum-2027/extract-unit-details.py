"""단원 「배우는 내용」 뽑기(API 없음) — 결과: unit-details.json {교재 key: {단원 번호: {"title": 챕터 제목(천일문만), "detail": "UNIT 11 can / may · …"}}}
천일문: 해석 연습지의 UNIT 이름 + 정답 쪽 머리의 챕터 제목. 문법의 정수: 학습지의 UNIT 이름. 그 밖의 교재는 단원 제목으로 충분해서 뺌."""
import json, pathlib, re, sys
import pypdf
sys.stdout.reconfigure(encoding="utf-8")
here = pathlib.Path(__file__).parent
m = json.loads((here / "manifest.json").read_text(encoding="utf8"))
root = pathlib.Path(m["root"])
out = {}
for b in m["books"]:
    if not re.match(r"(cheonilmun|grammar-essence)", b["key"]):
        continue
    book = out.setdefault(b["key"], {})
    for u in b["units"]:
        f = next(f for f in u["files"] if f["kind"] == "worksheet")
        names, title = {}, None
        for p in pypdf.PdfReader(str(root / f["src"])).pages:
            t = p.extract_text() or ""
            h = re.search(r"CHAPTER \d+ ([^\n]+?) 정답", t)
            if h and not title:
                title = h.group(1).strip()
            for mm in re.finditer(r"UNIT\s*(\d+)\s+([^\n]+)", t):
                n, name = int(mm.group(1)), mm.group(2).strip()
                name = re.sub(r"\s*이름.*$", "", name).strip()
                if not name or name[0].isdigit() or n in names:
                    continue
                names[n] = re.sub(r"\s+", " ", name)
        detail = " · ".join(f"UNIT {n:02d} {names[n]}" for n in sorted(names))
        book[str(u["no"])] = {"title": title, "detail": detail}
        print(b["title"], u["code"], title or "", "|", detail[:90])
(here / "unit-details.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf8")
