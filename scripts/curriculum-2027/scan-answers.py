"""자료 PDF마다 정답이 시작되는 쪽을 찾는다(쪽 첫머리에 「정답」). 결과: answer-split.json {src: 정답 시작 쪽(1부터)}"""
import json, sys, pathlib, pypdf, re
sys.stdout.reconfigure(encoding="utf-8")
here = pathlib.Path(__file__).parent
m = json.loads((here / "manifest.json").read_text(encoding="utf8"))
root = pathlib.Path(m["root"])
out, stats = {}, {}
for b in m["books"]:
    files = [f for u in b["units"] for f in u["files"]] + [f for c in b["cumulative"] for f in c["files"]]
    for f in files:
        if f["answer"]:
            continue
        r = pypdf.PdfReader(str(root / f["src"]))
        start = None
        for i, p in enumerate(r.pages):
            if i == 0:
                continue
            head = (p.extract_text() or "")[:120]
            if re.search(r"정답|Answer|ANSWER|해설", head):
                start = i + 1
                break
        k = (b["title"], f["label"])
        stats.setdefault(k, [0, 0, []])
        stats[k][0] += 1
        if start:
            stats[k][1] += 1
            out[f["src"]] = {"start": start, "pages": len(r.pages)}
            if len(stats[k][2]) < 2:
                stats[k][2].append(f"{start}/{len(r.pages)} {head[:50]!r}")
(here / "answer-split.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf8")
for (t, l), (n, a, ex) in stats.items():
    print(f"{t} · {l}: {a}/{n} 정답 쪽 있음", ex)
