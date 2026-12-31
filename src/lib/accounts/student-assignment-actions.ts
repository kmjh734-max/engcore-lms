"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfile } from "@/lib/auth/get-profile";
import { teacherOwnStudentIds } from "@/lib/auth/teacher-scope";
import { createAdminClient } from "@/lib/supabase/admin";
import { addExclusions } from "@/lib/vocab/exclusions";
import { fetchByIdChunks } from "@/lib/vocab/fetch-all";

type Result = { ok: true; removed: number } | { ok: false; message: string };

/** 원장님은 같은 학원 학생, 선생님은 내 학생만 */
async function canManageStudent(studentId: string): Promise<{ ok: true; actorId: string } | { ok: false; message: string }> {
  const profile = await getCurrentProfile();
  if (!profile || (profile.role !== "admin" && profile.role !== "teacher")) return { ok: false, message: "권한이 없어요." };
  const admin = createAdminClient();
  const { data: st } = await admin.from("profiles").select("academy_id, role").eq("id", studentId).maybeSingle();
  if (!st || st.role !== "student" || st.academy_id !== profile.academy_id) return { ok: false, message: "학생을 찾지 못했어요." };
  if (profile.role === "teacher") {
    const mine = await teacherOwnStudentIds(profile.id, profile.academy_id);
    if (!mine.has(studentId)) return { ok: false, message: "내 학생만 바꿀 수 있어요." };
  }
  return { ok: true, actorId: profile.id };
}

/**
 * 학생 창 「단어」에서 고른 단어장 빼기(선생님 2026-12-22 「전체선택에서 빼거나」).
 * 반에 배정된 단어장도 이 학생에게서만 뺀다(선생님 2026-12-31) — 반 배정은 반마다 한 줄뿐이라
 * 그 줄은 그대로 두고 「이 학생은 뺌」을 따로 적는다. 다른 학생과 학습 기록은 그대로다.
 */
export async function removeStudentVocabSets(studentId: string, setIds: string[]): Promise<Result> {
  const ids = [...new Set(setIds.filter(Boolean))];
  if (!studentId || ids.length === 0) return { ok: false, message: "뺄 단어장을 골라 주세요." };
  const can = await canManageStudent(studentId);
  if (!can.ok) return can;
  const admin = createAdminClient();
  try {
    const { data: cls, error: clsError } = await admin.from("class_students").select("class_id").eq("student_id", studentId);
    if (clsError) throw new Error(clsError.message);
    const classIds = [...new Set((cls ?? []).map((r) => String(r.class_id)))];

    const own = await fetchByIdChunks<{ id: string; set_id: string; class_id: string | null }>(ids, (chunk, from, to) =>
      admin.from("vocab_assignments").select("id, set_id, class_id").eq("student_id", studentId).in("set_id", chunk).order("id").range(from, to)
    );
    const ofClass = classIds.length
      ? await fetchByIdChunks<{ set_id: string }>(ids, (chunk, from, to) =>
          admin.from("vocab_assignments").select("set_id").in("class_id", classIds).in("set_id", chunk).order("id").range(from, to)
        )
      : [];

    const failed = await addExclusions(studentId, [...new Set(ofClass.map((r) => r.set_id))], can.actorId);
    if (failed) throw new Error(failed);

    // 학생에게 직접 준 줄은 지우고, 예전 반의 배정 줄은 그 반이 계속 쓰므로 학생 이름만 뗀다
    const direct = own.filter((r) => !r.class_id).map((r) => r.id);
    const oldClass = own.filter((r) => r.class_id && !classIds.includes(r.class_id)).map((r) => r.id);
    for (let i = 0; i < direct.length; i += 100) {
      const { error } = await admin.from("vocab_assignments").delete().in("id", direct.slice(i, i + 100));
      if (error) throw new Error(error.message);
    }
    for (let i = 0; i < oldClass.length; i += 100) {
      const { error } = await admin.from("vocab_assignments").update({ student_id: null }).in("id", oldClass.slice(i, i + 100));
      if (error) throw new Error(error.message);
    }
    revalidatePath("/student");
    return { ok: true, removed: new Set([...own, ...ofClass].map((r) => r.set_id)).size };
  } catch (e) {
    console.error("[removeStudentVocabSets]", e instanceof Error ? e.message : e);
    return { ok: false, message: "단어장을 빼지 못했어요. 잠시 뒤 다시 해 주세요." };
  }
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
