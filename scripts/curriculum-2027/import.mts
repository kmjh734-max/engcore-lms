/**
 * 2027 본수업 교재 넣기 — manifest.json(build-manifest.mjs 결과)을 정수학원 교재 목차·단원·자료로 넣고 PDF를 저장소에 올린다.
 * API 없음. 기본은 미리보기(쓰지 않음). 다시 돌려도 같은 파일은 건너뛴다(크기로 비교).
 *
 *   npx tsx --env-file=.env.local scripts/curriculum-2027/import.mts            # 미리보기
 *   npx tsx --env-file=.env.local scripts/curriculum-2027/import.mts --apply    # 넣기
 *   … --apply --only=cheonilmun-intro                                           # 한 권만
 */
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { PDFDocument } from "pdf-lib";

const APPLY = process.argv.includes("--apply");
const ONLY = process.argv.find((a) => a.startsWith("--only="))?.slice(7) ?? null;
/** 다른 목차 파일(서일영어 초등 = seoil-manifest.json, build-seoil-manifest.py 결과) */
const MANIFEST = process.argv.find((a) => a.startsWith("--manifest="))?.slice(11) ?? "manifest.json";
const BUCKET = "textbook-materials";
const ACADEMY_SLUG = "jeongsu";

type MFile = { src: string; kind: string; label: string; answer: boolean; bytes: number };
type MUnit = { code: string; no: number; title: string; detail?: string; files: MFile[]; app?: Record<string, unknown> };
type MBook = { key: string; series: string; title: string; category: string; unitLabel: string; units: MUnit[]; cumulative: { from: number; to: number; files: MFile[] }[] };

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
const manifest = JSON.parse(fs.readFileSync(path.join(here, MANIFEST), "utf8")) as { root: string; sortBase?: number; books: MBook[] };
/** 정답이 한 파일에 붙은 자료 — scan-answers.py 결과 {src: {start: 정답 첫 쪽(1부터), pages}} */
const splitPath = path.join(here, "answer-split.json");
const answerSplit = (fs.existsSync(splitPath) ? JSON.parse(fs.readFileSync(splitPath, "utf8")) : {}) as Record<string, { start: number; pages: number }>;

/** PDF 쪽 [from, to) 만 남긴 새 파일 */
async function slicePdf(buf: Buffer, from: number, to: number): Promise<Uint8Array> {
  const src = await PDFDocument.load(buf, { ignoreEncryption: true });
  const out = await PDFDocument.create();
  const pages = await out.copyPages(src, Array.from({ length: to - from }, (_, i) => from + i));
  pages.forEach((p) => out.addPage(p));
  return out.save();
}

/** 단원 「배우는 내용」 — extract-unit-details.py 결과 {교재 key: {단원 번호: {title, detail}}} */
const detailPath = path.join(here, "unit-details.json");
const unitDetails = (fs.existsSync(detailPath) ? JSON.parse(fs.readFileSync(detailPath, "utf8")) : {}) as Record<string, Record<string, { title: string | null; detail: string }>>;

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });

const { data: academy } = await db.from("academies").select("id").eq("slug", ACADEMY_SLUG).single();
if (!academy) throw new Error("정수학원을 못 찾음");
const academyId = academy.id as string;

/** 「해석 연습지+문제집+정답」 → 「해석 연습지+문제집」 */
const cleanLabel = (label: string) => label.replace(/\+?정답$/, "").trim();
const slug = (s: string) => s.replace(/\s+/g, "").replace(/[^A-Za-z0-9~-]/g, "") || "x";
const unitTitle = (u: MUnit) => (u.title ? `${u.code} ${u.title}` : u.code);
const SUBJECT: Record<string, string> = { 문법: "문법", 구문: "구문", 독해: "독해", 주간지: "주간지", 초등: "초등" };

async function pageCount(abs: string): Promise<number | null> {
  try {
    const doc = await PDFDocument.load(fs.readFileSync(abs), { ignoreEncryption: true, updateMetadata: false });
    return doc.getPageCount();
  } catch {
    return null;
  }
}

let uploaded = 0, skipped = 0, rowsNew = 0, rowsUpd = 0, unitsNew = 0;
const books = manifest.books.filter((b) => !ONLY || b.key === ONLY);

