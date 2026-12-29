import { createAdminClient } from "@/lib/supabase/admin";
import { bulkAssignSets } from "@/lib/vocab/bulk-assign-sets";
import { SPECIAL_VOCAB_PREFIX } from "@/lib/vocab/module-types";
import type { SignupInput } from "./types";
import { wordBook } from "./word-plan";

/** 서버 전용. 단어특강 신청을 잉코어 학생 계정의 단어장 배정으로 잇는다. */

const digits = (v: unknown) => String(v ?? "").replace(/\D/g, "");

/** 이름과 전화번호(학부모·학생 중 하나)가 모두 맞는 학생이 꼭 한 명일 때만 돌려준다. */
export async function findStudent(academyId: string, input: Pick<SignupInput, "name" | "parentPhone" | "studentPhone">): Promise<string | null> {
  const { data, error } = await createAdminClient()
    .from("profiles")
    .select("id, name, phone, parent_phone")
    .eq("academy_id", academyId)
    .eq("role", "student")
    .eq("is_active", true)
    .limit(1000);
  if (error) throw new Error(error.message);
  const name = input.name.replace(/\s/g, "");
  const phones = [digits(input.parentPhone), digits(input.studentPhone)].filter(Boolean);
  const hit = (data ?? []).filter(
    (s) => String(s.name ?? "").replace(/\s/g, "") === name && [digits(s.phone), digits(s.parent_phone)].some((p) => p && phones.includes(p))
  );
  return hit.length === 1 ? (hit[0]!.id as string) : null;
}

/** 책 한 권(Day 1~20)을 배정한다. 다른 단어특강 책이 이미 있으면 replace 일 때만 바꾼다. 문제가 있으면 까닭을 돌려준다. */
export async function assignWordBook(academyId: string, studentId: string, bookKey: string, replace: boolean): Promise<string | null> {
  const book = wordBook(bookKey);
  if (!book) return "단어책을 골라 주세요.";
  const admin = createAdminClient();
  const { data: sets, error } = await admin
    .from("vocab_sets")
    .select("id, teacher_id, folder:vocab_folders!inner(name)")
    .eq("academy_id", academyId)
    .eq("folder.name", `${SPECIAL_VOCAB_PREFIX} ${book.label}`);
  if (error) throw new Error(error.message);
  if (sets?.length !== 20) return "단어책을 찾지 못했습니다.";
  const ids = sets.map((s) => s.id as string);

  const { data: had, error: e2 } = await admin
    .from("vocab_assignments")
    .select("id, set_id, set:vocab_sets!inner(title)")
    .eq("student_id", studentId)
    .like("set.title", `${SPECIAL_VOCAB_PREFIX}%`);
  if (e2) throw new Error(e2.message);
  const others = (had ?? []).filter((a) => !ids.includes(a.set_id as string)).map((a) => a.id as string);
  if (others.length && !replace) return "다른 단어특강 책이 이미 배정되어 있습니다.";

  const done = await bulkAssignSets(admin, ids, sets[0]!.teacher_id as string, { studentIds: [studentId], academyId });
  if (!done.ok) return done.message;
  if (others.length) {
    const { error: e3 } = await admin.from("vocab_assignments").delete().in("id", others);
    if (e3) return "새 책은 배정했지만 앞의 책을 빼지 못했습니다.";
  }
  return null;
}

/** 신청이 들어왔을 때 부른다. 절대 던지지 않고 결과를 신청 줄에 남긴다. */
export async function autoAssignWordBook(academyId: string, signupId: string, input: SignupInput, bookKey: string): Promise<void> {
  let studentId: string | null = null;
  let note: string | null;
  try {
    if (bookKey === "ask") note = "단어책 상담이 필요합니다.";
    else {
      studentId = await findStudent(academyId, input);
      note = studentId ? await assignWordBook(academyId, studentId, bookKey, false) : "이름과 전화번호가 맞는 학생 계정이 없습니다.";
    }
  } catch (e) {
    console.error("[special-signup] word", e instanceof Error ? e.message : e);
    note = "배정하지 못했습니다. 다시 배정해 주세요.";
  }
  await createAdminClient()
    .from("special_signups")
    .update({ ...(studentId ? { student_id: studentId } : {}), word_student_id: studentId, word_book: note ? "" : bookKey, word_note: note ?? "" })
    .eq("id", signupId);
}
