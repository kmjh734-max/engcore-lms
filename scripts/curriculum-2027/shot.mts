/**
 * 학습일정표 × 2027 교재 시안 찍기 — 시험 일정표(2026-12, 박승준)를 넣고 로컬 dev 화면을 찍은 뒤 지운다.
 * 이미 그 달 일정표가 있으면 손대지 않고 멈춘다. API 없음.
 *
 *   npx tsx --env-file=.env.local scripts/curriculum-2027/shot.mts "<출력 폴더>"
 */
import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import puppeteer, { type Page } from "puppeteer-core";
import { monthSessionDates } from "../../src/lib/study-plan/weekday-dates";

const OUT = process.argv[2]!;
fs.mkdirSync(OUT, { recursive: true });
const Y = 2026, M = 12;
const env = process.env as Record<string, string>;
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const ACADEMY = "79ea0a71-d148-46ac-8c8f-a3a3e4961838";

async function cookiesFor(email: string) {
  const { data: link, error } = await db.auth.admin.generateLink({ type: "magiclink", email });
  if (error) throw error;
  const jar = new Map<string, string>();
  const sb = createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    cookies: { getAll: () => [...jar.entries()].map(([name, value]) => ({ name, value })), setAll: (cs) => cs.forEach((c) => jar.set(c.name, c.value)) },
  });
  const u = new URL(link.properties.action_link);
  const { error: e2 } = await sb.auth.verifyOtp({ type: "magiclink", token_hash: (u.searchParams.get("token") ?? u.searchParams.get("token_hash"))! });
  if (e2) throw e2;
  return [...jar.entries()].map(([name, value]) => ({ name, value, domain: "localhost", path: "/" }));
}

const { data: who } = await db.from("profiles").select("email").eq("role", "admin").eq("academy_id", ACADEMY).limit(1).maybeSingle();
const { data: stu } = await db.from("profiles").select("id, email, name").eq("academy_id", ACADEMY).eq("name", "박승준").maybeSingle();
if (!who || !stu) throw new Error("관리자·학생 없음");
const { data: had } = await db.from("study_plans").select("id").eq("student_id", stu.id).eq("year", Y).eq("month", M).maybeSingle();
if (had) throw new Error(`${Y}-${M} 일정표가 이미 있어 멈춤`);

// ── 시험 일정표: 월수금, 문법 문법의 정수 2 · 구문 천일문 입문(1~2주 넣어 둠) · 독해 유형독해 M2-1(비움 → 자동 배치)
const units = async (key: string) => {
  const { data: b } = await db.from("textbooks").select("id").eq("academy_id", ACADEMY).eq("catalog_key", key).single();
  const { data } = await db.from("textbook_units").select("id, title, detail").eq("textbook_id", b!.id).order("order_index");
  return data!;
};
const ge2 = await units("grammar-essence-2");
const cim = await units("cheonilmun-intro");
const dates = monthSessionDates(Y, M, [0, 2, 4]);
const weeks = Object.keys(dates).map(Number).sort((a, b) => a - b);
const { data: plan, error } = await db.from("study_plans").insert({ academy_id: ACADEMY, student_id: stu.id, year: Y, month: M, sessions_per_week: 3, session_dates: dates }).select("id").single();
if (error) throw error;
let g = 0, c = 0;
const entry = (u?: { id: string; title: string; detail?: string | null }, hw = "") => ({ progress: u ? (u.detail ? `${u.title} — ${u.detail}` : u.title) : "", homework: hw, note: "", check: "", ...(u ? { units: [u.id] } : {}) });
const rows = weeks.flatMap((week, wi) => [
  { plan_id: plan.id, week, area: "영단어", textbook: "EngCore 중학필수", order_index: 0, entries: [0, 1, 2].map((i) => ({ progress: `Day ${(wi * 3 + i) * 2 + 1}, ${(wi * 3 + i) * 2 + 2}`, homework: "", note: "", check: "" })) },
  { plan_id: plan.id, week, area: "문법", textbook: "문법의 정수 2", order_index: 1, entries: [0, 1, 2].map(() => (wi < 2 ? entry(ge2[g++], "학습지") : entry())) },
  { plan_id: plan.id, week, area: "구문", textbook: "천일문 입문 개정판", order_index: 2, entries: [0, 1, 2].map(() => (wi < 2 ? entry(cim[c++], "해석 연습지") : entry())) },
  { plan_id: plan.id, week, area: "독해", textbook: "유형독해 M2-1", order_index: 3, entries: [0, 1, 2].map(() => entry()) },
]);
await db.from("study_plan_rows").insert(rows);
console.log("시험 일정표", plan.id, "주차", weeks);

