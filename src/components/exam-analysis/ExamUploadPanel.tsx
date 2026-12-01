"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { pdfFileToJpegFiles } from "@/lib/student-records/client-pdf-render";
import { askCreditConfirm } from "@/lib/credits/confirm-store";

type Step = "idle" | "preparing" | "reading" | "analyzing" | "failed";

const fileToDataUrl = (f: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(f);
  });

async function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = dataUrl;
  await img.decode();
  return img;
}

/** 큰 사진은 긴 변 2400px 이하 JPEG로 줄인다 */
async function toJpeg(dataUrl: string, maxEdge = 2400): Promise<string> {
  const img = await loadImage(dataUrl);
  const scale = Math.min(1, maxEdge / Math.max(img.width, img.height));
  if (scale === 1 && dataUrl.startsWith("data:image/jpeg") && dataUrl.length < 2_500_000) return dataUrl;
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * scale);
  c.height = Math.round(img.height * scale);
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.85);
}

/** 쪽을 왼쪽·오른쪽 단으로 (가운데를 조금 겹치게) */
async function splitHalves(dataUrl: string): Promise<[string, string]> {
  const img = await loadImage(dataUrl);
  const cut = (x0: number, x1: number) => {
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * (x1 - x0));
    c.height = img.height;
    c.getContext("2d")!.drawImage(img, img.width * x0, 0, c.width, img.height, 0, 0, c.width, img.height);
    return c.toDataURL("image/jpeg", 0.85);
  };
  return [cut(0, 0.53), cut(0.47, 1)];
}

async function postJson(url: string, body: unknown) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string; id?: string; complete?: boolean };
  if (!res.ok || !data.ok) throw new Error(data.message ?? `요청 실패 (${res.status})`);
  return data;
}

