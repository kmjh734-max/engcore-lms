"use client";

import { useEffect, useMemo, useState } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button, ButtonLink } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/PageHeader";
import { FarewellReportDocument } from "@/components/reports/FarewellReportDocument";
import {
  buildFarewellMessage,
  FAREWELL_AREAS,
  suggestNextStep,
  type FarewellArea,
  type FarewellInput,
  type FarewellNeltSummary,
  type FarewellProgressRow,
} from "@/lib/reports/farewell-message";

type Which = "first" | "latest";

const EMPTY_PROGRESS: Record<FarewellArea, FarewellProgressRow> = {
  vocabulary: { material: "", level: "", note: "" },
  grammar: { material: "", level: "", note: "" },
  reading: { material: "", level: "", note: "" },
  listening: { material: "", level: "", note: "" },
};
const EMPTY_NEXT: Record<FarewellArea, string> = {
  vocabulary: "",
  grammar: "",
  reading: "",
  listening: "",
};

const PLACEHOLDER: Record<FarewellArea, { material: string; level: string; note: string }> = {
  vocabulary: { material: "능률VOCA 기본 2회독", level: "중2 수준", note: "" },
  grammar: { material: "내공영문법 2권 Unit 21 원급까지", level: "중2·3 문법 거의 마침", note: "" },
  reading: { material: "유형독해 2 마침", level: "중2 독해 마침", note: "" },
  listening: { material: "레벨 6까지 진행", level: "중3 수준", note: "레벨 통과 시험은 아직" },
};

const STORE_KEY = "farewell-draft:";

interface Draft {
  studentName: string;
  urls: Record<Which, string>;
  nelt: Record<Which, FarewellNeltSummary | null>;
  progress: Record<FarewellArea, FarewellProgressRow>;
  next: Record<FarewellArea, string>;
  closing: string;
}

function emptyDraft(name = ""): Draft {
  return {
    studentName: name,
    urls: { first: "", latest: "" },
    nelt: { first: null, latest: null },
    progress: structuredClone(EMPTY_PROGRESS),
    next: { ...EMPTY_NEXT },
    closing: "",
  };
}

function neltLine(s: FarewellNeltSummary | null): string {
  if (!s) return "";
  const lv = FAREWELL_AREAS.map(({ key, label }) => {
    const d = s.domains.find((x) => x.area === key);
    return d?.level ? `${label} ${d.level}` : null;
  }).filter(Boolean);
  return `${s.testDate ?? "날짜 없음"} · ${s.grade ?? ""} · ${lv.join(" / ")}`;
}

