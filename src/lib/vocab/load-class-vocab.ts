import type { SupabaseClient } from "@supabase/supabase-js";
import { pageRows } from "@/lib/supabase/fetch-all-rows";
import { exclusionKey, loadExclusionKeys } from "@/lib/vocab/exclusions";
import { fetchByIdChunks } from "@/lib/vocab/fetch-all";
import type {
  ClassStudentVocabRow,
  VocabSetOption,
} from "@/components/vocab/ClassVocabPanel";

type SetRow = {
  title: string | null;
  order_index: number | null;
  folder: { name: string } | { name: string }[] | null;
};
type AssignedRow = { set_id: string; student_id: string | null; set: SetRow | SetRow[] | null };

function one<T>(v: T | T[] | null | undefined): T | null {
  return Array.isArray(v) ? (v[0] ?? null) : (v ?? null);
}

export async function loadClassVocabPanelData(
  supabase: SupabaseClient,
  role: "admin" | "teacher",
  userId: string,
  classId: string
): Promise<{
  students: ClassStudentVocabRow[];
  setOptions: VocabSetOption[];
}> {
  const select = "set_id, student_id, set:vocab_sets(title, order_index, folder:vocab_folders(name))";

  const membersRes = await supabase
    .from("class_students")
    .select("student_id, student:profiles!class_students_student_id_fkey(id, name)")
    .eq("class_id", classId)
    .order("created_at");
  const studentIds = (membersRes.data ?? []).map((r) => r.student_id as string);

  const [classRows, directRows, excluded, setsRes] = await Promise.all([
    // 반 배정은 단어장마다 한 줄 — 그 줄에 적힌 학생이 누구든 반 학생 모두의 것이다
    pageRows<AssignedRow>((from, to) =>
      supabase.from("vocab_assignments").select(select).eq("class_id", classId).order("id").range(from, to)
    ),
    fetchByIdChunks<AssignedRow>(studentIds, (chunk, from, to) =>
      supabase
        .from("vocab_assignments")
        .select(select)
        .in("student_id", chunk)
        .is("class_id", null)
        .order("id")
        .range(from, to)
    ),
    loadExclusionKeys({ studentIds }),
    pageRows<Record<string, unknown>>((from, to) =>
      (role === "admin"
        ? supabase
            .from("vocab_sets")
            .select("id, title, folder:vocab_folders(name)")
        : supabase
            .from("vocab_sets")
            .select("id, title, folder:vocab_folders(name)")
            .or(`teacher_id.eq.${userId},created_by.eq.${userId}`)
      )
        .order("title")
        .order("id")
        .range(from, to)
    ),
  ]);

  const toItem = (row: AssignedRow, fromClass: boolean) => {
    const set = one(row.set);
    return {
      id: null,
      setId: row.set_id,
      title: set?.title || "이름 없는 단어장",
      group: one(set?.folder)?.name ?? null,
      order: set?.order_index ?? 0,
      fromClass,
    };
  };
  const classItems = (classRows.data ?? []).map((r) => toItem(r, true));

  const students: ClassStudentVocabRow[] = (membersRes.data ?? []).map((row) => {
    const studentId = row.student_id as string;
    const seen = new Set<string>();
    const assignments = [
      ...classItems,
      ...directRows.filter((r) => r.student_id === studentId).map((r) => toItem(r, false)),
    ]
      .filter((a) => {
        if (seen.has(a.setId) || excluded.has(exclusionKey(studentId, a.setId))) return false;
        seen.add(a.setId);
        return true;
      })
      .sort(
        (a, b) =>
          (a.group ?? "").localeCompare(b.group ?? "", "ko", { numeric: true }) ||
          a.order - b.order ||
          a.title.localeCompare(b.title, "ko", { numeric: true })
      );
    return {
      student_id: studentId,
      name: one(row.student as { name?: string } | { name?: string }[] | null)?.name ?? "—",
      assignments,
    };
  });

  const setOptions: VocabSetOption[] = (setsRes.data ?? []).map((row) => {
    const folder = Array.isArray(row.folder) ? row.folder[0] : row.folder;
    return {
      id: row.id as string,
      title: row.title as string,
      folder_name: (folder as { name?: string } | null)?.name ?? null,
    };
  });

  return { students, setOptions };
}
