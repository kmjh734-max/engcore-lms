import { createAdminClient } from "@/lib/supabase/admin";
import { bulkAssignSets } from "@/lib/vocab/bulk-assign-sets";
import { SPECIAL_VOCAB_PREFIX } from "@/lib/vocab/module-types";
import { SEASON, type PickedProgram, type SignupInput } from "./types";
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
export async function autoAssignWordBook(academyId: string, signupId: string, input: Pick<SignupInput, "name" | "parentPhone" | "studentPhone">, bookKey: string): Promise<void> {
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

type WordRow = { id: string; student_name: string; parent_phone: string; student_phone: string; programs: PickedProgram[]; status: string; word_student_id: string | null; word_book: string };

/** 이 신청으로 넣은 책을 학생에게서 뺀다. 같은 책을 쓰는 다른 신청이 살아 있으면 그대로 둔다. 학습 기록은 지우지 않는다. */
async function takeBackWordBook(academyId: string, row: WordRow): Promise<void> {
  const book = wordBook(row.word_book);
  if (!book || !row.word_student_id) return;
  const admin = createAdminClient();
  const { count, error } = await admin
    .from("special_signups")
    .select("id", { count: "exact", head: true })
    .eq("academy_id", academyId)
    .eq("season", SEASON)
    .eq("word_student_id", row.word_student_id)
    .eq("word_book", row.word_book)
    .neq("status", "canceled")
    .neq("id", row.id);
  if (error) throw new Error(error.message);
  if (count) return;
  const { data, error: e2 } = await admin
    .from("vocab_assignments")
    .select("id, set:vocab_sets!inner(academy_id, folder:vocab_folders!inner(name))")
    .eq("student_id", row.word_student_id)
    .eq("set.academy_id", academyId)
    .eq("set.folder.name", `${SPECIAL_VOCAB_PREFIX} ${book.label}`);
  if (e2) throw new Error(e2.message);
  const ids = (data ?? []).map((a) => a.id as string);
  if (!ids.length) return;
  const { error: e3 } = await admin.from("vocab_assignments").delete().in("id", ids);
  if (e3) throw new Error(e3.message);
}

/** 신청을 고치거나 취소한 뒤 단어책 배정을 새 내용에 맞춘다. next 가 null 이면 지우는 신청이다. */
export async function syncWordBook(academyId: string, prev: WordRow, next: WordRow | null): Promise<void> {
  const bookOf = (r: WordRow | null) => (r && r.status !== "canceled" ? (r.programs.find((p) => p.key === "word")?.book ?? "") : "");
  const want = bookOf(next);
  const admin = createAdminClient();
  const samePerson = next?.student_name === prev.student_name;
  if (!want || !samePerson) {
    await takeBackWordBook(academyId, prev);
    if (!next) return;
    const { error } = await admin
      .from("special_signups")
      .update({ word_book: "", word_note: "", ...(samePerson ? {} : { word_student_id: null }) })
      .eq("id", next.id);
    if (error) throw new Error(error.message);
    if (!want) return;
  } else if (prev.word_book && want === bookOf(prev)) return; // 책이 그대로면 손대지 않는다(직접 바꿔 준 배정도 지킨다)

  if (samePerson && prev.word_student_id && wordBook(want)) {
    const note = await assignWordBook(academyId, prev.word_student_id, want, true);
    const { error } = await admin.from("special_signups").update({ word_book: note ? "" : want, word_note: note ?? "" }).eq("id", prev.id);
    if (error) throw new Error(error.message);
    return;
  }
  if (samePerson) await takeBackWordBook(academyId, prev);
  const n = next!;
  await autoAssignWordBook(academyId, n.id, { name: n.student_name, parentPhone: n.parent_phone, studentPhone: n.student_phone }, want);
}