/** 시험지 올리기: 쪽 그림으로 바꿔 한 쪽씩 읽히고, 다 읽으면 분석한다 */
export function ExamUploadPanel({ basePath }: { basePath: string }) {
  const router = useRouter();
  const [files, setFiles] = useState<File[]>([]);
  const [meta, setMeta] = useState({ schoolName: "", grade: "", examLabel: "" });
  const [matchMaterials, setMatchMaterials] = useState(true);
  const [step, setStep] = useState<Step>("idle");
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [message, setMessage] = useState<string | null>(null);
  /*
   * 시험지 여러 개를 한꺼번에(파일 하나 = 시험지 하나) — 선생님 2026-12-02 「여러 기출을 입력할 수 있게, 시험지를 여러 개
   * 업로드해서」. 같은 학교 기출을 여럿 넣어 두면 동형모의고사가 「함께 볼 기출」로 서술형 꼴을 더 넓게 고른다.
   */
  const [multi, setMulti] = useState(false);
  const [labels, setLabels] = useState<Record<number, string>>({});
  const [examNo, setExamNo] = useState({ done: 0, total: 0 });
  const busy = step !== "idle" && step !== "failed";
  const fileLabel = (i: number) => labels[i] ?? files[i]?.name.replace(/\.[^.]+$/, "") ?? "";

  /** 파일들을 쪽 그림으로 (원본은 서버에 남기지 않는다) */
  async function toPages(list: File[]): Promise<string[]> {
    const pages: string[] = [];
    for (const f of list) {
      if (f.type === "application/pdf" || /\.pdf$/i.test(f.name)) {
        const jpgs = await pdfFileToJpegFiles(f, {
          maxPages: 20,
          onProgress: (cur, total) => setProgress({ done: cur, total }),
        });
        for (const j of jpgs) pages.push(await fileToDataUrl(j));
      } else if (f.type.startsWith("image/")) {
        pages.push(await toJpeg(await fileToDataUrl(f)));
      }
    }
    return pages;
  }

  /** 쪽 그림 한 벌 = 시험지 하나를 읽히고 분석한다. 분석 id를 돌려준다 */
  async function analyzeOne(pages: string[], m: typeof meta): Promise<string> {
    const { id } = await postJson("/api/exam-analysis", { pageCount: pages.length, ...m, matchMaterials });
    setStep("reading");
    setProgress({ done: 0, total: pages.length });
    let next = 0;
    let done = 0;
    const worker = async () => {
      while (next < pages.length) {
        const i = next++;
        const r = await postJson(`/api/exam-analysis/${id}/pages`, { pageNo: i + 1, image: pages[i] });
        if (!r.complete) {
          await postJson(`/api/exam-analysis/${id}/pages`, { pageNo: i + 1, halves: await splitHalves(pages[i]!) });
        }
        done++;
        setProgress({ done, total: pages.length });
      }
    };
    await Promise.all(Array.from({ length: Math.min(6, pages.length) }, () => worker()));
    setStep("analyzing");
    await postJson(`/api/exam-analysis/${id}/analyze`, {});
    return id!;
  }

  async function startMulti() {
    setMessage(null);
    setStep("preparing");
    try {
      const sets: string[][] = [];
      for (const f of files) {
        const pages = await toPages([f]);
        if (pages.length === 0) throw new Error(`「${f.name}」은 PDF나 사진이 아니에요.`);
        if (pages.length > 20) throw new Error(`「${f.name}」이 20쪽을 넘어요.`);
        sets.push(pages);
      }
      const go = await askCreditConfirm({
        title: "시험 분석",
        description: "올린 시험지마다 따로 읽어 문항 차례와 배점, 출처를 정리합니다. 같은 학교 기출은 동형모의고사에서 함께 볼 수 있습니다.",
        subject: `시험지 ${sets.length}개`,
        items: [{ feature: "school_exam_analysis", quantity: sets.length }],
        sample: "exam_mock",
      });
      if (!go) { setStep("idle"); return; }
      for (let k = 0; k < sets.length; k++) {
        setExamNo({ done: k, total: sets.length });
        await analyzeOne(sets[k]!, { ...meta, examLabel: fileLabel(k) || meta.examLabel });
      }
      setExamNo({ done: sets.length, total: sets.length });
      router.push(basePath);
      router.refresh();
    } catch (e) {
      setStep("failed");
      setMessage(e instanceof Error ? e.message : "분석하지 못했어요.");
    }
  }

  async function start() {
    if (files.length === 0) return;
    if (multi && files.length > 1) return startMulti();
    setMessage(null);
    setStep("preparing");
    try {
      // 1) 쪽 그림 만들기 (원본은 서버에 남기지 않는다)
      const pages: string[] = [];
      for (const f of files) {
        if (f.type === "application/pdf" || /\.pdf$/i.test(f.name)) {
          const jpgs = await pdfFileToJpegFiles(f, {
            maxPages: 20,
            onProgress: (cur, total) => setProgress({ done: cur, total }),
          });
          for (const j of jpgs) pages.push(await fileToDataUrl(j));
        } else if (f.type.startsWith("image/")) {
          pages.push(await toJpeg(await fileToDataUrl(f)));
        }
      }
      if (pages.length === 0) throw new Error("PDF나 사진 파일을 올려 주세요.");
      if (pages.length > 20) throw new Error("시험지는 20쪽까지 올릴 수 있어요.");

      // 분석하면 크레딧이 나간다. 올린 시험지가 맞는지 보고 한 번 더 묻는다.
      const go = await askCreditConfirm({
        title: "시험 분석",
        description: "올린 시험지를 읽어 문항 차례와 배점, 출처를 정리합니다. 이 결과로 동형모의고사도 만들 수 있습니다.",
        subject: `올린 시험지 ${pages.length}쪽`,
        items: [{ feature: "school_exam_analysis", quantity: 1 }],
        sample: "exam_mock",
      });
      if (!go) { setStep("idle"); return; }

      const { id } = await postJson("/api/exam-analysis", { pageCount: pages.length, ...meta, matchMaterials });
      setStep("reading");
      setProgress({ done: 0, total: pages.length });

      /*
       * 2) 쪽을 한꺼번에 읽는다. 세 쪽씩 읽던 것을 여섯 쪽으로 늘렸다(실측 2026-09-20:
       *    7쪽 시험지 23초 → 11초). 한 쪽 읽는 데 8~10초라 동시에 읽을수록 그대로 줄어든다.
       */
      let next = 0;
      let done = 0;
      const worker = async () => {
        while (next < pages.length) {
          const i = next++;
          const r = await postJson(`/api/exam-analysis/${id}/pages`, { pageNo: i + 1, image: pages[i] });
          if (!r.complete) {
            await postJson(`/api/exam-analysis/${id}/pages`, { pageNo: i + 1, halves: await splitHalves(pages[i]!) });
          }
          done++;
          setProgress({ done, total: pages.length });
        }
      };
      await Promise.all(Array.from({ length: Math.min(6, pages.length) }, () => worker()));

      // 3) 문항표·보고서
      setStep("analyzing");
      await postJson(`/api/exam-analysis/${id}/analyze`, {});
      router.push(`${basePath}/${id}`);
      router.refresh();
    } catch (e) {
      setStep("failed");
      setMessage(e instanceof Error ? e.message : "분석하지 못했어요.");
    }
  }

  const input = "ui-input h-9 w-full text-sm";
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="text-base font-bold text-slate-900">시험지 올리기</h2>
      <p className="mt-1 text-sm text-slate-500">
        학교 시험지 PDF나 사진을 올리면 문항마다 유형·난이도·배점을 정리해 보고서로 만들어요. 학생이 푼 시험지도 괜찮아요.
      </p>

      <label className="mt-4 flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-7 text-center hover:border-brand-400 transition-colors">
        <input
          id="exam-files"
          type="file"
          accept="application/pdf,image/*"
          multiple
          disabled={busy}
          className="sr-only"
          onChange={(e) => setFiles((prev) => [...prev, ...Array.from(e.target.files ?? [])])}
        />
        <div className="flex flex-col items-center gap-1.5">
          <span className="text-sm font-bold text-slate-800 bg-white px-4 py-2 rounded-lg shadow-sm border border-slate-200 cursor-pointer hover:border-brand-300">
            PDF 또는 사진 고르기 (여러 장 추가 가능)
          </span>
          <span className="text-xs text-slate-500 mt-1">
            여러 장이면 쪽 순서대로 한꺼번에 고르거나 여러 번 추가하세요. (한글 HWP는 PDF로 저장)
          </span>
          <span className="text-[11.5px] font-medium text-brand-600 mt-0.5">
            ※ 스캔본이나 사진은 한 장당 5MB 이하로 올려주세요.
          </span>
        </div>
      </label>

      {files.length > 0 && (
        <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-700">올릴 파일 ({files.length}개)</span>
            <button type="button" onClick={(e) => { e.preventDefault(); setFiles([]); }} className="text-xs text-slate-500 hover:text-red-500 underline">
              전체 비우기
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {files.map((f, i) => (
              <div key={i} className="flex items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded border border-slate-200 text-xs">
                {multi ? (
                  <input
                    aria-label={`${f.name} 시험 이름`}
                    className="ui-input h-7 min-w-0 flex-1 text-xs"
                    value={fileLabel(i)}
                    disabled={busy}
                    placeholder="시험 이름 (예: 2026 1학기 기말)"
                    onChange={(e) => setLabels({ ...labels, [i]: e.target.value })}
                  />
                ) : (
                  <span className="truncate text-slate-700 font-medium pr-2">{f.name} <span className="text-slate-400 font-normal">({Math.round(f.size / 1024)}KB)</span></span>
                )}
                <button type="button" onClick={(e) => { e.preventDefault(); setFiles(prev => prev.filter((_, idx) => idx !== i)); setLabels({}); }} className="text-slate-400 hover:text-red-500 px-1">
                  ✕
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <label className="mt-3 flex cursor-pointer items-start gap-2 text-sm text-slate-700">
        <input
          id="exam-multi"
          type="checkbox"
          className="mt-0.5 h-4 w-4 accent-brand-600"
          checked={multi}
          disabled={busy}
          onChange={(e) => setMulti(e.target.checked)}
        />
        <span>
          시험지 여러 개를 한꺼번에 (파일 하나 = 시험지 하나)
          <span className="block text-xs text-slate-500">
            같은 학교의 다른 학기·다른 해 기출을 함께 올려 두면, 동형모의고사를 만들 때 「함께 볼 기출」로 서술형 꼴을 더 넓게 골라요. 시험지마다 따로 분석해요.
          </span>
        </span>
      </label>

      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        <input id="exam-school" className={input} placeholder="학교 (비우면 시험지에서 읽어요)" value={meta.schoolName} disabled={busy}
          onChange={(e) => setMeta({ ...meta, schoolName: e.target.value })} />
        <input id="exam-grade" className={input} placeholder="학년 (예: 1)" value={meta.grade} disabled={busy}
          onChange={(e) => setMeta({ ...meta, grade: e.target.value })} />
        <input id="exam-label" className={input} placeholder={multi ? "시험 이름은 파일마다 위에서" : "시험 (예: 2026 1학기 중간)"} value={meta.examLabel} disabled={busy || multi}
          onChange={(e) => setMeta({ ...meta, examLabel: e.target.value })} />
      </div>

      <label className="mt-3 flex cursor-pointer items-start gap-2 text-sm text-slate-700">
        <input
          id="exam-match"
          type="checkbox"
          className="mt-0.5 h-4 w-4 accent-brand-600"
          checked={matchMaterials}
          disabled={busy}
          onChange={(e) => setMatchMaterials(e.target.checked)}
        />
        <span>
          우리 학원 수업자료와 대조하기
          <span className="block text-xs text-slate-500">시험 지문이 수업자료에 넣어 둔 지문과 같으면 &lsquo;수업자료 적중&rsquo; 문항으로 보여 줘요.</span>
        </span>
      </label>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={start}
          disabled={busy || files.length === 0}
          className="inline-flex h-10 items-center rounded-lg bg-brand-600 px-5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
        >
          {busy
            ? "분석 중…"
            : multi && files.length > 1
              ? `시험지 ${files.length}개 분석하기 · ${(3000 * files.length).toLocaleString()}크레딧`
              : "분석하기 · 3,000크레딧"}
        </button>
        {step === "preparing" ? (
          <span className="text-sm text-slate-600">
            쪽을 준비하는 중{progress.total ? ` ${progress.done}/${progress.total}쪽` : "…"}
          </span>
        ) : null}
        {step === "reading" ? (
          <span className="text-sm text-slate-600">
            {examNo.total > 1 ? `시험지 ${examNo.done + 1}/${examNo.total} · ` : ""}시험지 읽는 중 {progress.done}/{progress.total}쪽
          </span>
        ) : null}
        {step === "analyzing" ? (
          <span className="text-sm text-slate-600">문항표 만드는 중 · 보통 1분 남짓 걸려요</span>
        ) : null}
        {message ? <span className="text-sm text-red-600">{message}</span> : null}
      </div>
      {step === "reading" ? (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${(progress.done / Math.max(1, progress.total)) * 100}%` }} />
        </div>
      ) : null}
    </section>
  );
}
