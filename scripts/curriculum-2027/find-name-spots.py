"""교재 자료 PDF에서 「이름」 칸 자리를 찾아 src/lib/textbooks/name-spots.json 으로 저장한다.

학습일정표에서 교재 자료를 뽑을 때 그 자리에 학생 이름을 찍는다(선생님 2026-12-14).
- 쪽 위쪽 25% 안의 「이름」 글자만 본다(본문 속 「이름」은 빼려고).
- 이름을 쓸 자리 = 글자 오른쪽 끝에서 조금 띄운 곳, 글자 밑줄 높이(pdf 좌표: 왼쪽 아래 0).
- 열쇠는 manifest 의 src(= textbook_materials.source_path). 쪽 번호는 0부터.
실행: python scripts/curriculum-2027/find-name-spots.py
"""
import json
import os
import sys

import fitz

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "..", "src", "lib", "textbooks", "name-spots.json")
manifest = json.load(open(os.path.join(HERE, "manifest.json"), encoding="utf-8"))
root = manifest["root"]
split = json.load(open(os.path.join(HERE, "answer-split.json"), encoding="utf-8"))

srcs = []
def walk(v):
    if isinstance(v, dict):
        if isinstance(v.get("src"), str) and v.get("answer") is False:
            srcs.append(v["src"])
        for x in v.values():
            walk(x)
    elif isinstance(v, list):
        for x in v:
            walk(x)
walk(manifest["books"])

spots = {}
found_files = 0
for src in srcs:
    path = os.path.join(root, src)
    if not os.path.exists(path):
        continue
    doc = fitz.open(path)
    last = len(doc)
    if src in split:
        last = split[src]["start"] - 1  # 학생용 앞쪽만
    pages = {}
    for i in range(last):
        page = doc[i]
        h = page.rect.height
        for r in page.search_for("이름"):
            if r.y1 > h * 0.25:
                continue
            # 「이름」 뒤 같은 줄에 글자가 바로 붙어 있으면(제목 속 낱말) 건너뛴다
            right = fitz.Rect(r.x1 + 0.5, r.y0, r.x1 + 14, r.y1)
            if page.get_textbox(right).strip():
                continue
            size = max(9.0, min(16.0, (r.y1 - r.y0) * 1.25))
            pages.setdefault(str(i), []).append([round(r.x1 + 5, 1), round(h - r.y1 + 1.5, 1), round(size, 1)])
    if pages:
        spots[src] = pages
        found_files += 1

json.dump(spots, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print(f"files {len(srcs)}  with name field {found_files}  -> {os.path.relpath(OUT)}  {os.path.getsize(OUT)//1024}KB")
missing = sorted({s.split("/")[0] + "/" + s.split("/")[1] for s in srcs if s not in spots})
print("이름 칸 없는 묶음:", len(missing))
for m in missing[:60]:
    print("  ", m)
