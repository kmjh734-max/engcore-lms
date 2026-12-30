import { redirect } from "next/navigation";

/** 옛 주소. 특강 일정표는 따로 메뉴로 옮겼다(2026-12-30). */
export default async function OldSpecialPlanPage({ searchParams }: { searchParams: Promise<{ id?: string; p?: string }> }) {
  const sp = await searchParams;
  redirect(`/admin/special-plans?${new URLSearchParams({ p: sp.p === "word" ? "word" : "winter", ...(sp.id ? { id: sp.id } : {}) })}`);
}
