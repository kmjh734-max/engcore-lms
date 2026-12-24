import type { EgGrade, EgWeek } from "./data";
import { EG_HW_DESC, EG_HW_LABEL, EG_HW_PARTS, egHwTitle, type EgHw, type EgHwCounts, type EgHwItem, type EgHwPart } from "./hw-parts";

/**
 * A4 쪽 나누기 — 서버는 섹션마다 흐름(#src .sec)만 보내고, 여기서 210×297mm 종이에 문항을 하나씩 담아
 * 넘치면 다음 장으로 넘긴다(화면에서 보이는 그대로 인쇄). 문항·지문 묶음은 쪼개지 않고, 소제목은 다음 문항과 붙인다.
 * 섹션 마지막 장이 조금만 차면 그 섹션 글자를 최대 10% 줄여 한 장을 아낀다.
 */
const PAGINATE_JS = `(function(){
var book=document.getElementById('book'),src=document.getElementById('src');
function over(bd){return bd.scrollHeight>bd.clientHeight+1;}
function sheet(sec,first){
  var s=document.createElement('section');s.className='sheet';
  var hd=document.createElement('div');hd.className='hd';
  hd.innerHTML=first?sec.querySelector('.first').innerHTML:sec.querySelector('.cont').innerHTML;
  var bd=document.createElement('div');bd.className='bd';
  var ft=document.createElement('div');ft.className='ft';ft.innerHTML='<span>정수학원 · 어구독</span><span class="pn"></span>';
  s.appendChild(hd);s.appendChild(bd);s.appendChild(ft);book.appendChild(s);return s;
}
function lay(sec,z){
  var out=[],cur=sheet(sec,true),bd=cur.querySelector('.bd');bd.style.zoom=z;out.push(cur);
  function next(){cur=sheet(sec,false);bd=cur.querySelector('.bd');bd.style.zoom=z;out.push(cur);}
  function carryHead(){var k=[],l=bd.lastElementChild;while(l&&(l.tagName==='H2'||l.tagName==='H3')){k.unshift(l);l=l.previousElementSibling;}if(k.length&&k.length<bd.children.length){next();k.forEach(function(e){bd.appendChild(e);});}else next();}
  function put(el){
    if(el.tagName==='OL'){
      var ol=el.cloneNode(false);bd.appendChild(ol);
      Array.prototype.slice.call(el.children).forEach(function(li){
        var c=li.cloneNode(true);ol.appendChild(c);
        if(over(bd)&&ol.children.length>0){ol.removeChild(c);
          if(!ol.children.length){bd.removeChild(ol);carryHead();}else next();
          ol=el.cloneNode(false);bd.appendChild(ol);ol.appendChild(c);}
      });
      return;
    }
    if(el.classList.contains('grp')){
      var g=el.cloneNode(true);bd.appendChild(g);
      if(!over(bd))return;
      bd.removeChild(g);carryHead();bd.appendChild(g);
      if(!over(bd))return;
      // 한 장보다 긴 지문 묶음: 지문을 먼저 싣고 문항은 넘치는 곳에서 다음 장으로
      bd.removeChild(g);var g2=el.cloneNode(false);bd.appendChild(g2);
      Array.prototype.slice.call(el.children).forEach(function(ch){
        if(ch.tagName!=='OL'){g2.appendChild(ch.cloneNode(true));return;}
        var ol=ch.cloneNode(false);g2.appendChild(ol);
        Array.prototype.slice.call(ch.children).forEach(function(li){
          var c=li.cloneNode(true);ol.appendChild(c);
          if(over(bd)&&ol.children.length>1){ol.removeChild(c);next();g2=el.cloneNode(false);bd.appendChild(g2);ol=ch.cloneNode(false);g2.appendChild(ol);ol.appendChild(c);}
        });
      });
      return;
    }
    var c=el.cloneNode(true);bd.appendChild(c);
    if(over(bd)&&bd.children.length>1){bd.removeChild(c);carryHead();bd.appendChild(c);}
  }
  Array.prototype.slice.call(sec.querySelector('.flow').children).forEach(put);
  return out;
}
function fill(s){var bd=s.querySelector('.bd'),r=bd.getBoundingClientRect(),b=0;for(var i=0;i<bd.children.length;i++){b=Math.max(b,bd.children[i].getBoundingClientRect().bottom);}return (b-r.top)/r.height;}
function build(){
  book.innerHTML='';
  Array.prototype.slice.call(src.children).forEach(function(sec){
    var best=lay(sec,1);
    if(best.length>1&&fill(best[best.length-1])<0.35){
      for(var z=0.96;z>=0.869;z-=0.03){var t=lay(sec,z);
        if(t.length<best.length){best.forEach(function(s){s.remove();});best=t;break;}
        t.forEach(function(s){s.remove();});}
      if(best[0].parentNode!==book)best.forEach(function(s){book.appendChild(s);});
    }
    var tag=sec.getAttribute('data-tag');
    best.forEach(function(s,i){s.querySelector('.pn').textContent=tag+(best.length>1?' · '+(i+1)+' / '+best.length:'');});
  });
  document.body.classList.add('ready');
}
var done=false;function go(){build();done=true;}
if(document.fonts&&document.fonts.ready){document.fonts.ready.then(go);setTimeout(function(){if(!done)go();},2500);}else window.addEventListener('load',go);
window.addEventListener('beforeprint',function(){if(!done)go();});
})();`;

