import QRCode from "qrcode";
import { formatTemp, storageIcons, type StorageIcon } from "../storage-group/model";
import type { TemperatureMode, TypeColor } from "../equipment-type/model";

// The label of a unit of equipment (58 × 40 mm, for a label printer or an A4 sheet): the QR code of the unit with
// its id, the store and the place under it; the code of the unit in the color of its type, the type and its storage
// group, the allowed range with the set point and the alarm thresholds (or «Без охлаждения»).
export type LabelData = {
 id: number; code: string; color: TypeColor; type: string; group: { name: string; icon: StorageIcon } | null;
 mode: TemperatureMode | null; store: string; place: string;
};
// Print colors of the types (background, text): the theme colors are not available in a print frame.
export const labelColors: Record<TypeColor, [string, string]> = {
 teal: ["#DFEFEF", "#0B6B70"], blue: ["#DCE8F8", "#1D5FA8"], purple: ["#E4E3F8", "#4840A8"], pink: ["#F9E0EC", "#A3245F"], green: ["#E0F1E4", "#2E7A4E"],
 yellow: ["#F7EFC4", "#7A6200"], brown: ["#EFE5DC", "#7A4A2A"], orange: ["#FBEADB", "#C8641A"], red: ["#F8E1DE", "#BC3A2C"], gray: ["#EEF2F3", "#13232A"],
};
export const labelWidth = 58, labelHeight = 40;
// The QR code holds the id of the unit: it is the same in every store and does not change when the unit is renumbered.
export function labelPayload(id: number) { return `EQ-${id}`; }

const esc = (v: string) => v.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
// A line of text; a line wider than max (by an estimate of the glyph width) is squeezed to fit.
function text(x: number, y: number, size: number, value: string, max: number, o: { bold?: boolean; color?: string; middle?: boolean } = {}) {
 const width = value.length * size * (o.bold ? 0.6 : 0.55);
 const fit = width > max ? ` textLength="${max}" lengthAdjust="spacingAndGlyphs"` : "";
 return `<text x="${x}" y="${y}" font-size="${size}"${o.bold ? ' font-weight="700"' : ""}${o.middle ? ' text-anchor="middle"' : ""} fill="${o.color ?? "#000"}"${fit}>${esc(value)}</text>`;
}
// The dark modules of the QR code as one path (one unit per module), placed at x, y with the given size.
export function qrPath(value: string, x: number, y: number, size: number) {
 const qr = QRCode.create(value, { errorCorrectionLevel: "M" });
 const n = qr.modules.size, cell = size / n;
 let d = "";
 for (let row = 0; row < n; row++) for (let col = 0; col < n; col++) if (qr.modules.get(row, col)) d += `M${col} ${row}h1v1h-1z`;
 return `<g transform="translate(${x} ${y}) scale(${cell})"><path d="${d}" fill="#000"/></g>`;
}

