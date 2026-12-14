/**
 * 학습일정표 영역 칸·고르기 확인 — 박승준 2026-12 시험 일정표를 잠깐 만들고, 로컬 화면에서
 * ① 영역 이름 치기 ② 고르기로 독해 책 고르면 영역이 「독해」로 바뀌는지 본 뒤 지운다. 그 달 일정표가 있으면 멈춤.
 *   npx tsx --env-file=.env.local scripts/curriculum-2027/test-area-pick.mts "<출력 폴더>"
 */
import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import puppeteer from "puppeteer-core";

const OUT = process.argv[2]!;
fs.mkdirSync(OUT, { recursive: true });
const env = process.env as Record<string, string>;
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const ACADEMY = "79ea0a71-d148-46ac-8c8f-a3a3e4961838";
const Y = 2026, M = 12;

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
const { data: stu } = await db.from("profiles").select("id").eq("academy_id", ACADEMY).eq("name", "박승준").maybeSingle();
if (!who || !stu) throw new Error("관리자·학생 없음");
const { data: had } = await db.from("study_plans").select("id").eq("student_id", stu.id).eq("year", Y).eq("month", M).maybeSingle();
if (had) throw new Error("그 달 일정표가 이미 있어 멈춤");
const { data: plan, error } = await db
  .from("study_plans")
  .insert({ academy_id: ACADEMY, student_id: stu.id, year: Y, month: M, sessions_per_week: 3, session_dates: {} })
  .select("id")
  .single();
if (error) throw error;
const empty = () => ({ progress: "", homework: "", note: "", check: "" });
await db.from("study_plan_rows").insert([
  { plan_id: plan.id, week: 1, area: "문법", textbook: "", order_index: 0, entries: [empty(), empty(), empty()] },
  { plan_id: plan.id, week: 1, area: "새 영역 2", textbook: "", order_index: 1, entries: [empty(), empty(), empty()] },
]);

const browser = await puppeteer.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 950 });
  await page.setCookie(...(await cookiesFor(who.email!)));
  await page.goto(`http://localhost:3000/admin/study-plans?student=${stu.id}&year=${Y}&month=${M}`, { waitUntil: "networkidle2", timeout: 180000 });
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  await wait(1000);
  const areaVals = () => page.$$eval("tbody td:nth-child(2) input", (xs) => xs.map((x) => (x as HTMLInputElement).value));
  console.log("처음 영역", await areaVals());
  // ① 첫 영역 칸에 한글 입력기처럼(조합 중 글자 → 확정) 치기
  const inputs = await page.$$("tbody td:nth-child(2) input");
  await inputs[0]!.click({ clickCount: 3 });
  const cdp = await page.createCDPSession();
  const steps: { comp?: string; commit?: string }[] = [
    { comp: "ㄷ" }, { comp: "도" }, { comp: "독" }, { commit: "독", comp: "ㅎ" }, { comp: "해" }, { commit: "해" },
  ];
  for (const st of steps) {
    if (st.commit) await cdp.send("Input.insertText", { text: st.commit });
    if (st.comp) await cdp.send("Input.imeSetComposition", { text: st.comp, selectionStart: 1, selectionEnd: 1 });
    await wait(80);
    const v = await page.evaluate("document.activeElement && document.activeElement.tagName === 'INPUT' ? document.activeElement.value : '포커스 없음'");
    console.log("  조합", JSON.stringify(st), "→ 칸", v);
  }
  await page.keyboard.type(" 심화", { delay: 40 });
  const focused = await page.evaluate(() => (document.activeElement as HTMLInputElement | null)?.value ?? null);
  console.log("치는 중 칸 값", focused);
  await page.keyboard.press("Enter");
  await wait(300);
  console.log("Enter 뒤 영역", await areaVals());
  // ② 둘째 줄 「고르기」 → 독해 → 유형독해 M2-1
  const pickBtns = await page.$$("tbody button[title='교재 고르기']");
  await pickBtns[1]!.click();
  await wait(500);
  await page.screenshot({ path: `${OUT}/P1-고르기-열림.png` });
  const clickText = async (sel: string, text: string) => {
    for (const b of await page.$$(sel)) if ((await b.evaluate((e) => e.textContent ?? "")).trim().startsWith(text)) { await b.click(); return true; }
    return false;
  };
  await clickText("[role=dialog] button", "독해");
  await wait(200);
  await clickText("[role=dialog] button", "M2-1");
  await wait(200);
  await clickText("[role=dialog] button", "유형독해 M2-1 고르기");
  await wait(500);
  console.log("고른 뒤 영역", await areaVals());
  const books = await page.$$eval("tbody td:nth-child(3) input", (xs) => xs.map((x) => (x as HTMLInputElement).value));
  console.log("교재", books);
  // ③ 다시 고르기 → 문법의 정수 2
  const again = await page.$$("tbody button[title='교재 고르기']");
  await again[1]!.click();
  await wait(500);
  await clickText("[role=dialog] button", "문법");
  await wait(200);
  await clickText("[role=dialog] button", "2");
  await wait(200);
  const opened = await page.$("[role=dialog]");
  console.log("다시 열림", Boolean(opened));
  await page.screenshot({ path: `${OUT}/P2-다시-고르기.png` });
} finally {
  await browser.close();
  await db.from("study_plans").delete().eq("id", plan.id);
  console.log("시험 일정표 지움");
}