export function FarewellWorkspace({
  academyName,
  logoSrc,
}: {
  academyName: string;
  logoSrc?: string;
}) {
  const [draft, setDraft] = useState<Draft>(() => emptyDraft());
  const [loading, setLoading] = useState<Which | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [edited, setEdited] = useState(false);
  const [copied, setCopied] = useState(false);

  // 이름이 같으면 전에 쓰던 것을 이 브라우저에서 다시 불러온다
  function loadByName(name: string) {
    const n = name.trim();
    if (!n) return;
    try {
      const raw = localStorage.getItem(STORE_KEY + n);
      if (raw) {
        setDraft({ ...emptyDraft(n), ...(JSON.parse(raw) as Draft) });
        setEdited(false);
      }
    } catch {
      /* 무시 */
    }
  }

  useEffect(() => {
    const n = draft.studentName.trim();
    if (!n) return;
    try {
      localStorage.setItem(STORE_KEY + n, JSON.stringify(draft));
    } catch {
      /* 무시 */
    }
  }, [draft]);

  const input: FarewellInput | null = useMemo(
    () =>
      draft.studentName.trim()
        ? {
            studentName: draft.studentName.trim(),
            academyName,
            progress: draft.progress,
            first: draft.nelt.first,
            latest: draft.nelt.latest,
            next: draft.next,
            closing: draft.closing,
          }
        : null,
    [draft, academyName],
  );
  const built = useMemo(() => (input ? buildFarewellMessage(input) : ""), [input]);

  function savePdf() {
    if (!input) return;
    const prev = document.title;
    document.title = `${input.studentName}_학습정리리포트`;
    window.print();
    window.setTimeout(() => {
      document.title = prev;
    }, 500);
  }

  // 손으로 고치지 않았으면 칸을 바꿀 때마다 문자를 다시 만든다
  useEffect(() => {
    if (!edited) setMessage(built);
  }, [built, edited]);

  async function loadNelt(which: Which) {
    const url = draft.urls[which].trim();
    if (!url) return;
    setLoading(which);
    setError(null);
    try {
      const res = await fetch("/api/reports/farewell-nelt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.message ?? "NELT 결과를 읽지 못했어요.");
      const summary = data.summary as FarewellNeltSummary;
      setDraft((d) => {
        const nelt = { ...d.nelt, [which]: summary };
        // 최근 결과를 읽으면 비어 있는 「앞으로」 칸을 약한 영역으로 채운다
        const next = { ...d.next };
        if (which === "latest") {
          for (const { key } of FAREWELL_AREAS) {
            if (!next[key].trim()) next[key] = suggestNextStep(key, summary);
          }
        }
        return {
          ...d,
          studentName: d.studentName || data.studentName || "",
          nelt,
          next,
        };
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "NELT 결과를 읽지 못했어요.");
    } finally {
      setLoading(null);
    }
  }

  function setProgress(area: FarewellArea, field: keyof FarewellProgressRow, v: string) {
    setDraft((d) => ({
      ...d,
      progress: { ...d.progress, [area]: { ...d.progress[area], [field]: v } },
    }));
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div>
      <div className="no-print">
      <PageHeader
        title="마무리 안내"
        description="그만두는 학생의 학부모께 지금까지 한 학습, NELT 영역별 변화, 앞으로 할 학습을 정리해 보냅니다."
        action={
          <ButtonLink href="/admin/reports" variant="secondary">
            학습 리포트로
          </ButtonLink>
        }
      />

      {error ? (
        <div className="mb-4">
          <Alert variant="error">{error}</Alert>
        </div>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
        <div className="space-y-4">
          <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-card">
            <h2 className="text-sm font-bold text-slate-900">학생</h2>
            <label className="mt-3 block">
              <span className="ui-label">이름</span>
              <input
                className="ui-input"
                value={draft.studentName}
                onChange={(e) => setDraft((d) => ({ ...d, studentName: e.target.value }))}
                onBlur={(e) => loadByName(e.target.value)}
                placeholder="강예담"
              />
            </label>
            <p className="mt-1 text-xs text-slate-400">
              이 브라우저에 이름별로 저장돼요. 같은 이름을 넣으면 전에 쓰던 내용이 다시 나와요.
            </p>
          </section>

          <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-card">
            <h2 className="text-sm font-bold text-slate-900">NELT 결과 링크</h2>
            <div className="mt-3 space-y-3">
              {(
                [
                  ["first", "첫 시험 (첫 등원)"],
                  ["latest", "최근 시험"],
                ] as const
              ).map(([which, label]) => (
                <div key={which}>
                  <span className="ui-label">{label}</span>
                  <div className="flex gap-2">
                    <input
                      className="ui-input"
                      value={draft.urls[which]}
                      onChange={(e) =>
                        setDraft((d) => ({ ...d, urls: { ...d.urls, [which]: e.target.value } }))
                      }
                      placeholder="https://netutor.neflow.ai/s_url/?..."
                    />
                    <Button
                      variant="secondary"
                      onClick={() => loadNelt(which)}
                      disabled={loading !== null || !draft.urls[which].trim()}
                    >
                      {loading === which ? "읽는 중…" : "불러오기"}
                    </Button>
                  </div>
                  {draft.nelt[which] ? (
                    <p className="mt-1 text-xs text-slate-500">{neltLine(draft.nelt[which])}</p>
                  ) : null}
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-card">
            <h2 className="text-sm font-bold text-slate-900">지금까지 마친 학습</h2>
            <div className="mt-3 space-y-3">
              {FAREWELL_AREAS.map(({ key, label }) => (
                <div key={key} className="grid gap-2 sm:grid-cols-[48px_minmax(0,2fr)_minmax(0,1.3fr)_minmax(0,1.3fr)] sm:items-center">
                  <span className="text-sm font-semibold text-slate-700">{label}</span>
                  <input
                    className="ui-input"
                    value={draft.progress[key].material}
                    onChange={(e) => setProgress(key, "material", e.target.value)}
                    placeholder={PLACEHOLDER[key].material}
                    aria-label={`${label} 교재·진도`}
                  />
                  <input
                    className="ui-input"
                    value={draft.progress[key].level}
                    onChange={(e) => setProgress(key, "level", e.target.value)}
                    placeholder={PLACEHOLDER[key].level}
                    aria-label={`${label} 수준`}
                  />
                  <input
                    className="ui-input"
                    value={draft.progress[key].note}
                    onChange={(e) => setProgress(key, "note", e.target.value)}
                    placeholder={PLACEHOLDER[key].note || "덧붙일 말"}
                    aria-label={`${label} 덧붙일 말`}
                  />
                </div>
              ))}
            </div>
            <p className="mt-2 text-xs text-slate-400">교재·진도 / 수준 / 덧붙일 말. 교재를 비운 영역은 문자에서 빠져요.</p>
          </section>

          <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-card">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">앞으로 이어 가면 좋은 학습</h2>
              <Button
                size="sm"
                variant="ghost"
                disabled={!draft.nelt.latest}
                onClick={() =>
                  setDraft((d) => ({
                    ...d,
                    next: Object.fromEntries(
                      FAREWELL_AREAS.map(({ key }) => [key, suggestNextStep(key, d.nelt.latest)]),
                    ) as Record<FarewellArea, string>,
                  }))
                }
              >
                최근 NELT 약한 곳으로 다시 채우기
              </Button>
            </div>
            <div className="mt-3 space-y-2">
              {FAREWELL_AREAS.map(({ key, label }) => (
                <div key={key} className="grid gap-2 sm:grid-cols-[48px_minmax(0,1fr)] sm:items-start">
                  <span className="pt-2 text-sm font-semibold text-slate-700">{label}</span>
                  <textarea
                    className="ui-input min-h-[56px]"
                    value={draft.next[key]}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, next: { ...d.next, [key]: e.target.value } }))
                    }
                    aria-label={`${label} 앞으로 할 학습`}
                  />
                </div>
              ))}
            </div>
            <label className="mt-3 block">
              <span className="ui-label">맺음말 (비우면 기본 문장)</span>
              <textarea
                className="ui-input min-h-[56px]"
                value={draft.closing}
                onChange={(e) => setDraft((d) => ({ ...d, closing: e.target.value }))}
              />
            </label>
          </section>
        </div>

        <section className="flex flex-col rounded-lg border border-slate-200 bg-white p-4 shadow-card xl:sticky xl:top-4 xl:h-[calc(100vh-140px)]">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">안내 문자 (리포트 PDF와 함께)</h2>
            {edited ? (
              <button
                type="button"
                className="text-xs font-semibold text-brand-700 hover:underline"
                onClick={() => setEdited(false)}
              >
                칸 내용으로 다시 만들기
              </button>
            ) : null}
          </div>
          <textarea
            className="ui-input mt-3 min-h-[300px] flex-1 font-[inherit] text-sm leading-relaxed"
            value={message}
            onChange={(e) => {
              setMessage(e.target.value);
              setEdited(true);
            }}
            placeholder="이름을 넣으면 문자가 여기 만들어져요."
          />
          <div className="mt-3 flex items-center justify-between gap-2">
            <span className="text-xs tabular-nums text-slate-400">{message.length}자</span>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={savePdf} disabled={!input}>
                리포트 PDF 저장
              </Button>
              <Button onClick={copy} disabled={!message}>
                {copied ? "복사했어요" : "문자 복사"}
              </Button>
            </div>
          </div>
        </section>
      </div>

      <h2 className="mb-2 mt-6 text-sm font-bold text-slate-900">상세 리포트 미리보기 (A4 두 쪽)</h2>
      </div>
      {input ? (
        <div className="overflow-x-auto rounded-lg bg-slate-100 py-6 print:bg-white print:py-0">
          <div id="a4-print-root">
            <FarewellReportDocument input={input} logoSrc={logoSrc} />
          </div>
        </div>
      ) : (
        <p className="no-print rounded-lg bg-slate-50 px-4 py-10 text-center text-sm text-slate-400">
          이름을 넣으면 리포트가 여기 만들어져요.
        </p>
      )}
    </div>
  );
}