// The inner markup of a label in the 58 × 40 viewBox.
export function labelBody(v: LabelData) {
 const [bg, fg] = labelColors[v.color] ?? labelColors.gray;
 const X = 24.6, W = 31.8, codeWidth = v.code.length * 5.2 * 0.6, badge = Math.max(15, (v.group ? 5.4 : 1.6) + codeWidth + 2.2);
 const icon = v.group ? `<g transform="translate(${X + 1.2} 3.1) scale(.22)" fill="none" stroke="${fg}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${storageIcons[v.group.icon][1]}</g>` : "";
 const m = v.mode;
 const alarm = m ? [m.alarm_lo !== null ? `ниже ${formatTemp(m.alarm_lo)}` : "", m.alarm_hi !== null ? `выше ${formatTemp(m.alarm_hi)}` : ""].filter(Boolean).join(" · ") : "";
 const temperature = m ? [
  text(X, 20.6, 1.9, "ДОПУСТИМО", W, { bold: true, color: "#555" }),
  text(X, 25.4, 4.6, `${formatTemp(m.lo)}…${formatTemp(m.hi)} °C`, W, { bold: true }),
  text(X, 28.6, 2.1, `уставка ${formatTemp(m.set)} °C · задержка ${m.delay} мин`, W, { color: "#333" }),
  `<rect x="${X}" y="30.2" width="${W}" height="7.8" rx="1" fill="#fff" stroke="#B8392B" stroke-width=".45"/>`,
  text(X + 1.2, 33, 1.9, "АВАРИЯ", W - 2.4, { bold: true, color: "#B8392B" }),
  text(X + 1.2, 36.6, 2.7, alarm ? `${alarm} °C` : "порогов нет", W - 2.4, { bold: true, color: "#B8392B" }),
 ].join("") : text(X, 26, 3.6, "Без охлаждения", W, { bold: true }) + text(X, 30, 2.1, "температура не контролируется", W, { color: "#555" });
 return [
  `<rect x=".3" y=".3" width="57.4" height="39.4" rx="2" fill="#fff" stroke="#000" stroke-width=".4"/>`,
  qrPath(labelPayload(v.id), 1.4, 1.4, 21.6),
  text(12.2, 26.4, 2.3, labelPayload(v.id), 21, { middle: true, bold: true }),
  text(12.2, 29.6, 2, v.store, 21, { middle: true, color: "#444" }),
  v.place ? text(12.2, 32.6, 1.9, v.place, 21, { middle: true, color: "#444" }) : "",
  `<rect x="${X}" y="1.6" width="${badge}" height="8" rx="1.4" fill="${bg}" stroke="${fg}" stroke-width=".35"/>`, icon,
  text(X + (v.group ? 5.6 : 1.4), 7.6, 5.2, v.code, codeWidth + 0.5, { bold: true, color: fg }),
  text(X, 13.4, 2.8, v.type, W, { bold: true }),
  v.group ? text(X, 16.4, 2, v.group.name, W, { color: "#555" }) : "",
  `<line x1="${X}" y1="17.8" x2="${X + W}" y2="17.8" stroke="#bbb" stroke-width=".25"/>`,
  temperature,
 ].join("");
}
const font = `font-family="Arial, Helvetica, sans-serif"`;
// A label on its own, 58 × 40 mm.
export function labelSvg(v: LabelData) {
 return `<svg xmlns="http://www.w3.org/2000/svg" width="${labelWidth}mm" height="${labelHeight}mm" viewBox="0 0 ${labelWidth} ${labelHeight}" ${font}>${labelBody(v)}</svg>`;
}
// A4 sheets of labels: 3 × 6 with 4 mm gaps, centered on the page.
export const labelsPerSheet = 18;
export function labelSheets(labels: LabelData[]) {
 const W = 210, H = 297, cols = 3, rows = 6, gap = 4;
 const mx = (W - cols * labelWidth - (cols - 1) * gap) / 2, my = (H - rows * labelHeight - (rows - 1) * gap) / 2;
 const pages: string[] = [];
 for (let i = 0; i < labels.length; i += labelsPerSheet) {
  const cells = labels.slice(i, i + labelsPerSheet).map((v, k) => `<svg x="${mx + (k % cols) * (labelWidth + gap)}" y="${my + Math.floor(k / cols) * (labelHeight + gap)}" width="${labelWidth}" height="${labelHeight}" viewBox="0 0 ${labelWidth} ${labelHeight}">${labelBody(v)}</svg>`);
  pages.push(`<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm" viewBox="0 0 ${W} ${H}" ${font}><rect width="${W}" height="${H}" fill="#fff"/>${cells.join("")}</svg>`);
 }
 return pages;
}

// Prints SVG pages of the given size in a hidden frame; done(false) when the browser does not open printing.
export function printSvgPages(pages: string[], page: "label" | "a4", title: string, done: (ok: boolean) => void) {
 const frame = document.createElement("iframe");
 frame.title = title;
 frame.style.cssText = "position:fixed;width:0;height:0;border:0";
 document.body.appendChild(frame);
 const doc = frame.contentDocument, target = frame.contentWindow;
 if (!doc || !target) { frame.remove(); done(false); return; }
 const size = page === "label" ? `${labelWidth}mm ${labelHeight}mm` : "A4";
 doc.open();
 doc.write(`<!doctype html><html lang="ru"><head><title>${esc(title)}</title><style>@page{size:${size};margin:0}html{background:#fff;color-scheme:light}body{margin:0}svg{display:block;break-after:page}svg svg{break-after:auto}</style></head><body>${pages.join("")}</body></html>`);
 doc.close();
 let finished = false;
 const finish = (ok: boolean) => { if (finished) return; finished = true; window.removeEventListener("focus", back); frame.remove(); done(ok); };
 const back = () => finish(true);
 target.addEventListener("afterprint", () => finish(true), { once: true });
 try { target.focus(); target.print(); window.addEventListener("focus", back, { once: true }); } catch { finish(false); }
}
// Saves an SVG file.
export function downloadSvg(svg: string, filename: string) {
 const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
 const a = document.createElement("a");
 a.href = url; a.download = filename;
 document.body.appendChild(a); a.click();
 setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1000);
}