for (const [bi, book] of books.entries()) {
  // ── 교재
  const { data: existing } = await db.from("textbooks").select("id").eq("academy_id", academyId).eq("catalog_key", book.key).maybeSingle();
  let bookId = (existing?.id as string | undefined) ?? null;
  const bookRow = { title: book.title, subject: SUBJECT[book.category] ?? null, series: book.series, category: book.category, unit_label: book.unitLabel, sort_index: (manifest.sortBase ?? 0) + manifest.books.indexOf(book) };
  if (APPLY) {
    if (bookId) await db.from("textbooks").update(bookRow).eq("id", bookId);
    else {
      const { data, error } = await db.from("textbooks").insert({ academy_id: academyId, catalog_key: book.key, ...bookRow }).select("id").single();
      if (error) throw error;
      bookId = data.id as string;
    }
  }

  // ── 단원 (번호로 맞춤 — 이미 있으면 이름만 고침, 일정표가 가리키는 id 는 그대로)
  const unitIdByNo = new Map<number, string>();
  if (bookId) {
    const { data: us } = await db.from("textbook_units").select("id, unit_no").eq("textbook_id", bookId);
    for (const u of us ?? []) if (u.unit_no != null) unitIdByNo.set(Number(u.unit_no), u.id as string);
  }
  for (const [ui, u] of book.units.entries()) {
    const d = unitDetails[book.key]?.[String(u.no)];
    const row = { title: d?.title && !u.title ? `${u.code} ${d.title}` : unitTitle(u), detail: u.detail || d?.detail || null, code: u.code, unit_no: u.no, depth: 0, order_index: ui, parent_id: null, app_link: u.app ?? null };
    const id = unitIdByNo.get(u.no);
    if (!APPLY) { if (!id) unitsNew++; continue; }
    if (id) await db.from("textbook_units").update(row).eq("id", id);
    else {
      const { data, error } = await db.from("textbook_units").insert({ textbook_id: bookId, ...row }).select("id").single();
      if (error) throw error;
      unitIdByNo.set(u.no, data.id as string);
      unitsNew++;
    }
  }

  // ── 자료
  const { data: mats } = bookId ? await db.from("textbook_materials").select("id, source_path, bytes").eq("textbook_id", bookId) : { data: [] };
  const matBySrc = new Map((mats ?? []).map((m) => [m.source_path as string, m]));
  const jobs: { f: MFile; unitNo: number | null; from: number | null; to: number | null; order: number; dir: string }[] = [];
  // 천일문은 「해석 연습지+문제집+정답」 한 파일에 문제지(TB)까지 들어 있다 — 원본 TB·TB 정답은 안 올리고, 정답도 나누지 않는다(선생님 12-14)
  const oneFileBook = book.key.startsWith("cheonilmun-");
  for (const u of book.units) u.files.filter((f) => !(oneFileBook && /문제지\(TB\)/.test(f.src))).forEach((f, i) => jobs.push({ f, unitNo: u.no, from: null, to: null, order: u.no * 10 + i, dir: slug(u.code) }));
  for (const c of book.cumulative) c.files.forEach((f, i) => jobs.push({ f, unitNo: null, from: c.from, to: c.to, order: 9000 + c.from * 10 + i, dir: `cum-${c.from}-${c.to}` }));

  const run = async (j: (typeof jobs)[number]) => {
    const prev = matBySrc.get(j.f.src);
    const storagePath = `${ACADEMY_SLUG}/${book.key}/${j.dir}/${j.f.kind}-${j.order}.pdf`;
    const split = oneFileBook ? undefined : answerSplit[j.f.src];
    const same = prev && Number(prev.bytes) === j.f.bytes && (!split || matBySrc.has(`${j.f.src}#answer`));
    if (!APPLY) { if (same) skipped++; else { uploaded++; prev ? rowsUpd++ : rowsNew++; } return; }
    if (same) { skipped++; return; }
    const abs = path.join(manifest.root, j.f.src);
    const whole = fs.readFileSync(abs);
    const unitId = j.unitNo != null ? unitIdByNo.get(j.unitNo) ?? null : null;
    // 정답이 붙은 파일은 앞쪽(학생용)과 뒤쪽(정답)으로 나눠 두 자료로 올린다 — 학생용 묶음에 정답이 섞이지 않게
    const buf = split ? Buffer.from(await slicePdf(whole, 0, split.start - 1)) : whole;
    if (split) {
      const ans = await slicePdf(whole, split.start - 1, split.pages);
      const ansPath = storagePath.replace(/\.pdf$/, "-answer.pdf");
      const { error: e1 } = await db.storage.from(BUCKET).upload(ansPath, Buffer.from(ans), { contentType: "application/pdf", upsert: true });
      if (e1) throw new Error(`${j.f.src} 정답: ${e1.message}`);
      const { error: e2 } = await db.from("textbook_materials").upsert({
        textbook_id: bookId, unit_id: unitId, unit_from: j.from, unit_to: j.to, kind: "answer", label: `${cleanLabel(j.f.label)} 정답`, is_answer: true,
        storage_path: ansPath, source_path: `${j.f.src}#answer`, bytes: j.f.bytes, page_count: split.pages - split.start + 1, order_index: j.order + 5, updated_at: new Date().toISOString(),
      }, { onConflict: "textbook_id,source_path" });
      if (e2) throw new Error(`${j.f.src} 정답: ${e2.message}`);
    }
    const { error: upErr } = await db.storage.from(BUCKET).upload(storagePath, buf, { contentType: "application/pdf", upsert: true });
    if (upErr) throw new Error(`${j.f.src}: ${upErr.message}`);
    uploaded++;
    const row = {
      textbook_id: bookId, unit_id: unitId, unit_from: j.from, unit_to: j.to,
      kind: j.f.kind, label: split ? cleanLabel(j.f.label) : j.f.label, is_answer: j.f.answer, storage_path: storagePath, source_path: j.f.src,
      bytes: j.f.bytes, page_count: split ? split.start - 1 : await pageCount(abs), order_index: j.order, updated_at: new Date().toISOString(),
    };
    const { error } = await db.from("textbook_materials").upsert(row, { onConflict: "textbook_id,source_path" });
    if (error) throw new Error(`${j.f.src}: ${error.message}`);
    prev ? rowsUpd++ : rowsNew++;
  };
  for (let i = 0; i < jobs.length; i += 4) await Promise.all(jobs.slice(i, i + 4).map(run));
  console.log(`[${bi + 1}/${books.length}] ${book.title} · 단원 ${book.units.length} · 자료 ${jobs.length}`);
}

console.log(`${APPLY ? "넣음" : "미리보기"} — 새 단원 ${unitsNew} · 올림 ${uploaded} · 그대로 ${skipped} · 자료 새로 ${rowsNew} · 고침 ${rowsUpd}`);
