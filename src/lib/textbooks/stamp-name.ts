import fontkit from "@pdf-lib/fontkit";
import { rgb, type PDFPage } from "pdf-lib";
import nameSpots from "@/lib/textbooks/name-spots.json";

/**
 * 교재 자료 PDF에 학생 이름 찍기(선생님 2026-12-14 「출력하면 pdf 안에 이름이 찍히게」).
 * - 「이름」 칸이 있는 쪽: 그 칸 옆(밑줄 위)에 — 자리는 scripts/curriculum-2027/find-name-spots.py 가 미리 찾아 둔다.
 * - 「이름」 칸이 하나도 없는 자료: 첫 쪽 오른쪽 위 여백에 작게.
 * 글자는 글꼴을 PDF에 넣지 않고 글자 모양(곡선)으로 그린다 — pdf-lib 의 한글 글꼴 부분 넣기가
 * 일부 글자(박·름 …)를 빈칸으로 만들어서. 글꼴: public/fonts/NameStamp-Bold.ttf(Noto Sans KR Bold, 영문·한글만).
 */
type Spot = [x: number, y: number, size: number];
const SPOTS = nameSpots as unknown as Record<string, Record<string, Spot[]>>;

type GlyphFont = {
  unitsPerEm: number;
  layout: (text: string) => {
    glyphs: { path: { scale: (x: number, y: number) => { translate: (x: number, y: number) => { toSVG: () => string } } } }[];
    positions: { xAdvance: number }[];
  };
};

let fontPromise: Promise<GlyphFont> | null = null;
export function loadNameFont(origin: string): Promise<GlyphFont> {
  fontPromise ??= fetch(`${origin}/fonts/NameStamp-Bold.ttf`)
    .then((r) => {
      if (!r.ok) throw new Error(`font ${r.status}`);
      return r.arrayBuffer();
    })
    .then((buf) => (fontkit as unknown as { create: (b: Uint8Array) => GlyphFont }).create(new Uint8Array(buf)));
  fontPromise.catch(() => (fontPromise = null));
  return fontPromise;
}

/** 글꼴 버퍼로 바로(스크립트 시험용) */
export function nameFontFromBytes(bytes: Uint8Array): GlyphFont {
  return (fontkit as unknown as { create: (b: Uint8Array) => GlyphFont }).create(bytes);
}

function textWidth(font: GlyphFont, text: string, size: number) {
  return font.layout(text).positions.reduce((a, p) => a + p.xAdvance, 0) * (size / font.unitsPerEm);
}

/** (x, y) = 글자 왼쪽 밑줄 자리(PDF 좌표, 왼쪽 아래 0) */
function draw(page: PDFPage, font: GlyphFont, text: string, x: number, y: number, size: number) {
  const s = size / font.unitsPerEm;
  const run = font.layout(text);
  let pen = 0;
  run.glyphs.forEach((g, i) => {
    // 글꼴 좌표는 위가 +, drawSvgPath 는 SVG(아래가 +)로 읽으므로 위아래를 뒤집어 넘긴다
    const d = g.path.scale(s, -s).translate(pen, 0).toSVG();
    if (d) page.drawSvgPath(d, { x, y, color: rgb(0.08, 0.09, 0.11), borderWidth: 0 });
    pen += run.positions[i].xAdvance * s;
  });
}

/** 한 자료에서 복사한 쪽들(차례 그대로)에 이름을 찍는다 */
export function stampMaterialPages(pages: PDFPage[], sourcePath: string, name: string, font: GlyphFont) {
  const spots = SPOTS[sourcePath];
  if (spots) {
    for (const [i, list] of Object.entries(spots)) {
      const page = pages[Number(i)];
      if (!page) continue;
      for (const [x, y, size] of list) {
        // 긴 이름은 칸(대개 밑줄 60~80pt)을 넘지 않게 줄인다
        const w = textWidth(font, name, size);
        draw(page, font, name, x, y, w > 72 ? (size * 72) / w : size);
      }
    }
    return;
  }
  const first = pages[0];
  if (!first) return;
  const { width, height } = first.getSize();
  const size = 10;
  const text = `이름  ${name}`;
  draw(first, font, text, width - 22 - textWidth(font, text, size), height - 16, size);
}
