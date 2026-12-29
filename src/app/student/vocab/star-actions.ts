"use server";

import { isUuid, studentSetContext } from "@/lib/vocab/student-study-writes";

/** 단어 하나에 별표를 치거나 지운다 (본인·배정된 단어장만) */
export async function setVocabStar(
  setId: string,
  itemId: string,
  starred: boolean
): Promise<{ ok: boolean }> {
  if (!isUuid(itemId)) return { ok: false };
  const { ctx, error } = await studentSetContext(setId);
  if (error) return { ok: false };
  const { admin, studentId } = ctx;

  if (!starred) {
    const { error: delErr } = await admin
      .from("vocab_stars")
      .delete()
      .eq("student_id", studentId)
      .eq("item_id", itemId);
    return { ok: !delErr };
  }

  // 이 단어장에 있는 단어인지 확인한다
  const { data: item } = await admin
    .from("vocab_items")
    .select("id")
    .eq("id", itemId)
    .eq("set_id", setId)
    .maybeSingle();
  if (!item) return { ok: false };
  const { error: insErr } = await admin
    .from("vocab_stars")
    .upsert(
      { student_id: studentId, item_id: itemId, set_id: setId },
      { onConflict: "student_id,item_id", ignoreDuplicates: true }
    );
  return { ok: !insErr };
}
