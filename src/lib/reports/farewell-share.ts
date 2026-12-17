import { createAdminClient } from "@/lib/supabase/admin";
import { getAcademyBranding, type AcademyBranding } from "@/lib/tenant/academy-branding";
import { resolveShareBaseUrl } from "@/lib/reports/share-token";
import type { FarewellInput } from "@/lib/reports/farewell-message";

/** 마무리 리포트 학부모 링크 — /report/share 아래라 로그인 없이 열린다(미들웨어 공개 경로) */
export function buildFarewellShareUrl(token: string, baseUrl?: string): string {
  const base = (baseUrl ?? resolveShareBaseUrl()).replace(/\/$/, "");
  return `${base}/report/share/farewell/${token}`;
}

/** 그만둔 뒤에도 다시 볼 수 있게 1년 */
export const FAREWELL_SHARE_DAYS = 365;

export type FarewellShareLookup =
  | { status: "ok"; input: FarewellInput; academy: AcademyBranding }
  | { status: "expired" }
  | { status: "not_found" };

export async function lookupFarewellShare(token: string): Promise<FarewellShareLookup> {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return { status: "not_found" };
  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("farewell_shared_reports")
      .select("report_data, expires_at, academy_id")
      .eq("token", token)
      .maybeSingle();
    if (error || !data) return { status: "not_found" };
    if (new Date(data.expires_at as string).getTime() < Date.now()) return { status: "expired" };
    const academy = await getAcademyBranding(data.academy_id as string);
    return { status: "ok", input: data.report_data as FarewellInput, academy };
  } catch {
    return { status: "not_found" };
  }
}
