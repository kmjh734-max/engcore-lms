"use client";

import { useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/layout/NavIcon";
import { Button } from "@/components/ui/Button";
import { NeltShareActions } from "@/components/nelt/NeltShareActions";
import { NeltGrowthReportC } from "@/components/nelt/NeltGrowthReportC";
import type { NeltGrowthAnalysis } from "@/lib/nelt/compare/types";
import { askCreditConfirm } from "@/lib/credits/confirm-store";
import {
  applyAiNarratives,
  type NeltAiNarratives,
} from "@/lib/nelt/generate-report-narratives";

interface NeltGrowthReportViewProps {
  analysis: NeltGrowthAnalysis;
  role: "admin" | "teacher";
  /** 학부모 공개 페이지 — 공유/편집 UI 숨김 */
  parentView?: boolean;
  /**
   * @deprecated 자동 AI 호출을 제거함. analysis.aiNarratives 사용.
   */
  narrativesReady?: boolean;
  /** 리포트 머리에 넣을 학원 이름·로고 */
  academyName?: string;
  logoUrl?: string;
}

export function NeltGrowthReportView({
  analysis,
  parentView = false,
  academyName,
  logoUrl,
}: NeltGrowthReportViewProps) {
  const [ai, setAi] = useState<NeltAiNarratives | null>(
    analysis.aiNarratives ?? null
  );
  const [aiLoading, setAiLoading] = useState(false);
  const [aiStatus, setAiStatus] = useState<string | null>(null);
  const [aiProgress, setAiProgress] = useState(0);
  const [aiElapsed, setAiElapsed] = useState(0);

  const displayAnalysis = useMemo(
    () => (ai ? applyAiNarratives(analysis, ai) : analysis),
    [analysis, ai]
  );



  const reportAnalysis = useMemo(
    () => (ai ? { ...analysis, aiNarratives: ai } : analysis),
    [analysis, ai]
  );
  const shareAnalysis = useMemo(
    () => (ai ? { ...displayAnalysis, aiNarratives: ai } : displayAnalysis),
    [displayAnalysis, ai]
  );

  async function loadNarratives(force = false) {
    if (parentView) return;
    setAiLoading(true);
    setAiStatus(null);
    setAiProgress(8);
    setAiElapsed(0);
    try {
      if (!(await askCreditConfirm({
        title: "성장 리포트 서술",
        description: "회차별 성적을 견줘 학생에게 보여 줄 서술을 만듭니다. 한 번 만들면 저장되어 다시 열 때는 값이 들지 않습니다.",
        items: [{ feature: "nelt_report_narratives", quantity: 1 }],
      }))) return;
      const res = await fetch("/api/nelt/report-narratives", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentName: analysis.studentName,
          analysis,
          force,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok || !json.narratives) {
        throw new Error(json.message ?? "리포트 문장을 쓰지 못했어요.");
      }
      setAiProgress(100);
      setAi(json.narratives as NeltAiNarratives);
      if (json.source === "ai") {
        setAiStatus("리포트 문장을 새로 썼어요.");
      } else if (json.source === "cache") {
        setAiStatus("저장된 문장을 불러왔어요.");
      } else {
        setAiStatus(
          json.message
            ? `기본 문장을 보여 드려요. (${json.message})`
            : "기본 문장을 보여 드려요."
        );
      }
    } catch (e) {
      setAiStatus(e instanceof Error ? e.message : "리포트 문장을 쓰지 못했어요.");
    } finally {
      setAiLoading(false);
      setAiProgress(0);
      setAiElapsed(0);
    }
  }

  useEffect(() => {
    if (!aiLoading) return;
    const started = Date.now();
    const tick = window.setInterval(() => {
      const sec = Math.floor((Date.now() - started) / 1000);
      setAiElapsed(sec);
      setAiProgress((p) => (p >= 92 ? p : Math.min(92, p + (sec < 5 ? 3 : 1.5))));
    }, 400);
    return () => window.clearInterval(tick);
  }, [aiLoading]);

  useEffect(() => {
    if (parentView) return;
    if (analysis.aiNarratives) {
      setAi(analysis.aiNarratives);
    }
    // 자동 호출 금지 — 「문장 다시 쓰기」에서만 생성
  }, [analysis.aiNarratives, parentView]);

  return (
    <div className="space-y-4">
      {!parentView && (
        <div className="print:hidden flex flex-wrap items-center justify-end gap-2">
          {aiStatus && (
            <span className="mr-auto text-xs text-slate-500">{aiStatus}</span>
          )}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={aiLoading}
            onClick={() => void loadNarratives(true)}
          >
            <Icon
              name="rotate"
              size={14}
              className={aiLoading ? "animate-spin" : ""}
            />
            {aiLoading
              ? `리포트 문장을 쓰고 있어요… ${Math.max(1, Math.round(aiProgress))}%`
              : "문장 다시 쓰기"}
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => window.print()}
          >
            <Icon name="download" size={14} />
            PDF 저장
          </Button>
        </div>
      )}

      {aiLoading && (
        <div className="print:hidden rounded-xl border border-[#c9dbf5] bg-[#edf4ff] px-4 py-3.5 text-[#244a78]">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold">
            <span>리포트 문장을 쓰고 있어요…</span>
            <span className="tabular-nums text-xs font-bold opacity-80">
              {Math.max(1, Math.round(aiProgress))}%
            </span>
          </div>
          <div className="mt-2.5 h-2.5 overflow-hidden rounded-full bg-white/90">
            <div
              className="h-full rounded-full bg-[#244a78] transition-[width] duration-300 ease-out"
              style={{ width: `${Math.min(100, Math.max(4, aiProgress))}%` }}
            />
          </div>
        </div>
      )}

      <NeltGrowthReportC
        analysis={reportAnalysis}
        academyName={academyName}
        logoUrl={logoUrl}
      />

      {!parentView && (
        <section className="print:hidden">
          <h3 className="mb-3.5 mt-6 flex items-center gap-2 text-lg font-bold text-[#172033]">
            <span className="inline-block h-5 w-1.5 rounded-lg bg-[#f28c28]" />
            학부모께 보내기
          </h3>
          <NeltShareActions
            studentName={analysis.studentName}
            academyName={academyName}
            analysis={shareAnalysis}
          />
        </section>
      )}
    </div>
  );
}
