/**
 * 세트 파일 → 로컬 mp3 하나 (DB에 올리지 않고 들어 보기용, Edge 목소리 값 0원).
 *
 *   node --experimental-strip-types --import ./scripts/tmp-rv/register-alias.mjs \
 *     scripts/listening-build/draft-audio.mts <세트 파일> <나갈.mp3> [문항=1,5,19]
 *
 * 문항마다 「Number 1.」 다음 대본, 문항 사이 3초, 줄 사이는 운영과 같은 0.5초·0.7초.
 */
import { writeFile, mkdtemp } from "fs/promises";
import { tmpdir } from "os";
import { join, resolve } from "path";
import { pathToFileURL } from "url";
import { generateEdgeSpeechSegment } from "@/lib/listening/audioProviders/edgeTts";
import { getPauseBufferMs } from "@/lib/listening/pause-mp3";
import { concatMp3Files } from "@/lib/listening/concat-mp3";
import type { SetSpec } from "./spec.ts";

const [specPath, outPath, pick] = process.argv.slice(2);
if (!specPath || !outPath) throw new Error("쓰는 법: draft-audio.mts <세트 파일> <나갈.mp3> [1,5,19]");
const { spec } = (await import(pathToFileURL(resolve(specPath)).href)) as { spec: SetSpec };
const only = pick ? new Set(pick.split(",").map(Number)) : null;

const dir = await mkdtemp(join(tmpdir(), "draft-audio-"));
const paths: string[] = [];
let n = 0;
async function put(buf: Buffer) {
  const p = join(dir, `${String(n++).padStart(4, "0")}.mp3`);
  await writeFile(p, buf);
  paths.push(p);
}
const p700 = await getPauseBufferMs(700);
const p500 = await getPauseBufferMs(500);

for (const q of spec.questions) {
  if (only && !only.has(q.order)) continue;
  await put(await generateEdgeSpeechSegment({ text: `Number ${q.order}.`, speaker: "ANN", speed: spec.speechSpeed }));
  await put(p700);
  for (const [sp, text] of q.lines) {
    await put(await generateEdgeSpeechSegment({ text, speaker: sp, speed: spec.speechSpeed }));
    await put(sp === "ANN" ? p700 : p500);
  }
  for (let i = 0; i < 4; i++) await put(p700); // 문항 사이 약 3초
  console.log(`${q.order}번 음성`);
}
await concatMp3Files(paths, resolve(outPath));
console.log(`만듦: ${outPath}`);
