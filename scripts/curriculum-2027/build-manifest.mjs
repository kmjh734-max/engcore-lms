/**
 * 2027 본수업 교재 목록 만들기 — 드라이브 「본 수업 자료 (2027)」 파일 이름에서 목차와 단원별 자료를 뽑는다.
 * API·DB 없음. 결과: scripts/curriculum-2027/manifest.json
 *
 *   node scripts/curriculum-2027/build-manifest.mjs
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = "H:/내 드라이브/영어과/본 수업 자료 (2027)";
const OUT = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "manifest.json");

const ls = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.toLowerCase().endsWith(".pdf")).sort() : []);
const size = (p) => fs.statSync(p).size;
const pad2 = (n) => String(n).padStart(2, "0");

/** 자료 하나: kind = 학생에게 나가는 종류, answer = 정답(교사용) */
function file(abs, kind, label, answer = false) {
  return { src: path.relative(ROOT, abs).replaceAll("\\", "/"), kind, label, answer, bytes: size(abs) };
}

const books = [];

// ── 문법의 정수 1·2·3: 학습지 파일 이름 = 「문법의 정수 1_Ch01 Be동사_학습지.pdf」
for (const n of [1, 2, 3]) {
  const dir = `${ROOT}/문법의 정수/문법의 정수 ${n}/학습지`;
  const units = ls(dir).map((f) => {
    const m = f.match(/_Ch(\d+)\s+(.+)_학습지\.pdf$/);
    if (!m) throw new Error(`문법의 정수 이름 꼴 다름: ${f}`);
    return { code: `Ch${m[1]}`, no: Number(m[1]), title: m[2].trim(), files: [file(`${dir}/${f}`, "worksheet", "학습지")] };
  });
  books.push({ key: `grammar-essence-${n}`, series: "문법의 정수", title: `문법의 정수 ${n}`, category: "문법", unitLabel: "Ch", units, cumulative: [] });
}

// ── 내공영문법 1·2권: 「Unit 01 인칭대명사와 be동사.pdf」 + 「… 정답.pdf」
for (const n of [1, 2]) {
  const dir = `${ROOT}/내공영문법/${n}권/Unit별 (개념테스트+문제풀이+연습문제)`;
  const map = new Map();
  for (const f of ls(dir)) {
    const m = f.match(/^Unit (\d+)\s+(.+?)( 정답)?\.pdf$/);
    if (!m) throw new Error(`내공 이름 꼴 다름: ${f}`);
    const no = Number(m[1]);
    const u = map.get(no) ?? { code: `Unit ${pad2(no)}`, no, title: m[2].trim(), files: [] };
    u.files.push(m[3] ? file(`${dir}/${f}`, "answer", "정답", true) : file(`${dir}/${f}`, "test", "개념테스트+문제풀이+연습문제"));
    map.set(no, u);
  }
  books.push({ key: `naegong-${n}`, series: "내공영문법", title: `내공영문법 ${n}`, category: "문법", unitLabel: "Unit", units: [...map.values()].sort((a, b) => a.no - b.no), cumulative: [] });
}

// ── 천일문 입문·기본 개정판: 챕터별/CHAPTER 01/{CH01 본교재, 문제지(TB), 문제지(TB) 정답, 해석 연습지+문제집+정답}
for (const [name, key] of [["입문", "cheonilmun-intro"], ["기본", "cheonilmun-basic"]]) {
  const base = `${ROOT}/천일문 ${name} 개정판`;
  const units = fs.readdirSync(`${base}/챕터별`).filter((d) => /^CHAPTER \d+$/.test(d)).sort().map((d) => {
    const no = Number(d.replace("CHAPTER ", ""));
    const dir = `${base}/챕터별/${d}`;
    const files = [];
    for (const f of ls(dir)) {
      if (/본교재\.pdf$/.test(f)) files.push(file(`${dir}/${f}`, "book", "본교재"));
      else if (/문제지\(TB\) 정답\.pdf$/.test(f)) files.push(file(`${dir}/${f}`, "answer", "문제지(TB) 정답", true));
      else if (/문제지\(TB\)\.pdf$/.test(f)) files.push(file(`${dir}/${f}`, "test", "문제지(TB)"));
      else if (/해석 연습지\+문제집\+정답\.pdf$/.test(f)) files.push(file(`${dir}/${f}`, "worksheet", "해석 연습지+문제집+정답"));
      else throw new Error(`천일문 모르는 파일: ${d}/${f}`);
    }
    return { code: `CH${pad2(no)}`, no, title: "", files };
  });
  const cdir = `${base}/누적 테스트`;
  const cumulative = ls(cdir).map((f) => {
    const m = f.match(/CHAPTER (\d+)~(\d+) 누적 테스트\.pdf$/);
    if (!m) throw new Error(`누적 이름 꼴 다름: ${f}`);
    return { from: Number(m[1]), to: Number(m[2]), files: [file(`${cdir}/${f}`, "cumulative", `CH${m[1]}~${m[2]} 누적 테스트`)] };
  });
  books.push({ key, series: `천일문 ${name} 개정판`, title: `천일문 ${name} 개정판`, category: "구문", unitLabel: "CH", units, cumulative });
}

