import { NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth/get-profile";
import { createAdminClient } from "@/lib/supabase/admin";
import { generateShareToken, resolveShareBaseUrl, shareExpiresAt } from "@/lib/reports/share-token";
import { buildFarewellShareUrl, FAREWELL_SHARE_DAYS } from "@/lib/reports/farewell-share";
import type { FarewellInput } from "@/lib/reports/farewell-message";

export const runtime = "nodejs";

/** 마무리 리포트 학부모 링크 만들기 — 관리자만. 보낸 그대로 고정해 저장한다. */
export async function POST(request: Request) {
  const profile = await getCurrentProfile();
  if (!profile || profile.role !== "admin" || !profile.academy_id) {
    return NextResponse.json({ ok: false, message: "권한이 없습니다." }, { status: 403 });
  }
  let body: { input?: FarewellInput; parentMessage?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, message: "요청이 올바르지 않습니다." }, { status: 400 });
  }
  const input = body.input;
  const name = input?.studentName?.trim();
  if (!input || !name) {
    return NextResponse.json({ ok: false, message: "학생 이름이 없습니다." }, { status: 400 });
  }
  if (JSON.stringify(input).length > 200_000) {
    return NextResponse.json({ ok: false, message: "리포트 내용이 너무 큽니다." }, { status: 413 });
  }

  const token = generateShareToken();
  const expiresAt = shareExpiresAt(FAREWELL_SHARE_DAYS);
  const admin = createAdminClient();
  const { error } = await admin.from("farewell_shared_reports").insert({
    token,
    academy_id: profile.academy_id,
    created_by: profile.id,
    student_name: name,
    report_data: { ...input, studentName: name },
    parent_message: body.parentMessage ?? "",
    expires_at: expiresAt,
  });
  if (error) {
    console.error("[reports/farewell-share] insert failed:", error.message);
    return NextResponse.json({ ok: false, message: "링크를 만들지 못했어요." }, { status: 500 });
  }
  return NextResponse.json({
    ok: true,
    shareUrl: buildFarewellShareUrl(token, resolveShareBaseUrl()),
    expiresAt,
  });
}
