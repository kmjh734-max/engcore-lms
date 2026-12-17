import { NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth/get-profile";
import { createAdminClient } from "@/lib/supabase/admin";
import { generateShareToken, resolveShareBaseUrl, shareExpiresAt } from "@/lib/reports/share-token";
import { buildFarewellShareUrl, FAREWELL_SHARE_DAYS } from "@/lib/reports/farewell-share";
import type { FarewellInput } from "@/lib/reports/farewell-message";

export const runtime = "nodejs";

async function requireAdmin() {
  const profile = await getCurrentProfile();
  if (!profile || profile.role !== "admin" || !profile.academy_id) return null;
  return profile;
}

/** 저장해 둔 학생 목록 — 이름만 고르면 내용이 다시 나온다 */
export async function GET() {
  const profile = await requireAdmin();
  if (!profile) return NextResponse.json({ ok: false, message: "권한이 없습니다." }, { status: 403 });
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("farewell_shared_reports")
    .select("token, student_name, report_data, parent_message, created_at")
    .eq("academy_id", profile.academy_id)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) return NextResponse.json({ ok: false, message: "목록을 불러오지 못했어요." }, { status: 500 });
  const base = resolveShareBaseUrl();
  return NextResponse.json({
    ok: true,
    items: (data ?? []).map((r) => ({
      studentName: r.student_name as string,
      input: r.report_data as FarewellInput,
      parentMessage: r.parent_message as string,
      shareUrl: buildFarewellShareUrl(r.token as string, base),
      createdAt: r.created_at as string,
    })),
  });
}

/**
 * 저장 + 학부모 링크 — 관리자만. 학생 이름당 한 줄: 같은 이름이 있으면 내용만 고치고 링크는 그대로.
 */
export async function POST(request: Request) {
  const profile = await requireAdmin();
  if (!profile) return NextResponse.json({ ok: false, message: "권한이 없습니다." }, { status: 403 });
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
  const admin = createAdminClient();
  const row = {
    student_name: name,
    report_data: { ...input, studentName: name },
    parent_message: body.parentMessage ?? "",
    expires_at: shareExpiresAt(FAREWELL_SHARE_DAYS),
  };
  const { data: existing } = await admin
    .from("farewell_shared_reports")
    .select("id, token")
    .eq("academy_id", profile.academy_id)
    .eq("student_name", name)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  let token: string;
  if (existing) {
    token = existing.token as string;
    const { error } = await admin.from("farewell_shared_reports").update(row).eq("id", existing.id);
    if (error) {
      console.error("[reports/farewell-share] update failed:", error.message);
      return NextResponse.json({ ok: false, message: "저장하지 못했어요." }, { status: 500 });
    }
  } else {
    token = generateShareToken();
    const { error } = await admin.from("farewell_shared_reports").insert({
      ...row,
      token,
      academy_id: profile.academy_id,
      created_by: profile.id,
    });
    if (error) {
      console.error("[reports/farewell-share] insert failed:", error.message);
      return NextResponse.json({ ok: false, message: "저장하지 못했어요." }, { status: 500 });
    }
  }
  return NextResponse.json({
    ok: true,
    shareUrl: buildFarewellShareUrl(token, resolveShareBaseUrl()),
    expiresAt: row.expires_at,
  });
}
