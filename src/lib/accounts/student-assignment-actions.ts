"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfile } from "@/lib/auth/get-profile";
import { teacherOwnStudentIds } from "@/lib/auth/teacher-scope";
import { createAdminClient } from "@/lib/supabase/admin";

type Result = { ok: true; removed: number } | { ok: false; message: string };

/** 원장님은 같은 학원 학생, 선생님은 내 학생만 */
async function canManageStudent(studentId: string): Promise<{ ok: true } | { ok: false; message: string }> {
  const profile = await getCurrentProfile();
  if (!profile || (profile.role !== "admin" && profile.role !== "teacher")) return { ok: false, message: "권한이 없어요." };
  const admin = createAdminClient();
  const { data: st } = await admin.from("profiles").select("academy_id, role").eq("id", studentId).maybeSingle();
  if (!st || st.role !== "student" || st.academy_id !== profile.academy_id) return { ok: false, message: "학생을 찾지 못했어요." };
  if (profile.role === "teacher") {
    const mine = await teacherOwnStudentIds(profile.id, profile.academy_id);
    if (!mine.has(studentId)) return { ok: false, message: "내 학생만 바꿀 수 있어요." };
  }
  return { ok: true };
}

/**
 * 학생 창 「단어」에서 고른 단어장 빼기(선생님 2026-12-22 「전체선택에서 빼거나」).
 * 이 학생 줄만 지운다 — 지금 들어 있는 반에 배정된 단어장은 반 상세에서 뺀다.
 */
export async function removeStudentVocabSets(studentId: string, setIds: string[]): Promise<Result> {
  const ids = [...new Set(setIds.filter(Boolean))];
  if (!studentId || ids.length === 0) return { ok: false, message: "뺄 단어장을 골라 주세요." };
  const can = await canManageStudent(studentId);
  if (!can.ok) return can;
  const admin = createAdminClient();
  const { data: cls } = await admin.from("class_students").select("class_id").eq("student_id", studentId);
  const classIds = new Set((cls ?? []).map((r) => String(r.class_id)));
  let removed = 0;
  for (let i = 0; i < ids.length; i += 100) {
    const { data: rows } = await admin
      .from("vocab_assignments")
      .select("id, class_id")
      .eq("student_id", studentId)
      .in("set_id", ids.slice(i, i + 100));
    const del = (rows ?? []).filter((r) => !r.class_id || !classIds.has(String(r.class_id))).map((r) => String(r.id));
    if (del.length) {
      const { error } = await admin.from("vocab_assignments").delete().in("id", del);
      if (error) return { ok: false, message: error.message };
      removed += del.length;
    }
  }
  revalidatePath("/student");
  return { ok: true, removed };
}

/** 학생 창 「듣기」에서 이 학생 한 명에게 건 듣기 과제 빼기. 반 과제는 듣기학습 배정 화면에서 바꾼다. */
export async function removeStudentListening(studentId: string, assignmentIds: string[]): Promise<Result> {
  const ids = [...new Set(assignmentIds.filter(Boolean))];
  if (!studentId || ids.length === 0) return { ok: false, message: "뺄 듣기 과제를 골라 주세요." };
  const can = await canManageStudent(studentId);
  if (!can.ok) return can;
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("listening_schedule_assignments")
    .delete()
    .in("id", ids)
    .eq("target_student_id", studentId)
    .select("id");
  if (error) return { ok: false, message: error.message };
  revalidatePath("/student");
  return { ok: true, removed: (data ?? []).length };
}
