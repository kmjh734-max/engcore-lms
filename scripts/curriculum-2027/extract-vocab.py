"""독해 교재 단원 단어 뽑기(API 없음) — 결과: vocab-raw/<교재 key>.json

유형독해·독해의 정수: 유닛 PDF의 「WORD TEST / 빈칸을 채워 넣으시오.」 쪽 — 단어 목록 + (섞인) 뜻 목록. 짝짓기는 다음 단계에서.
ATR: 테스트지 REVIEW TEST 어휘 상자 낱말(정답지로 여러 낱말 구를 살림) + 1:1 TEST 본문 문장(뜻 붙일 때 쓸 맥락).
"""
import json, pathlib, re, sys
import pypdf

sys.stdout.reconfigure(encoding="utf-8")
here = pathlib.Path(__file__).parent
m = json.loads((here / "manifest.json").read_text(encoding="utf8"))
root = pathlib.Path(m["root"])
out_dir = here / "vocab-raw"
out_dir.mkdir(exist_ok=True)
HANGUL = re.compile(r"[가-힣]")
only = sys.argv[1] if len(sys.argv) > 1 else None


def word_tables(pdf):
    """WORD TEST 쪽마다 (단어들, 뜻들)"""
    out = []
    for p in pdf.pages:
        t = p.extract_text() or ""
        if "빈칸을 채워" not in t:
            continue
        lines = [l.strip() for l in t.split("\n")]
        start = max(i for i, l in enumerate(lines) if l.startswith("단  어") or l == "뜻 단  어") + 1
        words, means = [], []
        for l in lines[start:]:
            if not l:
                continue
            if HANGUL.search(l):
                if means and means[-1].endswith(","):
                    means[-1] += " " + l
                else:
                    means.append(l)
            else:
                if means:  # 뜻 뒤에 영어가 오면 다음 덩어리(쪽 바닥 글자 등) — 그만
                    break
                words.append(l)
        out.append({"words": words, "meanings": means})
    return out


def atr_unit(pdf):
    text = [p.extract_text() or "" for p in pdf.pages]
    review = next(t for t in text if "Read each definition" in t)
    after = review.split("from the box.", 1)[1]
    box = re.split(r"\n1 ", after, 1)[0].replace("\n", " ").strip()
    ans = "\n".join(text[-3:])
    key = ans.split("REVIEW TEST", 1)[-1] if "REVIEW TEST" in ans else ""
    answers = []
    for n in range(1, 11):
        mm = re.search(rf"(?m)^{n} ([A-Za-z][A-Za-z' \-ﬁﬂ]*)$", key)
        if mm:
            answers.append(mm.group(1).strip())
    rest = box
    for a in sorted(answers, key=len, reverse=True):
        rest = rest.replace(a, " ", 1)
    words = answers + [w for w in rest.split() if w]
    sentences = []
    for t in text:
        if "1:1 TEST" not in t and "문장 분석" not in t:
            continue
        sentences += [mm.group(1) for mm in re.finditer(r"(?m)^\d\d ([A-Z\"“].+)$", t)]
    norm = lambda s: s.replace("ﬁ", "fi").replace("ﬂ", "fl").replace("ﬀ", "ff").replace("ﬃ", "ffi")
    return {"words": [norm(w) for w in words], "context": [norm(s) for s in sentences]}


for b in m["books"]:
    key = b["key"]
    if not re.match(r"(type-reading|reading-essence|atr)", key) or (only and key != only):
        continue
    units = []
    for u in b["units"]:
        if key.startswith("atr"):
            f = next(f for f in u["files"] if f["kind"] == "test")
            data = atr_unit(pypdf.PdfReader(str(root / f["src"])))
            units.append({"no": u["no"], "code": u["code"], "title": u["title"], **data})
            bad = len(data["words"]) < 8
        else:
            f = next(f for f in u["files"] if f["kind"] == "book")
            tables = word_tables(pypdf.PdfReader(str(root / f["src"])))
            units.append({"no": u["no"], "code": u["code"], "title": u["title"], "passages": tables})
            bad = any(len(t["words"]) != len(t["meanings"]) for t in tables) or not tables
        if bad:
            print("확인:", b["title"], u["code"], (units[-1].get("words") or [(len(t["words"]), len(t["meanings"])) for t in units[-1]["passages"]]))
    (out_dir / f"{key}.json").write_text(json.dumps({"book": b["title"], "key": key, "units": units}, ensure_ascii=False, indent=1), encoding="utf8")
    n = sum(len(u.get("words", [])) + sum(len(t["words"]) for t in u.get("passages", [])) for u in units)
    print(b["title"], len(units), "단원", n, "낱말")
