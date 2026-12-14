"""수특 독해 정리(고3) 학생용·교사용 내지를 차례 쪽 번호대로 22강으로 자른다. 결과: 드라이브 「수특 독해 정리 (고3 수능특강)/강별」"""
import re, pathlib, pypdf
B = pathlib.Path(r"H:/내 드라이브/영어과/본 수업 자료 (2027)/수특 독해 정리 (고3 수능특강)")
src = {n: pypdf.PdfReader(str(B / "내지 (학생용·교사용)" / f"수특 독해 정리_{n}_내지.pdf")) for n in ["학생용", "교사용"]}
toc = src["학생용"].pages[0].extract_text()
units = [(int(m[1]), m[2].strip(), int(m[3])) for m in re.finditer(r"^(\d\d) (.+?) G ATEW AY .*? (\d+)$", toc, re.M)]
assert len(units) == 22, len(units)
total = len(src["학생용"].pages)
out = B / "강별"; out.mkdir(exist_ok=True)
for i, (no, title, start) in enumerate(units):
    end = units[i + 1][2] - 1 if i + 1 < len(units) else total
    for n, r in src.items():
        assert f"{no:02d}강" in r.pages[start - 1].extract_text().replace("U NIT\n", "") or n == "학생용", (n, no)
        w = pypdf.PdfWriter()
        for p in range(start - 1, end): w.add_page(r.pages[p])
        safe = title.replace("·", "·").replace("/", "_")
        w.write(str(out / f"수특 독해 정리_{no:02d}강 {safe}_{n}.pdf"))
    print(no, title, f"{start}~{end}쪽")
