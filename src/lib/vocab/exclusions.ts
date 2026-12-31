import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { chunkIds, fetchByIdChunks } from "@/lib/vocab/fetch-all";

/**
 * 서버 전용. 반에 배정된 단어장을 한 학생에게서만 뺀 기록(선생님 2026-12-31).
 *
 * 반 배정은 (단어장, 반)마다 한 줄뿐이라 그 줄을 지우면 반 전체에서 빠진다.
 * 그래서 「이 학생은 뺌」을 따로 적고, 배정을 읽는 곳마다 그 학생 것만 거른다.
 * 학생을 골라 다시 배정하면 기록을 지운다(clearExclusions).
 */
const TABLE = "vocab_assignment_exclusions";

/** 표(228번)를 아직 만들지 않은 DB에서는 「뺀 것 없음」으로 본다 */
function isMissingTable(message: string): boolean {
  return message.includes(TABLE) && /could not find|does not exist/i.test(message);
}

type Row = { student_id: string; set_id: string };

export function exclusionKey(studentId: string, setId: string): string {
  return `${studentId}:${setId}`;
}

/** 이 학생에게서만 뺀 단어장 id */
export async function loadExcludedSetIds(studentId: string): Promise<Set<string>> {
  return new Set((await loadExclusions({ studentIds: [studentId] })).map((r) => r.set_id));
}

/** 여러 학생 또는 여러 단어장의 뺀 기록 */
export async function loadExclusions(by: { studentIds: string[] } | { setIds: string[] }): Promise<Row[]> {
  const admin = createAdminClient();
  const [column, ids] = "studentIds" in by ? (["student_id", by.studentIds] as const) : (["set_id", by.setIds] as const);
  try {
    return await fetchByIdChunks<Row>([...ids], (chunk, from, to) =>
    admin
      .from(TABLE)
      .select("student_id, set_id")
      .in(column, chunk)
      .order("student_id")
      .order("set_id")
      .range(from, to)
    );
  } catch (e) {
    if (isMissingTable(e instanceof Error ? e.message : "")) return [];
    throw e;
  }
}

export async function loadExclusionKeys(by: { studentIds: string[] } | { setIds: string[] }): Promise<Set<string>> {
  return new Set((await loadExclusions(by)).map((r) => exclusionKey(r.student_id, r.set_id)));
}

export async function addExclusions(studentId: string, setIds: string[], createdBy: string): Promise<string | null> {
  if (setIds.length === 0) return null;
  const { error } = await createAdminClient()
    .from(TABLE)
    .upsert(
      setIds.map((set_id) => ({ student_id: studentId, set_id, created_by: createdBy })),
      { onConflict: "student_id,set_id", ignoreDuplicates: true }
    );
  return error?.message ?? null;
}

/** 다시 배정할 때 뺀 기록을 지운다. 지운 수를 돌려준다. */
export async function clearExclusions(studentIds: string[], setIds: string[]): Promise<number> {
  const admin = createAdminClient();
  let cleared = 0;
  for (const students of chunkIds(studentIds)) {
    for (const sets of chunkIds(setIds)) {
      const { data, error } = await admin
        .from(TABLE)
        .delete()
        .in("student_id", students)
        .in("set_id", sets)
        .select("set_id");
      if (error && isMissingTable(error.message)) return 0;
      if (error) throw new Error(error.message);
      cleared += data?.length ?? 0;
    }
  }
  return cleared;
}

/** 이 학생에게 실제로 보이는 단어장이 하나라도 있는지 (직접 + 반 − 뺀 것) */
export async function hasVisibleVocabSet(
  admin: SupabaseClient,
  studentId: string,
  classIds: string[],
  excluded: Set<string>
): Promise<boolean> {
  const any = async (column: "student_id" | "class_id", ids: string[]) => {
    for (const chunk of chunkIds(ids)) {
      const rows = await fetchByIdChunks<{ set_id: string }>(chunk, (c, from, to) =>
        admin.from("vocab_assignments").select("set_id").in(column, c).order("id").range(from, to)
      );
      if (rows.some((r) => !excluded.has(r.set_id))) return true;
    }
    return false;
  };
  return (await any("student_id", [studentId])) || (await any("class_id", classIds));
}
