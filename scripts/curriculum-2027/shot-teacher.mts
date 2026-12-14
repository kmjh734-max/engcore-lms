/**
 * 정수학원 선생님 계정 화면 찍기(학원 학생 전부·반에 담당 선생님·학습일정표) — 읽기만, 아무것도 만들지 않음.
 *   npx tsx --env-file=.env.local scripts/curriculum-2027/shot-teacher.mts "<출력 폴더>"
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

const { data: teachers } = await db
  .from("profiles")
  .select("id, name, email")
  .eq("academy_id", ACADEMY)
  .eq("role", "teacher")
  .eq("is_active", true);
const { data: classes } = await db.from("classes").select("teacher_id").eq("academy_id", ACADEMY);
const owned = new Set((classes ?? []).map((c) => c.teacher_id));
const t = (teachers ?? []).find((x) => owned.has(x.id) && x.email) ?? (teachers ?? []).find((x) => x.email);
if (!t) throw new Error("선생님 계정 없음");
console.log("선생님", t.name);

const browser = await puppeteer.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 950 });
await page.setCookie(...(await cookiesFor(t.email!)));
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const go = async (p: string) => {
  await page.goto(`http://localhost:3000${p}`, { waitUntil: "networkidle2", timeout: 180000 });
  await wait(800);
};

await go("/teacher/students");
await page.screenshot({ path: `${OUT}/T1-선생님-학생관리.png` });
for (const b of await page.$$("button")) {
  if ((await b.evaluate((e) => e.textContent ?? "")).includes("학생 등록")) {
    await b.click();
    break;
  }
}
await wait(800);
await page.screenshot({ path: `${OUT}/T2-선생님-학생등록-반.png` });
await go("/teacher/classes");
await page.screenshot({ path: `${OUT}/T3-선생님-반관리.png` });
await go("/teacher/study-plans");
await page.screenshot({ path: `${OUT}/T4-선생님-학습일정표.png` });
await go("/teacher/textbooks");
await page.screenshot({ path: `${OUT}/T5-선생님-교재목차.png` });
const nav = await page.$$eval("nav a, aside a", (as) => as.map((a) => a.textContent?.trim()).filter(Boolean));
console.log("메뉴", nav.join(" | "));
await browser.close();
