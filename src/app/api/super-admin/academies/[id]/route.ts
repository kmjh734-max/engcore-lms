import { NextResponse } from "next/server";
import { requireSuperAdminApi } from "@/lib/auth/require-super-admin-api";
import { createClient } from "@/lib/supabase/server";
import { ACADEMY_FEATURES, type AcademyFeatureKey } from "@/lib/academies/features";

export const runtime = "nodejs";

export async function PATCH(
  request: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireSuperAdminApi();
    if ("error" in auth && auth.error) return auth.error;

    const { id } = await ctx.params;
    let body: {
      name?: string;
      status?: "active" | "suspended" | "inactive";
      primary_color?: string | null;
      secondary_color?: string | null;
      description?: string | null;
      logo_url?: string | null;
      phone?: string | null;
      address?: string | null;
      /** 학원마다 켜고 끄는 기능 (settings.features 에 담는다) */
      features?: Record<string, boolean>;
    };
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { ok: false, message: "요청 형식이 올바르지 않습니다." },
        { status: 400 }
      );
    }

    const patch: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (typeof body.name === "string" && body.name.trim()) {
      patch.name = body.name.trim();
    }
    if (body.status) patch.status = body.status;
    if (body.primary_color !== undefined) {
      patch.primary_color =
        typeof body.primary_color === "string" && body.primary_color.trim()
          ? body.primary_color.trim()
          : null;
    }
    if (body.secondary_color !== undefined) {
      patch.secondary_color =
        typeof body.secondary_color === "string" && body.secondary_color.trim()
          ? body.secondary_color.trim()
          : null;
    }
    if (body.description !== undefined) {
      patch.description =
        typeof body.description === "string" ? body.description.trim() || null : null;
    }
    if (body.logo_url !== undefined) {
      const logo =
        typeof body.logo_url === "string" ? body.logo_url.trim() : "";
      patch.logo_url = logo || null;
    }
    if (body.phone !== undefined) {
      patch.phone =
        typeof body.phone === "string" ? body.phone.trim() || null : null;
    }
    if (body.address !== undefined) {
      patch.address =
        typeof body.address === "string" ? body.address.trim() || null : null;
    }

    const supabase = await createClient();

    // 기능 켜고 끄기 — settings 안의 features만 손대고 나머지(가입 정보 등)는 그대로 둔다.
    if (body.features && typeof body.features === "object") {
      const { data: before } = await supabase
        .from("academies")
        .select("settings")
        .eq("id", id)
        .maybeSingle();
      const settings = { ...((before?.settings as Record<string, unknown> | null) ?? {}) };
      const features = { ...((settings.features as Record<string, boolean> | undefined) ?? {}) };
      const allowed = new Set<string>(ACADEMY_FEATURES.map((f) => f.key as AcademyFeatureKey));
      for (const [key, on] of Object.entries(body.features)) {
        if (allowed.has(key)) features[key] = on === true;
      }
      settings.features = features;
      patch.settings = settings;
    }

    const { data, error } = await supabase
      .from("academies")
      .update(patch)
      .eq("id", id)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json(
        { ok: false, message: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, academy: data });
  } catch (e) {
    return NextResponse.json(
      {
        ok: false,
        message: e instanceof Error ? e.message : "수정 실패",
      },
      { status: 500 }
    );
  }
}

/**
 * 잘못 가입한 학원(개인회원 포함) 지우기 — 슈퍼관리자만(선생님 2026-12-21).
 * 안전장치: 학생이 있거나 결제 기록이 있거나 보호 학원(정수학원)이면 지우지 않는다(그때는 「중지」).
 * 확인으로 학원 이름을 그대로 받아야 한다. 그 학원 관리자·강사 로그인 계정을 지운 뒤 학원을 지운다
 * (학원에 딸린 교재·폴더·설정 등은 DB에서 함께 지워진다).
 */
const PROTECTED_SLUGS = ["jeongsu"];

export async function DELETE(
  request: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireSuperAdminApi();
    if ("error" in auth && auth.error) return auth.error;
    const { id } = await ctx.params;
    let body: { confirmName?: string } = {};
    try {
      body = await request.json();
    } catch {
      /* 아래에서 이름 확인으로 막힌다 */
    }

    const { createAdminClient } = await import("@/lib/supabase/admin");
    const admin = createAdminClient();
    const { data: academy } = await admin
      .from("academies")
      .select("id, name, slug")
      .eq("id", id)
      .maybeSingle();
    if (!academy) {
      return NextResponse.json({ ok: false, message: "학원을 찾지 못했어요." }, { status: 404 });
    }
    if (PROTECTED_SLUGS.includes(String(academy.slug ?? ""))) {
      return NextResponse.json({ ok: false, message: "이 학원은 지울 수 없어요." }, { status: 400 });
    }
    if (String(body.confirmName ?? "").trim() !== String(academy.name ?? "").trim()) {
      return NextResponse.json({ ok: false, message: "학원 이름이 맞지 않아 지우지 않았어요." }, { status: 400 });
    }

    const [{ count: studentCount }, { count: orderCount }] = await Promise.all([
      admin
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("academy_id", id)
        .eq("role", "student"),
      admin
        .from("credit_payment_orders")
        .select("id", { count: "exact", head: true })
        .eq("academy_id", id),
    ]);
    if ((studentCount ?? 0) > 0) {
      return NextResponse.json(
        {
          ok: false,
          message: `학생이 ${studentCount}명 있어 지우지 않았어요. 학생을 먼저 정리하거나 「중지」를 쓰세요.`,
        },
        { status: 400 }
      );
    }
    if ((orderCount ?? 0) > 0) {
      return NextResponse.json(
        { ok: false, message: "결제 기록이 있는 학원은 지울 수 없어요. 「중지」를 쓰세요." },
        { status: 400 }
      );
    }

    // 그 학원 관리자·강사 로그인 계정 (슈퍼관리자는 건드리지 않는다)
    const { data: staff } = await admin
      .from("profiles")
      .select("id")
      .eq("academy_id", id)
      .in("role", ["admin", "teacher"]);
    for (const p of staff ?? []) {
      const { error } = await admin.auth.admin.deleteUser(String(p.id));
      if (error && !error.message.toLowerCase().includes("not found")) {
        return NextResponse.json(
          { ok: false, message: `계정을 지우다 멈췄어요: ${error.message}` },
          { status: 500 }
        );
      }
      await admin.from("profiles").delete().eq("id", String(p.id));
    }

    const { error: delError } = await admin.from("academies").delete().eq("id", id);
    if (delError) {
      return NextResponse.json(
        { ok: false, message: `학원을 지우지 못했어요: ${delError.message}` },
        { status: 500 }
      );
    }
    return NextResponse.json({
      ok: true,
      message: `${academy.name}을(를) 지웠어요(계정 ${staff?.length ?? 0}개 함께).`,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "지우지 못했어요.";
    return NextResponse.json({ ok: false, message }, { status: 500 });
  }
}
