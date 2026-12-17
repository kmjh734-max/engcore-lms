import type { Metadata } from "next";
import { FarewellWebReport } from "@/components/reports/FarewellWebReport";
import { lookupFarewellShare } from "@/lib/reports/farewell-share";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ token: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { token } = await params;
  const lookup = await lookupFarewellShare(token);
  if (lookup.status !== "ok") {
    return { title: "학습 정리 리포트", robots: { index: false, follow: false } };
  }
  const title = `${lookup.input.studentName} 학생 학습 정리 리포트`;
  return {
    title: `${title} | ${lookup.academy.name}`,
    description: "지금까지의 학습과 NELT 영역별 변화, 앞으로 이어 가면 좋은 학습을 정리했습니다.",
    robots: { index: false, follow: false },
    openGraph: { type: "website", locale: "ko_KR", siteName: lookup.academy.name, title },
  };
}

export default async function FarewellSharePage({ params }: PageProps) {
  const { token } = await params;
  const lookup = await lookupFarewellShare(token);
  if (lookup.status !== "ok") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-white px-6 text-center">
        <p className="text-sm text-slate-500">
          {lookup.status === "expired" ? "기간이 지난 리포트입니다." : "리포트를 찾을 수 없습니다."}
        </p>
      </main>
    );
  }
  return (
    <main className="min-h-screen bg-[#16181d]">
      <div className="mx-auto w-full max-w-[480px] bg-white">
        <FarewellWebReport
          input={lookup.input}
          logoSrc={lookup.academy.logoUrl || undefined}
          theme="ink"
        />
      </div>
    </main>
  );
}
