"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireSignupStaff } from "@/lib/special-signup/access";
import { loadSettings } from "@/lib/special-signup/server";
import { assignWordBook, findStudent, syncWordBook } from "@/lib/special-signup/word-assign";
import { cancelWaiting, sendNotice, type NoticeInput } from "@/lib/special-signup/sms";
import type { PlanNote, PlanProgram } from "@/lib/special-signup/plan";
import { savePlanDay, savePlanNotes } from "@/lib/special-signup/plan-server";
import { wordBook } from "@/lib/special-signup/word-plan";
import { checkSignup, PROGRAMS, SEASON, STATUSES } from "@/lib/special-signup/types";

type Result = { ok: true } | { ok: false; error: string };

/** 권한을 확인하고, 고치는 줄이 그 학원 것인지 academy_id 로 다시 묶는다. */
async function run(work: (academyId: string) => PromiseLike<{ error: { message: string } | null }>): Promise<Result> {
  try {
    const { error } = await work((await requireSignupStaff()).academyId);
    if (error) throw new Error(error.message);
    revalidatePath("/admin/marketing/special-signups");
    revalidatePath("/admin/special-plans");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export async function updateSignupAction(id: string, patch: { status?: string; staffMemo?: string }): Promise<Result> {
  const row: Record<string, string> = { updated_at: new Date().toISOString() };
  if (patch.status !== undefined) {
    if (!STATUSES.some((s) => s.value === patch.status)) return { ok: false, error: "모르는 상태입니다." };
    row.status = patch.status;
  }
  if (patch.staffMemo !== undefined) row.staff_memo = String(patch.staffMemo).slice(0, 500);
  if (row.status) return change(id, row);
  return run((academyId) => createAdminClient().from("special_signups").update(row).eq("id", id).eq("academy_id", academyId));
}

const WORD_COLS = "id, student_name, parent_phone, student_phone, programs, status, word_student_id, word_book";

/** 신청 줄을 바꾸고 단어책 배정도 맞춘다. patch 가 null 이면 지운다. */
async function change(id: string, patch: Record<string, unknown> | null): Promise<Result> {
  return run(async (academyId) => {
    const admin = createAdminClient();
    const { data: prev, error } = await admin.from("special_signups").select(WORD_COLS).eq("id", id).eq("academy_id", academyId).maybeSingle();
    if (error || !prev) return { error: { message: error?.message ?? "신청을 찾지 못했습니다." } };
    if (!patch) {
      await syncWordBook(academyId, prev, null);
      return admin.from("special_signups").delete().eq("id", id).eq("academy_id", academyId);
    }
    const { data: next, error: bad } = await admin.from("special_signups").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id).eq("academy_id", academyId).select(WORD_COLS).single();
    if (bad) return { error: bad };
    await syncWordBook(academyId, prev, next);
    // 이름을 고쳤으면 학습일정표가 이어질 학생도 다시 찾는다
    if (next.student_name !== prev.student_name) {
      const studentId = await findStudent(academyId, { name: next.student_name, parentPhone: next.parent_phone, studentPhone: next.student_phone });
      return admin.from("special_signups").update({ student_id: studentId }).eq("id", id);
    }
    return { error: null };
  });
}

/** 신청 내용 고치기. 확인 규칙은 신청 화면과 같다. */
export async function editSignupAction(id: string, raw: Record<string, unknown>): Promise<Result> {
  const got = checkSignup({ ...raw, agree: true });
  if (!got.ok) return { ok: false, error: got.message };
  const v = got.value;
  return change(id, { student_name: v.name, school: v.school, grade: v.grade, student_phone: v.studentPhone, parent_phone: v.parentPhone, programs: v.programs, memo: v.memo });
}

/** 단어특강 책을 고른 학생에게 배정하고, 신청 줄에 남긴다. 다른 단어특강 책은 이 책으로 바뀐다. */
export async function assignWordAction(id: string, studentId: string, book: string): Promise<Result> {
  if (!wordBook(book)) return { ok: false, error: "단어책을 골라 주세요." };
  return run(async (academyId) => {
    const admin = createAdminClient();
    const { data: row } = await admin.from("special_signups").select("id").eq("id", id).eq("academy_id", academyId).maybeSingle();
    if (!row) return { error: { message: "신청을 찾지 못했습니다." } };
    const bad = await assignWordBook(academyId, studentId, book, true);
    if (bad) return { error: { message: bad } };
    return admin
      .from("special_signups")
      .update({ student_id: studentId, word_student_id: studentId, word_book: book, word_note: "", updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("academy_id", academyId);
  });
}

export async function sendNoticeAction(input: NoticeInput): Promise<{ ok: true; queued: number; noPhone: number } | { ok: false; error: string }> {
  try {
    const { academyId } = await requireSignupStaff();
    const r = await sendNotice(academyId, input);
    revalidatePath("/admin/marketing/special-signups");
    return { ok: true, ...r };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/** 특강 학습일정표에 적은 것 저장 */
export async function savePlanAction(signupId: string, program: PlanProgram, notes: Record<string, PlanNote>): Promise<Result> {
  if (program !== "winter" && program !== "word") return { ok: false, error: "모르는 특강입니다." };
  return run(async (academyId) => {
    await savePlanNotes(academyId, signupId, program, notes);
    return { error: null };
  });
}

/** 특강 일정표 하루치(학생 여럿) 저장 */
export async function savePlanDayAction(program: PlanProgram, date: string, notes: Record<string, PlanNote>): Promise<Result> {
  if (program !== "winter" && program !== "word") return { ok: false, error: "모르는 특강입니다." };
  return run(async (academyId) => {
    await savePlanDay(academyId, program, date, notes);
    return { error: null };
  });
}

/** 신청을 학생 계정에 잇는다(특강 학습일정표가 학생 화면에 보인다) */
export async function linkStudentAction(signupId: string, studentId: string): Promise<Result> {
  return run(async (academyId) => {
    const admin = createAdminClient();
    const { data } = await admin.from("profiles").select("id").eq("id", studentId).eq("academy_id", academyId).eq("role", "student").maybeSingle();
    if (!data) return { error: { message: "학생을 찾지 못했습니다." } };
    return admin.from("special_signups").update({ student_id: studentId }).eq("id", signupId).eq("academy_id", academyId);
  });
}

/** 아직 나가지 않은 문자 취소 */
export async function cancelSmsAction(): Promise<{ ok: true; count: number } | { ok: false; error: string }> {
  try {
    const count = await cancelWaiting((await requireSignupStaff()).academyId);
    revalidatePath("/admin/marketing/special-signups");
    return { ok: true, count };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export async function deleteSignupAction(id: string): Promise<Result> {
  return change(id, null);
}

/** key 가 all 이면 전체 받기·멈추기, 아니면 그 특강만 마감·다시 받기 */
export async function setOpenAction(key: string, open: boolean): Promise<Result> {
  if (key !== "all" && !PROGRAMS.some((p) => p.key === key)) return { ok: false, error: "모르는 특강입니다." };
  return run(async (academyId) => {
    const now = await loadSettings(academyId);
    const closed = key === "all" ? now.closed : open ? now.closed.filter((k) => k !== key) : [...new Set([...now.closed, key])];
    return createAdminClient().from("special_signup_settings").upsert({
      academy_id: academyId,
      season: SEASON,
      is_open: key === "all" ? open : now.isOpen,
      closed_programs: closed,
      updated_at: new Date().toISOString(),
    });
  });
}