// 배정 시험 대상: 12월 일정표가 없는 다른 학생 한 명(끝나면 그 학생 일정표도 지운다)
const { data: others } = await db.from("profiles").select("id, name").eq("academy_id", ACADEMY).eq("role", "student").not("approved_at", "is", null).neq("id", stu.id).limit(200);
const { data: decPlans } = await db.from("study_plans").select("student_id").eq("year", Y).eq("month", M);
const busy = new Set((decPlans ?? []).map((p) => p.student_id));
const target = (others ?? []).find((o) => !busy.has(o.id) && o.name && !(others ?? []).some((x) => x.id !== o.id && x.name === o.name));
console.log("배정 시험 대상", target?.name);
const shots: string[] = [];
const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1600, height: 1100 });
  await page.setCookie(...(await cookiesFor(who.email!)));
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const click = async (p: Page, text: string, nth = 0) => {
    const ok = await p.evaluate((t, n) => {
      const b = [...document.querySelectorAll("button")].filter((x) => x.textContent?.trim().startsWith(t))[n];
      if (!b) return false;
      b.scrollIntoView({ block: "center" });
      (b as HTMLButtonElement).click();
      return true;
    }, text, nth);
    if (!ok) throw new Error(`단추 없음: ${text}`);
    await wait(1500);
  };
  const shot = async (name: string, sel?: string) => {
    const path = `${OUT}/${name}.png`;
    if (sel) {
      const el = await page.$(sel);
      if (el) await el.screenshot({ path });
      else await page.screenshot({ path });
    } else await page.screenshot({ path });
    shots.push(name);
  };

  await page.goto(`http://localhost:3000/admin/study-plans?student=${stu.id}&year=${Y}&month=${M}`, { waitUntil: "networkidle0", timeout: 300000 });
  await wait(4000);
  // A: 편집 화면 — 2주차 쪽으로
  await page.evaluate(() => {
    const t = [...document.querySelectorAll("span")].find((s) => s.textContent?.includes("누적 1~3"));
    (t ?? document.body).scrollIntoView({ block: "center" });
  });
  await wait(800);
  await shot("A-일정표-편집");
  // B: 교재 고르기
  await click(page, "고르기", 2);
  await shot("B-교재-고르기", '[role="dialog"] > div');
  await page.keyboard.press("Escape");
  await page.evaluate(() => (document.querySelector('[role="dialog"]') as HTMLElement | null)?.click());
  await wait(500);
  // 목차(여러 단원 고르기) — 3주차 구문 첫 칸
  // D: 자료 — 천일문 CH03 칸
  const idx = await page.evaluate(() => {
    const btns = [...document.querySelectorAll("button")].filter((x) => x.textContent?.trim() === "자료");
    return btns.findIndex((b) => b.closest("td")?.textContent?.includes("누적 1~3"));
  });
  await click(page, "자료", Math.max(0, idx));
  await wait(2500);
  await shot("D-자료-뽑기", '[role="dialog"] > div');
  // 자료 PDF 실제로 받아 쪽 수 보기
  const pdf = await page.evaluate(async () => {
    const btn = [...document.querySelectorAll('[role="dialog"] button')].find((b) => b.textContent?.includes("인쇄"));
    const ids = await new Promise<string>((res) => {
      const orig = window.open;
      window.open = ((u: string) => { res(String(u)); window.open = orig; return null; }) as typeof window.open;
      (btn as HTMLButtonElement)?.click();
    });
    const r = await fetch(ids);
    const buf = await r.arrayBuffer();
    return { url: decodeURIComponent(ids), status: r.status, type: r.headers.get("content-type"), bytes: buf.byteLength, pages: (new TextDecoder("latin1").decode(buf).match(/\/Type\s*\/Page[^s]/g) ?? []).length };
  });
  console.log("자료 PDF", pdf);
  await page.evaluate(() => (document.querySelector('[role="dialog"]') as HTMLElement | null)?.click());
  await wait(500);
  // C: 진도 자동 배치
  await click(page, "진도 자동 배치");
  await wait(2500);
  await page.evaluate(() => ([...document.querySelectorAll('[role="dialog"] b')].find((b) => b.textContent === "독해")?.closest("div.rounded-xl") as HTMLElement | undefined)?.click());
  await wait(800);
  await shot("C-진도-자동-배치", '[role="dialog"] > div');
  await click(page, "빈칸 채우기");
  await wait(800);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight * 0.55));
  await wait(600);
  await shot("A2-자동-배치-뒤");
  // 목차 고르기 창
  const mi = await page.evaluate(() => [...document.querySelectorAll("button")].filter((x) => x.textContent?.trim() === "목차").length);
  await click(page, "목차", Math.min(mi - 1, 7));
  await shot("A3-단원-고르기", '[role="dialog"] > div');
  await page.evaluate(() => (document.querySelector('[role="dialog"]') as HTMLElement | null)?.click());
  await wait(500);
  // E: 이번 주 프린트 (2주차)
  await click(page, "이번 주 프린트");
  await page.select('[role="dialog"] select', String(weeks[1]));
  await wait(3000);
  await shot("E-이번-주-프린트", '[role="dialog"] > div');
  await page.evaluate(() => (document.querySelector('[role="dialog"]') as HTMLElement | null)?.click());

  // 다른 학생에게도 배정
  if (target) {
    await click(page, "다른 학생에게도 배정");
    await wait(3000);
    await page.type('[role="dialog"] input[placeholder^="이름"]', target.name);
    await wait(600);
    await page.evaluate((n) => ([...document.querySelectorAll('[role="dialog"] button')].find((b) => b.textContent?.includes(n)) as HTMLButtonElement | undefined)?.click(), target.name);
    await wait(400);
    await shot("H-다른-학생에게-배정", '[role="dialog"] > div');
    await page.evaluate(() => ([...document.querySelectorAll('[role="dialog"] button')].find((b) => b.textContent?.includes("명에게 배정")) as HTMLButtonElement | undefined)?.click());
    await wait(8000);
    console.log("배정 결과:", await page.evaluate(() => document.querySelector('[role="dialog"] p.text-sm')?.textContent));
    const { data: tp } = await db.from("study_plans").select("id").eq("student_id", target.id).eq("year", Y).eq("month", M).maybeSingle();
    const { data: tr } = tp ? await db.from("study_plan_rows").select("week, area, textbook, entries").eq("plan_id", tp.id).order("week") : { data: [] };
    for (const r of (tr ?? []).filter((x) => ["문법", "구문"].includes(x.area)).slice(0, 4)) console.log(" ", r.week, r.area, r.textbook, (r.entries as { progress: string; units?: string[] }[]).map((e) => `${e.progress.slice(0, 14)}${e.units ? "◆" : ""}`).join(" | "));
    await page.evaluate(() => (document.querySelector('[role="dialog"]') as HTMLElement | null)?.click());
  }

  // F: 교재 목차
  await page.goto("http://localhost:3000/admin/textbooks", { waitUntil: "networkidle0", timeout: 300000 });
  await wait(2000);
  await page.evaluate(() => ([...document.querySelectorAll("td")].find((t) => t.textContent === "천일문 입문 개정판") as HTMLElement | undefined)?.click());
  await wait(600);
  await shot("F-교재-목차");

  // 학생 화면 (저장 안 한 자동 배치는 안 보임 — 넣어 둔 1~2주만)
  if (stu.email) {
    const ctx = await browser.createBrowserContext();
    const sp = await ctx.newPage();
    await sp.setViewport({ width: 1300, height: 900 });
    await sp.setCookie(...(await cookiesFor(stu.email)));
    await sp.goto(`http://localhost:3000/student/plan?year=${Y}&month=${M}`, { waitUntil: "networkidle0", timeout: 300000 });
    await wait(1500);
    await sp.screenshot({ path: `${OUT}/G-학생-교재-진도.png` });
    shots.push("G-학생-교재-진도");
  }
} finally {
  await browser.close();
  await db.from("study_plans").delete().eq("id", plan.id);
  if (target) {
    const { data: tp } = await db.from("study_plans").select("id").eq("student_id", target.id).eq("year", Y).eq("month", M).maybeSingle();
    if (tp) { await db.from("study_plans").delete().eq("id", tp.id); console.log("배정 시험 일정표 지움", target.name); }
  }
  console.log("시험 일정표 지움", plan.id, "찍은 것", shots.join(", "));
}
