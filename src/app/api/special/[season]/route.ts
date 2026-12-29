import { after, NextResponse } from "next/server";
import { sameOrigin, NO_STORE } from "@/app/api/diag/shared";
import { saveSignup } from "@/lib/special-signup/server";
import { sendSignupSms } from "@/lib/special-signup/sms";
import { checkSignup, SEASON } from "@/lib/special-signup/types";

/** 방학 특강 신청 받기(로그인 없음, 미들웨어 공개 경로) */
export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: Promise<{ season: string }> }) {
  const say = (message: string, status: number) => NextResponse.json({ ok: false, message }, { status, headers: NO_STORE });
  if (!sameOrigin(request)) return say("잘못된 요청입니다.", 403);
  if ((await params).season !== SEASON) return say("올바르지 않은 주소입니다.", 404);
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return say("잘못된 요청입니다.", 400);
  }
  if (!body || typeof body !== "object") return say("잘못된 요청입니다.", 400);
  // 사람 눈에 안 보이는 칸이 채워졌으면 자동 입력이다
  if (body.website) return NextResponse.json({ ok: true }, { headers: NO_STORE });
  const checked = checkSignup(body);
  if (!checked.ok) return say(checked.message, 400);
  try {
    const saved = await saveSignup(checked.value);
    if (!saved.ok) return say(saved.message, 409);
    // 문자가 늦거나 실패해도 신청 응답은 기다리지 않는다
    after(() => sendSignupSms(saved.academyId, saved.id, checked.value));
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  } catch (e) {
    console.error("[special-signup]", e instanceof Error ? e.message : e);
    return say("신청을 저장하지 못했습니다. 잠시 뒤 다시 눌러 주세요.", 500);
  }
}
