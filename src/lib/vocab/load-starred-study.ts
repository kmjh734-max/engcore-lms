import type { SupabaseClient } from "@supabase/supabase-js";
import { buildExampleBlankQuestions } from "@/lib/vocab/example-blank";
import { loadStudentVocabSetContext } from "@/lib/vocab/load-student-vocab-set";
import { loadStarredItemIds } from "@/lib/vocab/stars";
import { buildSynonymQuestions } from "@/lib/vocab/synonym-test";

/** 별표 단어 연습에 쓰는 자료. 배정받지 않은 단어장이면 null */
export async function loadStarredStudy(supabase: SupabaseClient, studentId: string, setId: string) {
  const [ctx, starredIds] = await Promise.all([
    loadStudentVocabSetContext(supabase, studentId, setId, { items: "full", progress: "hub" }),
    loadStarredItemIds(supabase, studentId, setId),
  ]);
  if (!ctx || ctx.set.exam_compact) return null;
  const ids = new Set(starredIds);
  const items = ctx.items.filter((it) => ids.has(it.id));
  return {
    title: ctx.set.title,
    items,
    starredIds: items.map((it) => it.id),
    blanks: buildExampleBlankQuestions(items),
    // 다시 들어올 때마다 보기가 바뀌게 한다
    synonyms: buildSynonymQuestions(ctx.items, `star|${setId}|${studentId}|${Date.now()}`, ids),
  };
}
