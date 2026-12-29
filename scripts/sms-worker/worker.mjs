// 특강 문자 보내기: 대기열(special_sms_logs)을 20초마다 보고 솔라피로 보낸다. 학원 컴퓨터에서 run.ps1 이 켠다.
// 솔라피가 해외 서버 발송을 막아(2026-12-14) 국내 컴퓨터에서 보내야 한다. --once 는 한 번만 돌고 끝.
import { createHmac, randomBytes } from "node:crypto";
import fs from "node:fs";

const env = { ...process.env };
for (const l of fs.readFileSync(env.ENGCORE_ENV ?? "C:/video-app/.env.local", "utf8").split(/\r?\n/)) {
  const m = l.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m) env[m[1]] ??= m[2].trim().replace(/^["']|["']$/g, "");
}
const { SOLAPI_API_KEY: KEY, SOLAPI_API_SECRET: SECRET, SOLAPI_SENDER: FROM, SMS_ACADEMY: ACADEMY } = env;
const DB = `${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1`;
const SOLAPI = env.SOLAPI_BASE ?? "https://api.solapi.com";
if (!KEY || !SECRET || !FROM || !ACADEMY) throw new Error("설정이 빠졌습니다.");
const log = (m) => console.log(new Date().toLocaleString("sv-SE", { timeZone: "Asia/Seoul" }), m);

async function db(path, method = "GET", body, prefer = "return=representation") {
  const r = await fetch(`${DB}/${path}`, {
    method,
    headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, "Content-Type": "application/json", Prefer: prefer },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  if (!r.ok) throw new Error(`DB ${r.status} ${(await r.text()).slice(0, 200)}`);
  const t = await r.text();
  return t ? JSON.parse(t) : [];
}

async function solapi(path, body) {
  const date = new Date().toISOString();
  const salt = randomBytes(16).toString("hex");
  const signature = createHmac("sha256", SECRET).update(date + salt).digest("hex");
  const r = await fetch(SOLAPI + path, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json", Authorization: `HMAC-SHA256 apiKey=${KEY}, date=${date}, salt=${salt}, signature=${signature}` },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(data.errorMessage ?? `솔라피 응답 ${r.status}`), { status: r.status });
  return data;
}

let problem = "";
let balance = null;
let balanceAt = 0;
let holdUntil = 0;
const mine = `academy_id=eq.${ACADEMY}`;
const finish = (ids, row) => db(`special_sms_logs?id=in.(${ids})`, "PATCH", { state: "done", ...row }, "return=minimal");

export async function tick(now = new Date()) {
  const ago = (ms) => encodeURIComponent(new Date(now - ms).toISOString());
  // 보내다 꺼진 것은 나갔는지 알 수 없으니 다시 보내지 않는다
  await db(`special_sms_logs?${mine}&state=eq.sending&sent_at=lt.${ago(300_000)}`, "PATCH", { state: "done", error: "보냈는지 확인 필요(컴퓨터가 꺼짐)" }, "return=minimal");
  await db(`special_sms_logs?${mine}&state=eq.wait&created_at=lt.${ago(3 * 86_400_000)}`, "PATCH", { state: "done", error: "사흘 동안 보내지 못함" }, "return=minimal");

  if (now >= holdUntil) {
    const hour = (now.getUTCHours() + 9) % 24;
    const night = hour >= 21 || hour < 8;
    const waiting = await db(`special_sms_logs?${mine}&state=eq.wait&order=created_at&limit=100&select=id,kind,ad,created_at`);
    // 밤에는 광고를 보내지 않고, 밀린 문자도 아침까지 둔다. 방금 신청한 접수 안내와 원장님 알림은 바로 보낸다.
    const ids = waiting.filter((r) => !night || r.kind === "alert" || (!r.ad && now - Date.parse(r.created_at) < 600_000)).map((r) => r.id);
    // state=wait 인 줄만 바뀌므로 그 사이 취소한 문자는 나가지 않는다
    const rows = ids.length ? await db(`special_sms_logs?id=in.(${ids})&state=eq.wait`, "PATCH", { state: "sending", sent_at: now.toISOString() }) : [];
    if (rows.length) {
      const all = rows.map((r) => r.id);
      try {
        const out = await solapi("/messages/v4/send-many/detail", {
          messages: rows.map((r) => ({ to: r.phone.replace(/\D/g, ""), from: FROM.replace(/\D/g, ""), text: r.body, ...(r.subject ? { subject: r.subject } : {}), customFields: { id: r.id } })),
          allowDuplicates: true,
        });
        const bad = new Map((out.failedMessageList ?? []).map((f) => [f.customFields?.id, f.statusMessage || "접수되지 않았습니다."]));
        const good = all.filter((id) => !bad.has(id));
        if (good.length) await finish(good, { ok: true, error: "" });
        for (const [id, error] of bad) if (id) await finish([id], { ok: false, error });
        problem = "";
        balanceAt = 0;
        log(`보냄 ${good.length} · 실패 ${bad.size}`);
      } catch (e) {
        const code = e.cause?.code;
        const never = ["ENOTFOUND", "EAI_AGAIN", "ECONNREFUSED"].includes(code);
        if ([401, 402, 403, 429].includes(e.status) || never) {
          // 솔라피가 통째로 거절했으니 나가지 않았다. 대기열로 돌리고 5분 뒤 다시
          await db(`special_sms_logs?id=in.(${all})&state=eq.sending`, "PATCH", { state: "wait", sent_at: null }, "return=minimal");
          problem = never ? "발송 컴퓨터의 인터넷 연결을 확인해 주세요." : `솔라피가 보내기를 막았습니다: ${e.message}`;
          holdUntil = +now + 300_000;
        } else if (e.status) await finish(all, { ok: false, error: e.message });
        else await finish(all, { ok: false, error: "보냈는지 확인 필요(응답 없음)" });
        log(`실패 ${rows.length}통: ${e.status ?? code ?? ""} ${e.message}`);
      }
    }
  }
  if (now - balanceAt > 600_000) {
    balanceAt = +now;
    try {
      const b = await solapi("/cash/v1/balance");
      balance = Number(b.balance ?? 0) + Number(b.point ?? 0);
    } catch (e) {
      balance = null;
      log(`잔액 조회 실패: ${e.status ?? ""} ${e.message}`);
    }
  }
  await db("special_sms_worker?on_conflict=academy_id", "POST", { academy_id: ACADEMY, last_seen: now.toISOString(), alert_to: FROM, balance, problem }, "resolution=merge-duplicates,return=minimal");
}

const once = process.argv.includes("--once");
if (!env.SMS_TEST) {
  log("시작");
  do {
    try {
      await tick();
    } catch (e) {
      log(`오류: ${e.message}`);
      if (once) process.exitCode = 1;
    }
    if (!once) await new Promise((r) => setTimeout(r, 20_000));
  } while (!once);
}
