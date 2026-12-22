"""
서일영어 초등 교재 목차 — Core Study Series(개별 20차시 진도표) · Journey into Grammar · Weekly News Junior 2025
를 import.mts 가 읽는 꼴(seoil-manifest.json)로 만든다. API 없음, 읽기만.

선생님 2026-12-22: 「초등은 서일영어 커리큘럼 — 코어 시리즈·JIG·Weekly News 를 목차에 넣고, 우리는 보통 개별 20차시」.

  python scripts/curriculum-2027/build-seoil-manifest.py <서일영어 (자료) 폴더> <Syllabus 받은 폴더>
"""
import json, os, re, sys

import docx
import openpyxl
import pypdf

ROOT, SYL = sys.argv[1], sys.argv[2]
HERE = os.path.dirname(os.path.abspath(__file__))
sys.stdout.reconfigure(encoding="utf-8")

STAGES = [
    ("start-camp", "Start Camp", "Start Camp_Syllabus.docx"),
    ("base-camp", "Base Camp", "BaseCamp Syllabus.pdf"),
    ("jump-up", "Jump Up", "JumpUp Syllabus.pdf"),
    ("turning-point", "Turning Point", "TurningPoint Syllabus.pdf"),
    ("challenge", "Challenge", "Challenge Syllabus.pdf"),
    ("summit", "Summit", "SUMMIT_Syllabus.pdf"),
]


def clean(s: str) -> str:
    return " ".join(s.split())


def topics_pdf(path: str) -> dict:
    """권 → [Unit1 주제, Unit2 주제] — 쪽마다 「Topic  A   B」 줄(겹쳐 찍힌 쪽은 마지막 짝)"""
    out = {}
    for i, p in enumerate(pypdf.PdfReader(path).pages):
        line = next((l for l in p.extract_text(extraction_mode="layout").split("\n") if "Topic" in l), "")
        parts = [x.strip() for x in re.split(r"\s{3,}", line.strip()) if x.strip() and x.strip() != "Topic"]
        if len(parts) >= 2:
            out[i + 1] = parts[-2:]
    return out


def topics_start_camp(path: str) -> dict:
    """Start Camp 권 → {unit 번호: 주제}"""
    out = {}
    for r in docx.Document(path).tables[0].rows[1:]:
        book, setting = clean(r.cells[0].text), clean(r.cells[1].text)
        m, u = re.search(r"(\d+)$", book), re.match(r"Unit (\d+) (.+)", setting)
        if m and u:
            out.setdefault(int(m.group(1)), {})[int(u.group(1))] = u.group(2)
    return out


def cells_of(row) -> list:
    cells = []
    for c in row.cells:
        x = clean(c.text)
        if not cells or cells[-1] != x:
            cells.append(x)
    return cells


def detail_of(lab: str, cls: str) -> str:
    """□ 수업 / ▓ 프로그램(Writing·Self-Recording) 을 줄로 나눈다"""
    lines = [f"Lab: {lab}"] if lab else []
    for mark, text in re.findall(r"([□▓])\s*([^□▓]+)", cls):
        lines.append(("수업 " if mark == "□" else "프로그램 ") + clean(text))
    return "\n".join(lines)


books = []
plan_dir = os.path.join(ROOT, "Core-Series-상세진도표-1684", "개별20_권별", "개별20_권별")
for key, stage, syl in STAGES:
    topics = topics_start_camp(os.path.join(SYL, syl)) if key == "start-camp" else topics_pdf(os.path.join(SYL, syl))
    d = docx.Document(os.path.join(plan_dir, f"개별20_권별{stage}.docx"))
    per_book: dict = {}
    for t in d.tables:
        head = cells_of(t.rows[0])
        m = re.search(r"\(" + re.escape(stage).replace(r"\ ", r"\s?") + r"\s?(\d+) Unit\s?([\d\-]+)\)", " ".join(head))
        if not m:
            continue
        no = int(m.group(1))
        for r in t.rows[1:]:
            c = cells_of(r)
            if key == "start-camp":
                if len(c) < 4 or not c[1].startswith("Day"):
                    continue
                unit_txt, day, lab, cls = c[0], c[1], c[2], " ".join(c[3:])
                nums = [int(x) for x in re.findall(r"\d+", unit_txt)]
            else:
                if len(c) < 3 or not re.match(r"Day \d+", c[0]):
                    continue
                day, lab, cls = c[0], c[1], " ".join(c[2:])
                nums = [int(m.group(2).split("-")[0])]
            dn = int(re.search(r"\d+", day).group(0))
            per_book.setdefault(no, []).append((dn, nums, lab, cls))
    for no in sorted(per_book):
        units = []
        for dn, nums, lab, cls in sorted(per_book[no]):
            tp = topics.get(no) or {}
            if key == "start-camp":
                if len(nums) == 1:
                    head = f"Unit {nums[0]} {tp.get(nums[0], '')}".strip()
                else:
                    head = "Review " + "·".join(f"Unit {n}" for n in nums) if len(nums) <= 2 else f"Unit {nums[0]}~{nums[-1]} 총정리"
            else:
                u = 1 if dn <= 10 else 2  # 개별 20차시: Day 1~10 = Unit 1, Day 11~20 = Unit 2
                name = tp[u - 1] if isinstance(tp, list) and len(tp) >= u else ""
                head = f"Unit {u} {name}".strip()
            units.append({"code": f"Day {dn}", "no": dn, "title": head, "detail": detail_of(lab, cls), "files": []})
        books.append({"key": f"seoil-{key}-{no}", "series": "Core Study Series", "title": f"{stage} {no}", "category": "초등", "unitLabel": "Day", "units": units, "cumulative": []})

