import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadOwnAnalysis, requireExamStaff } from "@/lib/exam-analysis/access";
import { MAX_MOCK_PASSAGES } from "@/lib/exam-analysis/blueprint";
import { extendShortMaterialPassages, loadAcademyMaterialPassages } from "@/lib/exam-analysis/material-passages";
import { passageFeatures } from "@/lib/exam-analysis/passage-features";
import { countEnglishSentences } from "@/lib/question-generator/text-utils";
import { textbookUnitKey, unitGrammarFor, type UnitGrammarPoint } from "@/lib/grammar/textbook-unit-grammar";

export const runtime = "nodejs";

type PassageIn = { materialItemId?: string; text?: string; title?: string };

/**
 * 동형모의고사 「유형 맞춤 추천」: 고른 지문마다 글의 특징(문장 수·연결어·대화·숫자·단원 문법 …)을 재서 돌려준다.
 * 칸과 짝짓기는 화면(passage-fit.ts recommendAssignment)이 한다 — 칸 묶음·손으로 정한 자리를 화면이 알고 있다.
 * 모델을 부르지 않는다(값 없음). 선생님 2026-12-02 「새 지문이 어떤 유형이 유력한지 파악해 매칭, 추천 버튼」.
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireExamStaff();
  if ("error" in auth) return auth.error;
  const { profile } = auth;
  const { id } = await context.params;
  if (!(await loadOwnAnalysis(id, profile.academy_id))) {
    return NextResponse.json({ ok: false, message: "분석을 찾을 수 없어요." }, { status: 404 });
  }
  const body = (await request.json().catch(() => ({}))) as { passages?: PassageIn[] };
  const inputs = (body.passages ?? []).slice(0, MAX_MOCK_PASSAGES);
  if (inputs.length === 0) return NextResponse.json({ ok: false, message: "지문을 먼저 골라 주세요." }, { status: 400 });

  const admin = createAdminClient();
  const materialIds = inputs.map((p) => p.materialItemId).filter((x): x is string => Boolean(x));
  const texts = new Map<string, string>();
  const unitGrammar: UnitGrammarPoint[] = [];
  if (materialIds.length) {
    const loaded = await loadAcademyMaterialPassages(admin, profile.academy_id, materialIds);
    const extended = await extendShortMaterialPassages(admin, profile.academy_id, loaded, countEnglishSentences);
    for (const m of loaded) {
      texts.set(m.projectId, extended.get(m.projectId) ?? m.text);
      for (const g of unitGrammarFor(textbookUnitKey(m.source))) {
        if (!unitGrammar.some((x) => x.title === g.title)) unitGrammar.push(g);
      }
    }
  }
  const features = inputs.map((p) =>
    passageFeatures(p.materialItemId ? texts.get(p.materialItemId) ?? "" : String(p.text ?? ""), unitGrammar)
  );
  return NextResponse.json({ ok: true, features, unitGrammar: unitGrammar.map((g) => g.title) });
}
