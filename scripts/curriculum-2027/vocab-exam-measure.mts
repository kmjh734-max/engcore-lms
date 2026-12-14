/**
 * 단어 시험지 단 수별 측정 — 로컬 /admin/vocab/print(mode=exam)를 열어 쪽마다 문항 수·글자 크기를 재고 첫 쪽을 찍는다.
 * 읽기만. 정수학원 단어장 중 낱말이 많은 것 몇 개를 묶어 쓴다.
 *   npx tsx --env-file=.env.local scripts/curriculum-2027/vocab-exam-measure.mts "<출력 폴더>" [접두어]
 */
import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import puppeteer from "puppeteer-core";

const OUT = process.argv[2]!;
const PREFIX = process.argv[3] ?? "before";
fs.mkdirSync(OUT, { recursive: true });
const env = process.env as Record<string, string>;
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const ACADEMY = "79ea0a71-d148-46ac-8c8f-a3a3e4961838";

async function cookiesFor(email: string) {
  const { data: link, error } = await db.auth.admin.generateLink({ type: "magiclink", email });
  if (error) throw error;
  const jar = new Map<string, string>();
  const sb = createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => [...jar.entries()].map(([name, value]) => ({ name, value })),
      setAll: (cs) => cs.forEach((c) => jar.set(c.name, c.value)),
    },
  });
  const u = new URL(link.properties.action_link);
  const { error: e2 } = await sb.auth.verifyOtp({
    type: "magiclink",
    token_hash: (u.searchParams.get("token") ?? u.searchParams.get("token_hash"))!,
  });
  if (e2) throw e2;
  return [...jar.entries()].map(([name, value]) => ({ name, value, domain: "localhost", path: "/" }));
}

const { data: who } = await db.from("profiles").select("email").eq("role", "admin").eq("academy_id", ACADEMY).limit(1).maybeSingle();
// 중학필수 Day 세트 넷(약 120낱말)
const { data: sets } = await db
  .from("vocab_sets")
  .select("id, title")
  .eq("academy_id", ACADEMY)
  .ilike("title", "%중학필수 Day%")
  .order("title")
  .limit(4);
if (!who || !sets?.length) throw new Error("관리자·단어장 없음");
console.log("세트", sets.map((s) => s.title).join(" / "));
const setIds = sets.map((s) => s.id).join(",");

const CASES: { name: string; q: Record<string, string> }[] = [
  { name: "2단-뜻쓰기60", q: { meaning_sa: "60" } },
  { name: "2단-단어쓰기60", q: { word_sa: "60" } },
  { name: "2단-객관식40", q: { meaning_mc: "40" } },
  { name: "3단-뜻쓰기90", q: { meaning_sa: "90", exam_cols: "3" } },
  { name: "3단-객관식60", q: { meaning_mc: "60", exam_cols: "3" } },
  { name: "1단-뜻쓰기30", q: { meaning_sa: "30", exam_cols: "1" } },
];

const browser = await puppeteer.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1400, height: 1800 });
  await page.setCookie(...(await cookiesFor(who.email!)));
  for (const c of CASES) {
    const params = new URLSearchParams({ sets: setIds, mode: "exam", exam_shuffle: "0", ...c.q });
    await page.goto(`http://localhost:3000/admin/vocab/print?${params}`, { waitUntil: "networkidle2", timeout: 240000 });
    await new Promise((r) => setTimeout(r, 2500));
    const info = await page.evaluate(`(() => {
      const pages = [...document.querySelectorAll(".vocab-print-page--exam-sheet")];
      const px = (el) => (el ? getComputedStyle(el).fontSize : "-");
      const p = pages[0];
      const list = p ? p.querySelector(".vocab-exam-list--basic") : null;
      let slack = null;
      if (p && list) {
        const r = p.getBoundingClientRect();
        const cs = getComputedStyle(p);
        slack = Math.round(r.bottom - parseFloat(cs.paddingBottom) - list.getBoundingClientRect().bottom);
      }
      return {
        perPage: pages.map((q) => q.querySelectorAll(".vocab-exam-list--basic .vocab-exam-row").length),
        prompt: px(document.querySelector(".vocab-exam-list--basic .vocab-exam-prompt")),
        choice: px(document.querySelector(".vocab-exam-list--basic .vocab-exam-choices li")),
        no: px(document.querySelector(".vocab-exam-list--basic .vocab-exam-q-no")),
        name: px(document.querySelector(".vd-field--name")),
        slack,
      };
    })()`);
    console.log(c.name, JSON.stringify(info));
    // 실제 인쇄(PDF) 쪽 수 = 화면 쪽 수인지(넘침·빈 쪽 없는지)
    const screenPages = await page.$$eval(".vocab-print-page", (xs) => xs.filter((x) => (x as HTMLElement).offsetParent !== null && !x.closest("[aria-hidden]")).length);
    await page.emulateMediaType("print");
    const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
    await page.emulateMediaType("screen");
    const { PDFDocument } = await import("pdf-lib");
    const pdfPages = (await PDFDocument.load(pdf)).getPageCount();
    console.log("   화면 쪽", screenPages, "PDF 쪽", pdfPages, screenPages === pdfPages ? "OK" : "다름!");
    const first = await page.$(".vocab-print-page--exam-sheet");
    if (first) await first.screenshot({ path: `${OUT}/${PREFIX}-${c.name}.png` });
  }
} finally {
  await browser.close();
}
