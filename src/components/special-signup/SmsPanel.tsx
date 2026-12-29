"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { cancelSmsAction, sendNoticeAction } from "@/app/admin/marketing/special-signups/actions";
import { Button } from "@/components/ui/Button";
import { fillNotice, MAX_BYTES, NOTICE_TEMPLATES, smsBytes, smsCost } from "@/lib/special-signup/sms-text";
import type { SmsLog, SmsWorker } from "@/lib/special-signup/sms";
import { PROGRAMS, type SignupRow } from "@/lib/special-signup/types";

type Student = { id: string; name: string; grade: string };
const KIND: Record<string, string> = { receipt: "접수 안내", alert: "새 신청 알림", notice: "안내 문자" };
const won = (n: number) => `${Math.ceil(n).toLocaleString("ko-KR")}원`;

/** 특강 문자: 신청한 학생이나 재원생을 골라 보낸다. 접수 안내와 새 신청 알림은 신청이 들어올 때 자동으로 나간다. */
export function SmsPanel({ rows, students, logs, worker }: { rows: SignupRow[]; students: Student[]; logs: SmsLog[]; worker: SmsWorker | null }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [source, setSource] = useState<"signup" | "student">(rows.length ? "signup" : "student");
  const [filter, setFilter] = useState("all");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [to, setTo] = useState<"parent" | "student">("parent");
  const [text, setText] = useState<string>(NOTICE_TEMPLATES[rows.length ? 1 : 0].text);
  const [ad, setAd] = useState(!rows.length);
  const [optOut, setOptOut] = useState("");
  const [result, setResult] = useState("");
  const waiting = logs.filter((l) => l.state === "wait").length;

  const list = useMemo(
    () =>
      source === "signup"
        ? rows.filter((r) => r.status !== "canceled" && (filter === "all" || r.programs.some((p) => p.key === filter))).map((r) => ({ id: r.id, name: r.student_name, sub: r.grade, programs: r.programs }))
        : students.filter((s) => filter === "all" || s.grade === filter).map((s) => ({ id: s.id, name: s.name, sub: s.grade, programs: [] as SignupRow["programs"] })),
    [source, filter, rows, students]
  );
  const grades = [...new Set(students.map((s) => s.grade).filter(Boolean))].sort();
  const chosen = list.filter((p) => picked.has(p.id));
  const sample = chosen[0] ?? list[0];
  const preview = fillNotice(text, sample?.name ?? "홍길동", sample?.programs ?? [], { on: ad, optOut: optOut || "080-0000-0000" });
  const bytes = smsBytes(preview);
  const cost = chosen.length * smsCost(preview);

  const move = (next: "signup" | "student") => {
    setSource(next);
    setFilter("all");
    setPicked(new Set());
    setAd(next === "student");
    setText(NOTICE_TEMPLATES[next === "student" ? 0 : 1].text);
  };
  const send = () => {
    if (!window.confirm(`${chosen.length}명의 ${to === "parent" ? "학부모" : "학생"} 휴대폰으로 보낼까요? 약 ${won(cost)}이 듭니다. 보낸 문자는 되돌릴 수 없습니다.`)) return;
    start(async () => {
      const r = await sendNoticeAction({ source, ids: chosen.map((c) => c.id), to, text, ad, optOut });
      setResult(r.ok ? `${r.queued}통 접수 · ${worker?.on ? "1분 안에 나갑니다" : "발송 컴퓨터가 켜지면 나갑니다"}${r.noPhone ? ` · 번호 없음 ${r.noPhone}명` : ""}` : r.error);
      if (r.ok) setPicked(new Set());
      router.refresh();
    });
  };
  const cancel = () => {
    if (!window.confirm("아직 나가지 않은 문자를 모두 취소할까요?")) return;
    start(async () => {
      const r = await cancelSmsAction();
      setResult(r.ok ? `${r.count}통 취소함` : r.error);
      router.refresh();
    });
  };
  const box = "h-9 rounded-md border border-slate-300 bg-white px-2 text-sm";

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="text-base font-bold text-slate-900">문자 보내기</h2>
        <p className="text-sm text-slate-600">{!worker ? "발송 컴퓨터를 아직 설정하지 않았습니다." : `발송 컴퓨터 ${worker.on ? "켜져 있음" : "꺼져 있음"}${worker.balance === null ? "" : ` · 솔라피 잔액 ${won(worker.balance)}`}`}</p>
      </div>
      {worker && !worker.on && <p className="mt-1 text-sm font-semibold text-red-700">발송 컴퓨터가 꺼져 있습니다. 문자는 기다렸다가 컴퓨터가 켜지면 나갑니다.</p>}
      {worker?.problem && <p className="mt-1 text-sm font-semibold text-red-700">{worker.problem}</p>}
      <p className="mt-1 text-sm text-slate-600">신청이 들어오면 학부모 접수·입금 안내와 원장님 알림은 자동으로 나갑니다.</p>

      <div className="mt-4 grid gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
        <div>
          <div className="flex gap-2">
            <Button size="sm" variant={source === "signup" ? "primary" : "secondary"} onClick={() => move("signup")}>신청한 학생</Button>
            <Button size="sm" variant={source === "student" ? "primary" : "secondary"} onClick={() => move("student")}>재원생</Button>
            <select aria-label="거르기" className={`${box} ml-auto h-8 text-xs`} value={filter} onChange={(e) => { setFilter(e.target.value); setPicked(new Set()); }}>
              <option value="all">전체</option>
              {source === "signup" ? PROGRAMS.map((p) => <option key={p.key} value={p.key}>{p.name}</option>) : grades.map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
          </div>
          <label className="mt-3 flex items-center gap-2 border-b border-slate-200 pb-2 text-sm font-semibold">
            <input type="checkbox" className="h-4 w-4" checked={list.length > 0 && chosen.length === list.length} onChange={(e) => setPicked(new Set(e.target.checked ? list.map((p) => p.id) : []))} />
            모두 고르기 <span className="ml-auto tabular-nums text-slate-600">{chosen.length}/{list.length}명</span>
          </label>
          <ul className="max-h-72 overflow-y-auto">
            {list.map((p) => (
              <li key={p.id}>
                <label className="flex items-center gap-2 py-1.5 text-sm">
                  <input type="checkbox" className="h-4 w-4" checked={picked.has(p.id)} onChange={() => setPicked((o) => { const n = new Set(o); if (!n.delete(p.id)) n.add(p.id); return n; })} />
                  {p.name} <span className="text-xs text-slate-500">{p.sub}</span>
                </label>
              </li>
            ))}
            {list.length === 0 && <li className="py-6 text-center text-sm text-slate-500">받을 사람이 없습니다.</li>}
          </ul>
        </div>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {NOTICE_TEMPLATES.filter((t) => source === "signup" || t.key !== "pay").map((t) => (
              <Button key={t.key} size="sm" variant="secondary" onClick={() => { setText(t.text); setAd(t.key === "signup"); }}>{t.label}</Button>
            ))}
            <select aria-label="받는 분" className={`${box} ml-auto`} value={to} onChange={(e) => setTo(e.target.value as "parent" | "student")}>
              <option value="parent">학부모 휴대폰으로</option>
              <option value="student">학생 휴대폰으로</option>
            </select>
          </div>
          <div className="grid gap-3 xl:grid-cols-2">
            <label className="block text-sm font-semibold">보낼 내용
              <textarea className="mt-1 h-72 w-full rounded-md border border-slate-300 p-2.5 text-sm font-normal leading-relaxed" value={text} onChange={(e) => setText(e.target.value)} />
            </label>
            <div className="text-sm font-semibold">받는 화면{sample ? ` (${sample.name})` : ""}
              <p className="mt-1 h-72 overflow-y-auto whitespace-pre-wrap rounded-md bg-slate-100 p-2.5 font-normal leading-relaxed">{preview}</p>
            </div>
          </div>
          <p className="text-xs text-slate-500">{"{이름}"}은 학생 이름으로 바뀝니다.{source === "signup" ? " {참가비}는 그 학생이 낼 금액으로 바뀝니다." : ""} <span className={bytes > MAX_BYTES ? "font-semibold text-red-700" : ""}>{bytes}바이트 · {bytes <= 90 ? "단문" : "장문"}</span></p>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" className="h-4 w-4" checked={ad} onChange={(e) => setAd(e.target.checked)} />광고 문자 표시 (특강 모집·홍보)</label>
            {ad && <input aria-label="무료 수신거부 번호" className={`${box} w-44`} placeholder="무료 수신거부 080 번호" value={optOut} onChange={(e) => setOptOut(e.target.value)} />}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button disabled={!worker || pending || !chosen.length || bytes > MAX_BYTES} onClick={send}>{pending ? "보내는 중…" : `${chosen.length}명에게 보내기`}</Button>
            {chosen.length > 0 && <span className="text-sm tabular-nums text-slate-600">약 {won(cost)}</span>}
            {result && <span role="status" className="text-sm font-semibold">{result}</span>}
          </div>
        </div>
      </div>

      {waiting > 0 && (
        <p className="mt-4 flex items-center gap-3 border-t border-slate-200 pt-3 text-sm">기다리는 문자 {waiting}통 <Button size="sm" variant="secondary" disabled={pending} onClick={cancel}>모두 취소</Button></p>
      )}

      {logs.length > 0 && (
        <details className="mt-4 border-t border-slate-200 pt-3">
          <summary className="cursor-pointer text-sm font-semibold">문자 기록 최근 {logs.length}통</summary>
          <ul className="mt-2 max-h-80 divide-y divide-slate-100 overflow-y-auto text-sm">
            {logs.map((l) => (
              <li key={l.id} className="py-2">
                <span className="tabular-nums text-slate-500">{new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(l.created_at))}</span> · {KIND[l.kind]} · {l.phone} · <b className={l.state !== "done" ? "text-slate-600" : l.ok ? "text-emerald-700" : "text-red-700"}>{l.state === "wait" ? "기다리는 중" : l.state === "sending" ? "보내는 중" : l.ok ? "보냄" : `실패 (${l.error})`}</b>
                <p className="line-clamp-2 whitespace-pre-wrap text-xs text-slate-600">{l.body}</p>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