// ── 유형독해 M1-1~M3-2 · 독해의 정수 H1-1~H2-2: 유닛별 「…_Unit 01 글의 목적.pdf」 + 테스트지 「…_Unit 1 글의 목적_테스트지.pdf」
// ── American Textbook Reading 1~6: 레슨별 「…_Lesson 01 Paper or Plastic.pdf」 + 테스트지 「…_Lesson 1 …_테스트지.pdf」
const readingSeries = [
  { series: "유형독해", folder: "유형독해(중등)", vols: ["M1-1", "M1-2", "M2-1", "M2-2", "M3-1", "M3-2"], word: "Unit", sub: "유닛별", key: "type-reading" },
  { series: "독해의 정수", folder: "독해의 정수", vols: ["H1-1", "H1-2", "H2-1", "H2-2"], word: "Unit", sub: "유닛별", key: "reading-essence" },
  { series: "American Textbook Reading", folder: "American Textbook Reading", vols: ["1", "2", "3", "4", "5", "6"], word: "Lesson", sub: "레슨별", key: "atr" },
];
for (const s of readingSeries) {
  for (const v of s.vols) {
    const title = `${s.series} ${v}`;
    const base = `${ROOT}/${s.folder}/${s.series === "유형독해" ? `유형독해 ${v}` : title}`;
    const map = new Map();
    const re = new RegExp(`_${s.word} (\\d+)\\s+(.+?)(_테스트지)?\\.pdf$`);
    for (const [sub, isTest] of [[s.sub, false], ["테스트지", true]]) {
      for (const f of ls(`${base}/${sub}`)) {
        const m = f.match(re);
        if (!m) throw new Error(`${title} 이름 꼴 다름: ${f}`);
        const no = Number(m[1]);
        const u = map.get(no) ?? { code: `${s.word} ${pad2(no)}`, no, title: m[2].trim(), files: [] };
        u.files.push(isTest ? file(`${base}/${sub}/${f}`, "test", "테스트지") : file(`${base}/${sub}/${f}`, "book", "본문"));
        map.set(no, u);
      }
    }
    books.push({ key: `${s.key}-${v.toLowerCase()}`, series: s.series, title, category: "독해", unitLabel: s.word, units: [...map.values()].sort((a, b) => a.no - b.no), cumulative: [] });
  }
}

// ── 수특 독해 정리(고3): split-suteuk.py 가 자른 강별 「수특 독해 정리_01강 글의 목적_학생용.pdf」 + 「…_교사용.pdf」
{
  const dir = `${ROOT}/수특 독해 정리 (고3 수능특강)/강별`;
  const map = new Map();
  for (const f of ls(dir)) {
    const m = f.match(/_(\d+)강 (.+)_(학생용|교사용)\.pdf$/);
    if (!m) throw new Error(`수특 이름 꼴 다름: ${f}`);
    const no = Number(m[1]);
    const u = map.get(no) ?? { code: `${pad2(no)}강`, no, title: m[2].trim(), files: [] };
    u.files.push(m[3] === "교사용" ? file(`${dir}/${f}`, "answer", "교사용(정답·해설)", true) : file(`${dir}/${f}`, "book", "학생용"));
    map.set(no, u);
  }
  books.push({ key: "suteuk-g3", series: "수특 독해 정리", title: "수특 독해 정리 (고3)", category: "독해", unitLabel: "강", units: [...map.values()].sort((a, b) => a.no - b.no), cumulative: [] });
}

// ── 어구독 1·2·3: 앱 안 content/eogudok/g{n}/meta.json 의 주차. 자료는 앱이 그리는 주간 시험지라 파일을 올리지 않는다.
for (const n of [1, 2, 3]) {
  const meta = JSON.parse(fs.readFileSync(`content/eogudok/g${n}/meta.json`, "utf8"));
  const units = meta.weeks.map((w) => ({ code: `${pad2(w.n)}주`, no: w.n, title: `${w.grammar} · ${w.reading}`, files: [], app: { kind: "eogudok", grade: n, week: w.n } }));
  books.push({ key: `eogudok-${n}`, series: "어구독", title: `어구독 ${n}`, category: "주간지", unitLabel: "주", units, cumulative: [] });
}

// 검사: 단원 번호가 빈틈없이(-2권은 Unit 09부터 이어짐), 자료가 빈 단원 표시
const problems = [];
for (const b of books) {
  b.units.forEach((u, i) => {
    if (i > 0 && u.no !== b.units[i - 1].no + 1) problems.push(`${b.title}: ${b.units[i - 1].code} 다음에 ${u.code}`);
    if (!u.app && u.files.length === 0) problems.push(`${b.title} ${u.code}: 자료 없음`);
  });
  if (/^(type-reading|reading-essence|atr)/.test(b.key)) {
    for (const u of b.units) {
      const kinds = u.files.map((f) => f.kind);
      if (!kinds.includes("book") || !kinds.includes("test")) problems.push(`${b.title} ${u.code}: 본문/테스트지 짝 안 맞음 (${kinds.join(",")})`);
    }
  }
}

const all = books.flatMap((b) => [...b.units.flatMap((u) => u.files), ...b.cumulative.flatMap((c) => c.files)]);
const bytes = all.reduce((a, f) => a + f.bytes, 0);
fs.writeFileSync(OUT, JSON.stringify({ root: ROOT, builtAt: new Date().toISOString(), books }, null, 1));
console.log(`교재 ${books.length}권 · 단원 ${books.reduce((a, b) => a + b.units.length, 0)} · 파일 ${all.length}개 · ${(bytes / 1024 / 1024).toFixed(0)}MB`);
for (const b of books) console.log(`  ${b.title.padEnd(30)} ${b.units.length}단원 · 누적 ${b.cumulative.length} · ${(b.units.flatMap((u) => u.files).concat(b.cumulative.flatMap((c) => c.files)).reduce((a, f) => a + f.bytes, 0) / 1048576).toFixed(0)}MB`);
console.log(problems.length ? `걸린 곳 ${problems.length}:\n  ${problems.join("\n  ")}` : "걸린 곳 없음");
