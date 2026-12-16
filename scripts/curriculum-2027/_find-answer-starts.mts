// 한 파일 안에 정답이 붙은 자료(천일문 「해석 연습지+문제집+정답」)에서 정답이 시작하는 쪽을 찾아
// src/lib/textbooks/answer-starts.json 에 적는다 — 자료 PDF가 정답을 홀수 쪽에서 시작하게(선생님 2026-12-16)
import { createClient } from "@supabase/supabase-js";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
const tmp = process.argv[2];
const { data: rows } = await db.from("textbook_materials").select("storage_path, source_path, label, is_answer").ilike("label", "%정답%").eq("is_answer", false);
const out: Record<string, number> = {};
for (const r of rows ?? []) {
  const { data, error } = await db.storage.from("textbook-materials").download(r.storage_path);
  if (error || !data) { console.log("못 받음", r.source_path, error?.message); continue; }
  const f = `${tmp}/ans.pdf`;
  fs.writeFileSync(f, Buffer.from(await data.arrayBuffer()));
  const res = execFileSync("python", ["-I", "-c", `
import sys,pypdf
r=pypdf.PdfReader(sys.argv[1])
for i,p in enumerate(r.pages):
  t=(p.extract_text() or '').strip()
  head=t.split('\\n')[0]
  if '정답' in head and '이름' not in t[:200]:
    print(i, len(r.pages)); break
else: print(-1, len(r.pages))
`, f], { encoding: "utf-8", env: { ...process.env, PYTHONIOENCODING: "utf-8" } }).trim();
  const [i, n] = res.split(" ").map(Number);
  console.log(r.source_path, "정답 시작", i + 1, "/", n);
  if (i >= 0) out[String(r.source_path)] = i;
}
fs.writeFileSync("src/lib/textbooks/answer-starts.json", JSON.stringify(out, null, 1) + "\n");
console.log("적음", Object.keys(out).length);
