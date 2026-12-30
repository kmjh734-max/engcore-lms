import { createAdminClient } from "@/lib/supabase/admin";
import { alertText, fillNotice, MAX_BYTES, receiptText, SMS_SUBJECT, smsBytes } from "./sms-text";
import { SEASON, type PickedProgram, type SignupInput } from "./types";

/** 서버 전용. 특강 문자를 보내고 기록을 남긴다. */

type Row = { signup_id: string | null; student_id: string | null; kind: "receipt" | "alert" | "notice"; phone: string; body: string };

/** 대기열에 쌓는다. 실제로 보내는 것은 학원 컴퓨터(scripts/sms-worker)다. */
async function enqueue(academyId: string, rows: Row[], ad = false): Promise<void> {
  const { error } = await createAdminClient()
    .from("special_sms_logs")
    .insert(rows.map((r) => ({ ...r, academy_id: academyId, season: SEASON, ok: false, state: "wait", ad, subject: smsBytes(r.body) > 90 ? SMS_SUBJECT : "" })));
  if (error) throw new Error(error.message);
}

export type SmsWorker = { last_seen: string; alert_to: string; balance: number | null; problem: string; on: boolean };

/** 보내는 컴퓨터의 상태. 아직 설치 전이면 null */
export async function loadWorker(academyId: string): Promise<SmsWorker | null> {
  const { data, error } = await createAdminClient().from("special_sms_worker").select("last_seen, alert_to, balance, problem").eq("academy_id", academyId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return { ...data, balance: data.balance === null ? null : Number(data.balance), on: Date.now() - Date.parse(data.last_seen) < 180_000 };
}

/** 아직 나가지 않은 문자를 모두 취소한다. */
export async function cancelWaiting(academyId: string): Promise<number> {
  const { data, error } = await createAdminClient().from("special_sms_logs").update({ state: "done", error: "취소함" }).eq("academy_id", academyId).eq("state", "wait").select("id");
  if (error) throw new Error(error.message);
  return data?.length ?? 0;
}

/** 신청 직후 학부모께 접수 안내, 원장님께 알림. 던지지 않는다. 누구나 부를 수 있는 신청이라 번호·하루 횟수를 막는다. */
export async function sendSignupSms(academyId: string, signupId: string, input: SignupInput): Promise<void> {
  try {
    const worker = await loadWorker(academyId);
    if (!worker) return;
    const admin = createAdminClient();
    const day = new Date(Date.now() - 86_400_000).toISOString();
    const count = () => admin.from("special_sms_logs").select("id", { count: "exact", head: true }).eq("academy_id", academyId).gte("created_at", day);
    const [mine, receipts, alerts] = await Promise.all([count().eq("kind", "receipt").eq("phone", input.parentPhone), count().eq("kind", "receipt"), count().eq("kind", "alert")]);
    const rows: Row[] = [];
    if ((mine.count ?? 0) < 2 && (receipts.count ?? 0) < 100)
      rows.push({ signup_id: signupId, student_id: null, kind: "receipt", phone: input.parentPhone, body: receiptText(input.name, input.grade, input.programs) });
    const boss = worker.alert_to;
    if (boss && (alerts.count ?? 0) < 100)
      rows.push({ signup_id: signupId, student_id: null, kind: "alert", phone: boss, body: alertText(input.name, input.grade, input.parentPhone, input.programs) });
    if (rows.length) await enqueue(academyId, rows);
  } catch (e) {
    console.error("[special-sms]", e instanceof Error ? e.message : e);
  }
}

export type NoticeInput = { source: "signup" | "student"; ids: string[]; to: "parent" | "student"; text: string; ad: boolean; optOut: string };

/** 관리 화면에서 고른 사람에게 보낸다. 번호는 화면에서 받지 않고 서버가 다시 찾는다. */
export async function sendNotice(academyId: string, input: NoticeInput): Promise<{ queued: number; noPhone: number }> {
  if (!(await loadWorker(academyId))) throw new Error("문자 설정이 아직 없습니다.");
  const ids = [...new Set(input.ids)].slice(0, 300);
  if (!ids.length) throw new Error("받을 사람을 골라 주세요.");
  if (!input.text.trim()) throw new Error("보낼 내용을 적어 주세요.");
  if (input.ad) {
    if (input.optOut.trim() && !/^080-?\d{3,4}-?\d{4}$/.test(input.optOut.trim())) throw new Error("080 번호를 확인해 주세요. 없으면 비워 두세요.");
    const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Seoul", hour: "2-digit", hour12: false }).format(new Date()));
    if (hour >= 21 || hour < 8) throw new Error("광고 문자는 밤 9시부터 아침 8시까지 보낼 수 없습니다.");
  }
  const admin = createAdminClient();
  type Person = { id: string; name: string; parent: string; student: string; programs: PickedProgram[] };
  let people: Person[];
  if (input.source === "signup") {
    const { data, error } = await admin.from("special_signups").select("id, student_name, parent_phone, student_phone, programs").eq("academy_id", academyId).eq("season", SEASON).in("id", ids);
    if (error) throw new Error(error.message);
    people = (data ?? []).map((r) => ({ id: r.id, name: r.student_name, parent: r.parent_phone, student: r.student_phone, programs: r.programs as PickedProgram[] }));
  } else {
    if (input.text.includes("{참가비}")) throw new Error("{참가비}는 특강을 신청한 학생에게만 쓸 수 있습니다.");
    const { data, error } = await admin.from("profiles").select("id, name, phone, parent_phone").eq("academy_id", academyId).eq("role", "student").eq("is_active", true).in("id", ids);
    if (error) throw new Error(error.message);
    people = (data ?? []).map((r) => ({ id: r.id, name: r.name, parent: r.parent_phone ?? "", student: r.phone ?? "", programs: [] }));
  }
  const rows = new Map<string, Row>();
  let noPhone = 0;
  for (const p of people) {
    const phone = input.to === "parent" ? p.parent : p.student;
    if (!/^01\d{8,9}$/.test(phone.replace(/\D/g, ""))) {
      noPhone++;
      continue;
    }
    const body = fillNotice(input.text, p.name, p.programs, { on: input.ad, optOut: input.optOut.trim() });
    if (smsBytes(body) > MAX_BYTES) throw new Error("문자가 너무 깁니다. 줄여 주세요.");
    // 같은 번호로 똑같은 글은 한 번만
    rows.set(`${phone.replace(/\D/g, "")}|${body}`, { signup_id: input.source === "signup" ? p.id : null, student_id: input.source === "student" ? p.id : null, kind: "notice", phone, body });
  }
  // 방금 같은 글을 받은 번호는 뺀다(두 번 누름·새로고침)
  const { data: just } = await admin.from("special_sms_logs").select("phone, body").eq("academy_id", academyId).or("ok.eq.true,state.neq.done").gte("created_at", new Date(Date.now() - 600_000).toISOString()).limit(1000);
  for (const j of just ?? []) rows.delete(`${String(j.phone).replace(/\D/g, "")}|${j.body}`);
  if (!rows.size) throw new Error(noPhone ? "보낼 수 있는 번호가 없습니다." : "10분 안에 같은 문자를 이미 보냈습니다.");
  await enqueue(academyId, [...rows.values()], input.ad);
  return { queued: rows.size, noPhone };
}

export type SmsLog = { id: string; kind: string; phone: string; body: string; ok: boolean; state: string; error: string; created_at: string };

export async function listSmsLogs(academyId: string): Promise<SmsLog[]> {
  const { data, error } = await createAdminClient().from("special_sms_logs").select("id, kind, phone, body, ok, state, error, created_at").eq("academy_id", academyId).eq("season", SEASON).order("created_at", { ascending: false }).limit(50);
  if (error) throw new Error(error.message);
  return (data ?? []) as SmsLog[];
}
