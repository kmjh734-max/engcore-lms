"use client";

import { useEffect, useMemo, useState } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button, ButtonLink } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/PageHeader";
import { shareReportViaKakao } from "@/lib/kakao/share-report";
import { FarewellWebReport } from "@/components/reports/FarewellWebReport";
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
  listening: { material: "레벨 6까지 진행", level: "중3 수준", note: "" },
};

const STORE_KEY = "farewell-draft:";

interface SavedItem {
  studentName: string;
  input: FarewellInput;
  parentMessage: string;
  shareUrl: string;
  createdAt: string;
}

/** 저장 여부를 견줄 때 작성일은 빼고 본다 */
function stripIssued(i: FarewellInput): Omit<FarewellInput, "issuedAt"> {
  const { issuedAt: _issued, ...rest } = i;
  void _issued;
  return rest;
}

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
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  /** 마지막으로 저장한 리포트 내용 — 지금 칸과 다르면 「저장 안 함」 */
  const [savedJson, setSavedJson] = useState<string | null>(null);
  const [saved, setSaved] = useState<SavedItem[]>([]);
  const [kakaoBusy, setKakaoBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  async function loadSaved() {
    try {
      const res = await fetch("/api/reports/farewell-share");
      const data = await res.json();
      if (res.ok && data.ok) setSaved(data.items as SavedItem[]);
    } catch {
      /* 목록 없이도 쓸 수 있다 */
    }
  }
  useEffect(() => {
    void loadSaved();
  }, []);

  function pickSaved(name: string) {
    const it = saved.find((x) => x.studentName === name);
    if (!it) return;
    const inp = it.input;
    setDraft({
      ...emptyDraft(inp.studentName),
      nelt: { first: inp.first, latest: inp.latest },
      progress: { ...structuredClone(EMPTY_PROGRESS), ...inp.progress },
      next: { ...EMPTY_NEXT, ...inp.next },
      closing: inp.closing ?? "",
    });
    setShareUrl(it.shareUrl);
    setSavedJson(JSON.stringify(stripIssued(inp)));
    if (it.parentMessage) {
      setMessage(it.parentMessage);
      setEdited(true);
    } else {
      setEdited(false);
    }
  }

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

  const dirty = Boolean(input && savedJson !== JSON.stringify(stripIssued(input)));

  /** 문자 끝 「드림」 앞에 리포트 링크 줄을 넣는다(이미 있으면 바꾼다) */
  function withLink(m: string, url: string, academy: string): string {
    const body = m.replace(/\n*\[리포트 보기\][^\n]*\n?/g, "\n");
    const tail = `${academy} 드림`;
    const line = `[리포트 보기] ${url}`;
    return body.includes(tail)
      ? body.replace(tail, `${line}\n\n${tail}`).replace(/\n{3,}/g, "\n\n")
      : `${body.trimEnd()}\n\n${line}`;
  }

  async function makeLink(): Promise<{ url: string; msg: string } | null> {
    if (!input) return null;
    setSharing(true);
    setError(null);
    try {
      const res = await fetch("/api/reports/farewell-share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          input: { ...input, issuedAt: new Date().toISOString() },
          parentMessage: withLink(message, shareUrl ?? "", input.academyName),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.message ?? "링크를 만들지 못했어요.");
      const url = data.shareUrl as string;
      const msg = withLink(message, url, input.academyName);
      setShareUrl(url);
      setSavedJson(JSON.stringify(stripIssued(input)));
      setMessage(msg);
      setEdited(true);
      void loadSaved();
      return { url, msg };
    } catch (e) {
      setError(e instanceof Error ? e.message : "링크를 만들지 못했어요.");
      return null;
    } finally {
      setSharing(false);
    }
  }

  /** 카톡으로 보내기 — 저장 안 한 내용이 있으면 먼저 저장하고, 문자 그대로 카카오톡 공유 창을 연다 */
  async function sendKakao() {
    if (!input) return;
    setStatus(null);
    let url = shareUrl;
    let msg = message;
    if (!url || dirty) {
      const r = await makeLink();
      if (!r) return;
      url = r.url;
      msg = r.msg;
    } else if (!msg.includes(url)) {
      msg = withLink(msg, url, input.academyName);
      setMessage(msg);
    }
    setKakaoBusy(true);
    try {
      const result = await shareReportViaKakao({
        studentName: input.studentName,
        periodLabel: "학습 정리",
        shareUrl: url,
        pasteMessage: msg,
        academyName: input.academyName,
        logoSrc,
        feedTitle: `${input.studentName} 학생 학습 정리 리포트`,
        buttonTitle: "리포트 보기",
      });
      if (result.ok) setStatus("카카오톡 창이 열렸어요. 보낼 대화방을 골라 주세요.");
      else if (result.fallback) setStatus(result.message || "글을 복사했어요. 카카오톡 채팅창에 붙여 넣어 주세요.");
      else setError(result.message);
    } finally {
      setKakaoBusy(false);
    }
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
            {saved.length > 0 ? (
              <label className="mt-3 block">
                <span className="ui-label">저장된 학생</span>
                <select
                  className="ui-select"
                  value=""
                  onChange={(e) => pickSaved(e.target.value)}
                >
                  <option value="">이름을 고르면 저장한 내용이 나와요</option>
                  {saved.map((it) => (
                    <option key={it.studentName} value={it.studentName}>
                      {it.studentName}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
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
              새 학생은 이름부터 넣으세요. 「저장하고 링크 만들기」를 누르면 위 목록에 남아요.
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
                <div key={key} className="grid gap-2 sm:grid-cols-[48px_minmax(0,2fr)_minmax(0,1.3fr)] sm:items-center">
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

                </div>
              ))}
            </div>
            <p className="mt-2 text-xs text-slate-400">교재·진도 / 지금 수준. 교재를 비운 영역은 리포트에서 빠져요.</p>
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
            <h2 className="text-sm font-bold text-slate-900">안내 문자 (리포트 링크와 함께)</h2>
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
              <Button variant="secondary" onClick={makeLink} disabled={!input || sharing || (Boolean(shareUrl) && !dirty)}>
                {sharing ? "저장 중…" : shareUrl ? (dirty ? "고친 내용 저장" : "저장됨") : "저장하고 링크 만들기"}
              </Button>
              <Button variant="secondary" onClick={copy} disabled={!message}>
                {copied ? "복사했어요" : "문자 복사"}
              </Button>
              <Button onClick={sendKakao} disabled={!input || sharing || kakaoBusy}>
                {kakaoBusy ? "여는 중…" : "카톡으로 보내기"}
              </Button>
            </div>
          </div>
          {status ? <p className="mt-2 text-xs font-semibold text-emerald-700">{status}</p> : null}
          {shareUrl ? (
            <p className="mt-2 break-all text-xs text-slate-500">
              링크:{" "}
              <a href={shareUrl} target="_blank" rel="noreferrer" className="font-semibold text-brand-700 hover:underline">
                {shareUrl}
              </a>
            </p>
          ) : null}
        </section>
      </div>

      <div className="mb-3 mt-6 flex items-center gap-3">
        <h2 className="text-sm font-bold text-slate-900">학부모가 휴대폰으로 보는 리포트</h2>
      </div>
      {input ? (
        <div className="flex justify-center rounded-lg bg-slate-100 py-8">
          <div data-farewell-phone className="w-[390px] overflow-hidden rounded-[28px] border border-slate-300 bg-white shadow-xl">
            <FarewellWebReport input={input} logoSrc={logoSrc} />
          </div>
        </div>
      ) : (
        <p className="rounded-lg bg-slate-50 px-4 py-10 text-center text-sm text-slate-400">
          이름을 넣으면 리포트가 여기 만들어져요.
        </p>
      )}
    </div>
  );
}
