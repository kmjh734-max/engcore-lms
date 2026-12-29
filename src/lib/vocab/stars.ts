import type { SupabaseClient } from "@supabase/supabase-js";

/** 이 단어장에서 학생이 별표 친 단어. 못 읽어도 단어 학습은 막지 않는다. */
export async function loadStarredItemIds(
  supabase: SupabaseClient,
  studentId: string,
  setId: string
): Promise<string[]> {
  const { data, error } = await supabase
    .from("vocab_stars")
    .select("item_id")
    .eq("student_id", studentId)
    .eq("set_id", setId);
  if (error) {
    console.error("[vocab] stars load failed", error.message);
    return [];
  }
  return ((data ?? []) as { item_id: string }[]).map((r) => r.item_id);
}