/**
 * 어구독 파트별 숙제 — 그 주 숙제 은행(hw_wNN.json)에서 파트마다 선생님이 정한 수만큼 뽑아 인쇄본을 만든다.
 * round 1 = 숙제, 2 = 재숙제(같은 범위·다른 문항). 같은 학년·주·회차·문항 수면 언제 뽑아도 같은 숙제.
 * 파트마다 새 쪽에서 시작해 파트별로 나눠 줄 수 있게 하고, 정답은 맨 뒤에 모은다.
 */

const COLOR: Record<EgGrade, string> = { 1: "#3a2fd0", 2: "#0a7f6c", 3: "#c81f66" };
const TINT: Record<EgGrade, string> = { 1: "#f1f0fd", 2: "#ebf7f3", 3: "#fdeff4" };
const NUM = "①②③④⑤";

function rng(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}
function shuffle<T>(a: T[], r: () => number): T[] {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/** 은행 글에 든 <u>…</u> 밑줄만 살린다 */
const rich = (s = "") => esc(s).replace(/&lt;u&gt;/g, "<u>").replace(/&lt;\/u&gt;/g, "</u>");

/** 꼴(k)마다 몫을 나눠 뽑는다. 숙제는 앞쪽, 재숙제는 그다음 몫(모자라면 처음으로 돌아감). 해석·끊어 읽기는 지문 차례 그대로. */
function pickItems(part: EgHwPart, items: EgHwItem[], n: number, round: 1 | 2, seed: string): EgHwItem[] {
  if (n <= 0 || items.length === 0) return [];
  n = Math.min(n, items.length);
  const r = rng(seed);
  if (part === "reading") {
    // 지문 하나에 문항 여럿 — 지문 차례를 섞고 지문 단위로 담는다
    const groups = new Map<number, EgHwItem[]>();
    items.forEach((it, i) => {
      const key = it.pid ?? i;
      groups.set(key, [...(groups.get(key) ?? []), it]);
    });
    const order = shuffle([...groups.keys()], r);
    const out: EgHwItem[] = [];
    const per = Math.max(1, Math.ceil(n / Math.max(1, order.length)));
    for (const key of order) {
      const g = groups.get(key)!;
      const qs = shuffle(g, r);
      const start = round === 2 ? per % qs.length : 0;
      for (let k = 0; k < per && out.length < n; k++) out.push(qs[(start + k) % qs.length]);
      if (out.length >= n) break;
    }
    // 같은 지문 문항끼리 붙여 지문을 한 번만 싣는다
    const pos = new Map(order.map((k, i) => [k, i]));
    return out.sort((a, b) => (pos.get(a.pid ?? -1) ?? 0) - (pos.get(b.pid ?? -1) ?? 0));
  }
  const kinds = [...new Set(items.map((it) => it.k))];
  const byKind = kinds.map((k) => items.map((it, i) => ({ it, i })).filter((x) => x.it.k === k));
  // 꼴마다 크기에 비례해 몫을 정한다(합이 n)
  const share = byKind.map((g) => Math.floor((g.length / items.length) * n));
  let left = n - share.reduce((a, b) => a + b, 0);
  for (let k = 0; left > 0; k = (k + 1) % byKind.length) {
    if (share[k] < byKind[k].length) { share[k]++; left--; }
  }
  const keepOrder = part === "translation" || part === "pattern";
  const chosen: { it: EgHwItem; i: number }[] = [];
  let hide = "";
  // 재숙제 단어는 숙제 때 철자·빈칸으로 낸 낱말을 뒤로 미룬다
  const prev = part === "voca" && round === 2 ? pickItems(part, items, n, 1, seed).filter((it) => it.k !== "meaning").map((it) => it.ans).join(" ") : "";
  byKind.forEach((g, k) => {
    let s = keepOrder ? g : shuffle(g, r);
    // 단어 뜻(meaning) 문항에 이미 낸 낱말, 앞서 뽑은 철자 정답도 피한다
    if (part === "voca" && (g[0]?.it.k === "spell" || g[0]?.it.k === "context")) {
      const score = (x: { it: EgHwItem }) => (leaks(x.it.ans, hide) ? 2 : 0) + (prev && leaks(x.it.ans, prev) ? 1 : 0);
      s = [0, 1, 2, 3].flatMap((v) => s.filter((x) => score(x) === v));
    }
    const take = share[k];
    const start = round === 2 && !(part === "voca" && g[0]?.it.k !== "meaning") ? take % s.length : 0;
    for (let j = 0; j < take; j++) {
      const x = s[(start + j) % s.length];
      chosen.push(x);
      if (part === "voca") hide += " " + (x.it.k === "meaning" ? x.it.q ?? "" : x.it.ans);
    }
  });
  if (keepOrder) chosen.sort((a, b) => a.i - b.i);
  return chosen.map((x) => x.it);
}

function leaks(ans: string, text: string): boolean {
  const w = (ans.split(/[\s(/,]/)[0] ?? "").toLowerCase().replace(/[^a-z-]/g, "");
  if (w.length < 3) return false;
  const stem = w.length > 5 ? w.slice(0, -2) : w;
  return new RegExp(`\\b${stem}`, "i").test(text);
}

function choiceList(c: string[]) {
  return `<ol class="ch5">${c.map((t, i) => `<li><b>${NUM[i]}</b>${rich(t)}</li>`).join("")}</ol>`;
}

/** 문장 밑 회색 작은 글씨 단어 풀이 (선생님 2026-12-24 「기초 애들도 있어서 자세하게」) */
function glossHtml(it: EgHwItem, on: boolean): string {
  if (!on || !it.gl?.length) return "";
  return `<div class="gl">${it.gl.map(([w, m]) => `<em><b>${esc(w)}</b> ${esc(m)}</em>`).join("<span>·</span>")}</div>`;
}

function itemHtml(it: EgHwItem, no: number, gloss = true): string {
  const n = `<i>${String(no).padStart(2, "0")}</i>`;
  const gl = glossHtml(it, gloss);
  switch (it.k) {
    case "meaning":
      return `<li class="w">${n}<b>${esc(it.q ?? "")}</b><span class="ln"></span></li>`;
    case "spell":
      return `<li class="w">${n}<b class="ko">${esc(it.q ?? "")}</b><span class="ln"></span></li>`;
    case "context":
      return `<li class="s">${n}<div>${rich(it.q).replace("____", `<span class="blank">${esc(it.hint ?? "")}</span>`)}</div></li>`;
    case "pick":
      return `<li class="s">${n}<div>${rich(it.q).replace(/\[\s*([^\]/]+?)\s*\/\s*([^\]]+?)\s*\]/, '<span class="pk"><b>$1</b><b>$2</b></span>')}${gl}</div></li>`;
    case "ox":
      return `<li class="s">${n}<div>${rich(it.q)}${gl}<span class="oxln">O / X : ______________</span></div></li>`;
    case "mcq":
      {
      // 독해 요약문처럼 물음 뒤에 글이 붙어 오면 물음과 상자를 나눈다
      const m = (it.q ?? "").match(/^(.*?[?？])\s+(\S[\s\S]*)$/);
      const qq = m ? `<div class="qq">${rich(m[1])}</div><div class="bogi">${rich(m[2])}</div>` : it.q ? `<div class="qq${it.choices?.length ? "" : " plain"}">${rich(it.q)}</div>` : "";
      return `<li class="s">${n}<div>${qq}${gl}${it.choices?.length ? choiceList(it.choices) : ""}</div></li>`;
    }
    case "chunk":
      return `<li class="s">${n}<div><div class="en">${rich(it.q)}</div>${gl}<div class="ln2"></div></div></li>`;
    case "arrange":
      return `<li class="s">${n}<div><div class="ko">${esc(it.ko ?? "")}${it.change ? " <small>(필요하면 형태를 바꿀 것)</small>" : ""}</div><div class="bogi">${esc(it.bogi ?? "")}</div><div class="ln2"></div></div></li>`;
    case "fix":
      return `<li class="s">${n}<div><div class="en">${rich(it.q)}</div>${gl}<div class="fixln">틀린 말 ________________ → 고친 말 ________________</div></div></li>`;
    case "tr":
      return `<li class="s">${n}<div><div class="en">${rich(it.q)}</div>${gl}<div class="ln2"></div><div class="ln2"></div></div></li>`;
  }
}

const HEAD_TIP: Partial<Record<EgHwItem["k"], string>> = {
  meaning: "영어 → 우리말 뜻 쓰기",
  spell: "우리말 → 영어 쓰기",
  context: "빈칸에 이번 주 단어를 알맞은 꼴로 쓰기(첫 글자 힌트)",
  pick: "[ ] 안에서 어법상 알맞은 것 고르기",
  ox: "밑줄 친 부분이 맞으면 O, 틀리면 X 하고 바르게 고치기",
  mcq: "",
  chunk: "의미 단위마다 / 를 긋고 해석하기",
  arrange: "우리말과 같도록 〈보기〉의 말을 모두 배열하기",
  fix: "어법상 틀린 곳 하나를 찾아 고쳐 쓰기",
  tr: "우리말로 해석하기",
};

function partBody(part: EgHwPart, list: EgHwItem[], start: number, gloss = true): string {
  let no = start;
  let html = "";
  let lastK = "";
  let lastPid: number | undefined = -1;
  let open = false;
  let grp = false;
  const close = () => (open ? "</ol>" : "") + (grp ? "</div>" : "");
  for (const it of list) {
    if (part === "reading" && it.passage && it.pid !== lastPid) {
      html += `${close()}<div class="grp"><div class="psg">${it.src ? `<div class="src">${esc(it.src)}</div>` : ""}${rich(it.passage)}</div><ol class="q">`;
      open = true;
      grp = true;
      lastPid = it.pid;
      lastK = it.k;
    } else if (it.k !== lastK) {
      const tip = it.k === "mcq" ? (part === "grammar" ? "밑줄 친 ①~⑤ 중 어법상 틀린 것 고르기" : "") : HEAD_TIP[it.k];
      html += `${close()}${tip ? `<h3>${tip}</h3>` : ""}<ol class="${it.k === "meaning" || it.k === "spell" ? "wl" : "q"}">`;
      open = true;
      grp = false;
      lastK = it.k;
    }
    html += itemHtml(it, ++no, gloss);
  }
  return html + close();
}

function keyHtml(it: EgHwItem, no: number): string {
  const extra = it.k === "context" && it.ko ? ` <small>${esc(it.ko)}</small>` : "";
  return `<li><i>${no}</i><span>${rich(it.ans)}${extra}</span></li>`;
}

export function egHwHtml(g: EgGrade, wk: EgWeek, hw: EgHw, counts: Partial<EgHwCounts>, round: 1 | 2, name = "", gloss = true): string {
  const c = COLOR[g], tint = TINT[g];
  const wn = String(wk.n).padStart(2, "0");
  const parts = EG_HW_PARTS.filter((p) => (counts[p] ?? 0) > 0 && (hw[p]?.length ?? 0) > 0);
  const picked = parts.map((p) => ({ p, list: pickItems(p, hw[p], counts[p] ?? 0, round, `hw-g${g}w${wk.n}${p}${counts[p]}`) }));
  const tag = round === 2 ? "재숙제" : "숙제";
  const nameCell = name ? `<td style="font-weight:800;font-size:13pt">${esc(name)}</td>` : "<td></td>";
  const head = (sub: string) => `
  <div class="top"><div><div class="brand">어구독 <em>HOMEWORK</em></div><h1>어구독 ${g} · WEEK ${wn} <small>${esc(wk.grammar)} · ${esc(wk.reading)}</small></h1></div>
  <div class="form"><b>${sub}</b><small>${tag}</small></div></div>`;
  const info = (n: number | null) =>
    `<table class="info"><tr><td class="k">이름</td>${nameCell}<td class="k">반</td><td style="width:26mm"></td><td class="k">날짜</td><td style="width:26mm"></td>${n === null ? "" : `<td class="k">점수</td><td style="width:24mm;text-align:right">/ ${n}</td>`}</tr></table>`;
  // 둘째 장부터: 얇은 머리글(흩어져도 누구 것인지 알게 이름 칸)
  const cont = (sub: string) =>
    `<div class="top2"><span>어구독 ${g} · WEEK ${wn} · <b>${sub}</b> ${tag}</span><span class="nm">이름 ${name ? `<b>${esc(name)}</b>` : "<u></u>"}</span></div>`;
  const sec = (sub: string, tagText: string, first: string, flow: string) =>
    `<div class="sec" data-tag="${esc(tagText)}"><div class="first">${first}</div><div class="cont">${cont(sub)}</div><div class="flow">${flow}</div></div>`;
  const pages = picked
    .map(({ p, list }) =>
      sec(
        egHwTitle(p),
        `어구독 ${g} W${wn} ${egHwTitle(p)} ${tag}`,
        head(egHwTitle(p)) + info(list.length),
        `<h2><span>${egHwTitle(p)}</span>${EG_HW_LABEL[p]} 숙제 <small>${EG_HW_DESC[p]} · ${list.length}문항</small></h2>${partBody(p, list, 0, gloss)}`,
      ),
    )
    .join("\n");
  const keys = picked
    .map(({ p, list }) => `<h2><span>${egHwTitle(p)}</span>${EG_HW_LABEL[p]} <small>${list.length}문항</small></h2><ol class="key${p === "voca" || p === "grammar" ? " k3" : ""}">${list.map((it, i) => keyHtml(it, i + 1)).join("")}</ol>`)
    .join("");
  const keySec = picked.length
    ? sec("정답", `어구독 ${g} W${wn} ${tag} 정답`, head("정답") + `<p class="note">선생님·조교용 — 학생에게 주지 마세요.</p>`, keys)
    : "";
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>어구독 ${g} W${wn} 섹션별 ${tag}</title>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.min.css">
<style>
@page{size:A4;margin:0}*{box-sizing:border-box}html,body{margin:0}body{background:#e9e9ee;font-family:Pretendard,sans-serif;color:#1d1f24;word-break:keep-all;-webkit-print-color-adjust:exact;print-color-adjust:exact}
#src{position:absolute;left:-9999px;top:0;width:182mm;visibility:hidden}
.sec>.first,.sec>.cont{display:none}
.sheet{width:210mm;height:297mm;margin:8mm auto;background:#fff;padding:12mm 14mm 0;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 1px 6px rgba(0,0,0,.18)}
.sheet .bd{flex:1;min-height:0;overflow:hidden;display:flow-root}
.sheet .ft{height:11mm;flex:none;display:flex;justify-content:space-between;align-items:center;border-top:.4pt solid #ddd;font-size:7.5pt;color:#999}
body:not(.ready) #book::before{content:"A4 쪽 나누는 중…";display:block;text-align:center;padding:40px;color:#777;font-size:14px}
@media print{body{background:#fff}.sheet{margin:0;box-shadow:none;break-after:page}.sheet:last-child{break-after:auto}.bar{display:none !important}}
.top{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:1.4pt solid ${c};padding-bottom:3mm}
.top2{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:.8pt solid ${c};padding-bottom:1.6mm;margin-bottom:2mm;font-size:8.5pt;color:#555}.top2 b{color:${c};font-weight:700}
.top2 .nm u{display:inline-block;width:30mm;border-bottom:.5pt solid #999;text-decoration:none;margin-left:1mm}.top2 .nm b{color:#1d1f24;margin-left:1mm}
.brand{font-size:8.5pt;letter-spacing:.2em;color:${c};font-weight:700}.brand em{font-style:normal;font-weight:400}
h1{margin:1.5mm 0 0;font-size:15pt;font-weight:800}h1 small{font-size:9pt;font-weight:500;color:#555;margin-left:2mm}
.form{text-align:right;color:${c}}.form b{font-size:20pt;font-weight:300;line-height:1}.form small{display:block;color:#777;font-size:8pt}
table.info{width:100%;border-collapse:collapse;margin:3mm 0 1mm;font-size:9pt}table.info td{border:.5pt solid #bbb;padding:1.6mm 2.5mm;height:8mm}
table.info td.k{background:${tint};color:${c};font-weight:700;width:13mm;text-align:center}
.note{font-size:8.5pt;color:#777;margin:2mm 0 0}
h2{font-size:10.5pt;margin:2mm 0 1.5mm;display:flex;gap:2mm;align-items:center}h2 span{background:${c};color:#fff;border-radius:10px;padding:.5mm 2.5mm;font-size:7.5pt;letter-spacing:.1em}
h2 small{font-weight:500;color:#777;font-size:8.5pt}
h3{font-size:9pt;color:${c};margin:3mm 0 1mm;font-weight:700}
ol{list-style:none;margin:0;padding:0}i{font-style:normal;color:${c};font-weight:700;font-size:8.5pt}
ol.wl{display:grid;grid-template-columns:1fr 1fr;column-gap:8mm}
li.w{display:grid;grid-template-columns:7mm auto 1fr;align-items:end;gap:2mm;font-size:10.5pt;padding:1.3mm 0}li.w b{font-weight:600}li.w b.ko{font-weight:500;font-size:9.5pt}
.ln{border-bottom:.5pt solid #999;height:5mm}
li.s{display:grid;grid-template-columns:7mm 1fr;gap:1mm;font-size:10pt;line-height:1.6;padding:1mm 0;border-bottom:.3pt dashed #ddd}
.pk{white-space:nowrap;border:.6pt solid #888;border-radius:2px;margin:0 1mm}.pk b{font-weight:600;padding:0 1.6mm}.pk b+b{border-left:.6pt solid #888}
.blank{display:inline-block;min-width:26mm;border-bottom:.6pt solid #333;color:#999;font-size:8.5pt;padding:0 1mm}
.gl{font-size:8pt;color:#666;line-height:1.5;margin:.6mm 0 .2mm;font-weight:400}.gl b{font-weight:600;color:#3a3a3a}.gl em{font-style:normal;white-space:nowrap}.gl span{margin:0 1.5mm;color:#bbb}
.oxln,.fixln{display:block;color:#888;font-size:8.5pt;margin-top:.8mm}
u{text-underline-offset:2px}
.ko{font-weight:600}.ko small{font-weight:500;color:#888;font-size:8pt}
.bogi{border:.5pt solid #bbb;border-radius:2px;padding:1.2mm 2.5mm;margin:1mm 0;font-size:9.5pt;background:${tint}}.ln2{border-bottom:.5pt solid #999;height:7mm}
.grp{margin-bottom:2mm}.psg{border:.5pt solid #bbb;border-radius:3px;padding:2.5mm 3.5mm;margin:3mm 0 1.5mm;font-size:9.6pt;line-height:1.7;text-align:justify}.psg .src{font-size:8pt;color:${c};font-weight:700;margin-bottom:1mm}
.qq{font-weight:600}.qq.plain{font-weight:400}ol.ch5{display:grid;grid-template-columns:1fr;gap:.3mm;margin-top:.8mm;font-size:9.5pt}ol.ch5 b{color:#444;margin-right:1.5mm;font-weight:500}
ol.key{font-size:9.3pt;line-height:1.55;margin-bottom:2mm}ol.key li{display:grid;grid-template-columns:7mm 1fr;padding:.8mm 0;border-bottom:.3pt solid #eee}ol.key small{color:#777}
ol.key.k3{display:grid;grid-template-columns:repeat(3,1fr);column-gap:5mm}
.bar{position:fixed;top:12px;right:12px;display:flex;gap:8px;align-items:center}.bar span{font:12px Pretendard;color:#666;background:#fff;border-radius:6px;padding:6px 9px}.bar button{background:${c};color:#fff;border:0;border-radius:8px;padding:9px 14px;font:600 13px Pretendard;cursor:pointer}
</style></head><body>
<div class="bar"><span>A4 · 여백 없음(기본값 그대로 인쇄)</span><button onclick="window.print()">인쇄 · PDF 저장</button></div>
<div id="src">${pages || sec("숙제", "", head("숙제"), "<p>고른 섹션이 없습니다.</p>")}${keySec}</div>
<div id="book"></div>
<script>${PAGINATE_JS}</script>
</body></html>`;
}
