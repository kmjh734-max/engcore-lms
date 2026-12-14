"use client";

import Link from "next/link";
import { useEffect } from "react";

/**
 * 없는 주소. 구글 앱처럼 검색에 남은 옛 주소로 들어와 로그인하면 그 주소로 돌아가 404가 떴다
 * (선생님 2026-12-14, 학생 박승준). 빈 영어 화면 대신 첫 화면으로 데려간다 — 「/」는 로그인했으면
 * 역할별 첫 화면, 아니면 로그인으로 보낸다.
 */
export default function NotFound() {
  useEffect(() => {
    const t = setTimeout(() => window.location.replace("/"), 1500);
    return () => clearTimeout(t);
  }, []);
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
        <p className="text-base font-bold text-slate-900">없는 주소예요</p>
        <p className="mt-2 text-sm text-slate-500">잠시 뒤 첫 화면으로 이동해요.</p>
        <Link
          href="/"
          className="mt-5 inline-block rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
        >
          첫 화면으로
        </Link>
      </div>
    </main>
  );
}