# ── Journey into Grammar 1~10 (Unit1~6, 2권만 3개)
ws = openpyxl.load_workbook(os.path.join(SYL, "Journey_into_Grammar_Course_Syllabus(1).xlsx"), data_only=True).active
jig: dict = {}
book = None
for row in ws.iter_rows(values_only=True):
    a, b, c = row[0], row[1], row[2]
    if a not in (None, "") and str(a).strip().isdigit():
        book = int(str(a).strip())
    if book and b and re.match(r"unit\s*\d+", str(b).strip(), re.I):
        n = int(re.search(r"\d+", str(b)).group(0))
        theme = clean(str(c or ""))
        m = re.match(r"(.+?)\s*\[(.+?)\]\s*(.*)", theme)
        title, kor, rest = (m.group(1), m.group(2), m.group(3)) if m else (theme, "", "")
        jig.setdefault(book, []).append({"code": f"Unit {n}", "no": n, "title": f"{title.strip()} [{kor.strip()}]" if kor else title.strip(), "detail": rest.strip(), "files": []})
test_dir = "Journey-into-Grammar-평가자료-학생용-2095"
tests = {int(re.search(r"\d+", f).group(0)): f for f in os.listdir(os.path.join(ROOT, test_dir)) if f.lower().endswith(".pdf")}
for b in sorted(jig):
    units = jig[b]
    cum = []
    if b in tests:
        src = f"{test_dir}/{tests[b]}"
        cum.append({"from": units[0]["no"], "to": units[-1]["no"], "files": [{"src": src, "kind": "test", "label": f"JIG {b} 평가(학생용)", "answer": False, "bytes": os.path.getsize(os.path.join(ROOT, src))}]})
    books.append({"key": f"seoil-jig-{b}", "series": "Journey into Grammar", "title": f"Journey into Grammar {b}", "category": "초등", "unitLabel": "Unit", "units": units, "cumulative": cum})

# ── Weekly News Junior 2025 (1~52호, 문제·답지)
wk = json.load(open(sys.argv[3], encoding="utf-8")) if len(sys.argv) > 3 else []
units = []
for w in wk:
    title = next((t for t in w["titles"] if "(O / X)" not in t), "")
    files = []
    base = f"Weekly New Junior 내용이해 워크북/{w['dir']}"
    if w["q"]:
        files.append({"src": f"{base}/{w['q']}", "kind": "worksheet", "label": "내용이해 워크북", "answer": False, "bytes": os.path.getsize(os.path.join(ROOT, base, w["q"]))})
    if w["a"]:
        files.append({"src": f"{base}/{w['a']}", "kind": "answer", "label": "내용이해 워크북 정답", "answer": True, "bytes": os.path.getsize(os.path.join(ROOT, base, w["a"]))})
    units.append({"code": f"J25{w['no']:02d}", "no": w["no"], "title": title, "detail": "", "files": files})
if units:
    books.append({"key": "seoil-weekly-junior-2025", "series": "Weekly News", "title": "Weekly News Junior 2025", "category": "초등", "unitLabel": "호", "units": units, "cumulative": []})

out = os.path.join(HERE, "seoil-manifest.json")
json.dump({"root": ROOT, "sortBase": 1000, "books": books}, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
for b in books:
    print(b["title"], len(b["units"]), "단원 · 예:", b["units"][0]["code"], b["units"][0]["title"][:50])
print("→", out)
