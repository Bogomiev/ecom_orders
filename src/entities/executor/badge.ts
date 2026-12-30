import JsBarcode from "jsbarcode";
import { text } from "../store-equipment/label";

// The badge of an executor, 86 × 54 mm: the store, the surname and the name, the barcode (Code 128) the scanner of a store reads.
export type BadgeData = { store: string; name: string; code: string };
export const badgeWidth = 86, badgeHeight = 54;

// The bars of a Code 128 as one path in the box x, y, w × h; "" — the code cannot be drawn.
export function code128Path(code: string, x: number, y: number, w: number, h: number) {
 const out: { encodings?: { data: string }[] } = {};
 try { JsBarcode(out, code, { format: "CODE128" }); } catch { return ""; }
 const bits = out.encodings?.map(e => e.data).join("") ?? "";
 if (!bits) return "";
 const step = w / bits.length;
 return `<path d="${[...bits.matchAll(/1+/g)].map(m => `M${+(x + m.index * step).toFixed(3)} ${y}h${+(m[0].length * step).toFixed(3)}v${h}h-${+(m[0].length * step).toFixed(3)}z`).join("")}" fill="#000" shape-rendering="crispEdges"/>`;
}
// The surname and the name: a patronymic does not fit.
export const badgeName = (name: string) => name.trim().split(/\s+/).slice(0, 2).join(" ");
export function badgeBody(v: BadgeData) {
 const W = badgeWidth, bars = v.code ? code128Path(v.code, 8, 25, W - 16, 15) : "";
 return [`<rect x=".2" y=".2" width="${W - .4}" height="${badgeHeight - .4}" rx="3" fill="#fff" stroke="#c9d3d6" stroke-width=".4"/>`,
  `<path d="M.2 9V3.2a3 3 0 0 1 3-3h${W - 6.4}a3 3 0 0 1 3 3V9z" fill="#0F2028"/>`,
  text(4, 6.1, 3.2, v.store.toUpperCase(), W - 8, { bold: true, color: "#fff" }), text(4, 18, 5.4, badgeName(v.name), W - 8, { bold: true }),
  bars || `<rect x="8" y="25" width="${W - 16}" height="15" rx="2" fill="none" stroke="#ccc" stroke-width=".3" stroke-dasharray="1.5 1"/>${text(W / 2, 33.6, 3.2, "Штрихкод не выпущен", W - 20, { middle: true, color: "#999" })}`,
  bars ? text(W / 2, 44.6, 3.4, v.code, W - 16, { middle: true }) : "", text(W / 2, 50.4, 2.5, "Приложите к сканеру терминала для входа", W - 12, { middle: true, color: "#777" })].join("");
}
const font = `font-family="Arial, Helvetica, sans-serif"`;
export const badgeSvg = (v: BadgeData) => `<svg xmlns="http://www.w3.org/2000/svg" width="${badgeWidth}mm" height="${badgeHeight}mm" viewBox="0 0 ${badgeWidth} ${badgeHeight}" ${font}>${badgeBody(v)}</svg>`;
// A4 sheets: 2 × 5 badges with 4 mm gaps.
export const badgesPerSheet = 10;
export function badgeSheets(list: BadgeData[]) {
 const gap = 4, mx = (210 - 2 * badgeWidth - gap) / 2, my = (297 - 5 * badgeHeight - 4 * gap) / 2, pages: string[] = [];
 for (let i = 0; i < list.length; i += badgesPerSheet) {
  const cells = list.slice(i, i + badgesPerSheet).map((v, k) => `<svg x="${mx + k % 2 * (badgeWidth + gap)}" y="${my + Math.floor(k / 2) * (badgeHeight + gap)}" width="${badgeWidth}" height="${badgeHeight}" viewBox="0 0 ${badgeWidth} ${badgeHeight}">${badgeBody(v)}</svg>`);
  pages.push(`<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm" viewBox="0 0 210 297" ${font}><rect width="210" height="297" fill="#fff"/>${cells.join("")}</svg>`);
 }
 return pages;
}
