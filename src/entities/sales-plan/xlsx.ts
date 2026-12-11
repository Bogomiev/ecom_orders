// A small reader and writer of Excel files without a library: an .xlsx is a zip of XML parts. The reader takes the
// first sheet as rows of cells (strings and numbers); the writer makes a one-sheet workbook (the plan template).
// The old .xls format is not read: it is a different, binary format. CSV is read too (Excel saves it in the
// Windows-1251 code page or in UTF-8, with ; or , between cells).

export type Cell = string | number;
export type Sheet = Cell[][];

const u16 = (b: Uint8Array, at: number) => b[at] | b[at + 1] << 8;
const u32 = (b: Uint8Array, at: number) => (b[at] | b[at + 1] << 8 | b[at + 2] << 16 | b[at + 3] << 24) >>> 0;

async function inflate(data: Uint8Array): Promise<Uint8Array> {
 const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
 return new Uint8Array(await new Response(stream).arrayBuffer());
}

// The files of a zip by name (stored or deflated entries).
async function unzip(bytes: Uint8Array): Promise<Map<string, Uint8Array>> {
 let end = -1;
 for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) if (u32(bytes, i) === 0x06054b50) { end = i; break; }
 if (end < 0) throw new Error("файл повреждён или это не xlsx");
 const files = new Map<string, Uint8Array>();
 let at = u32(bytes, end + 16);
 for (let n = u16(bytes, end + 10); n > 0; n--) {
  if (u32(bytes, at) !== 0x02014b50) throw new Error("файл повреждён");
  const method = u16(bytes, at + 10), size = u32(bytes, at + 20), nameLength = u16(bytes, at + 28);
  const local = u32(bytes, at + 42);
  const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
  at += 46 + nameLength + u16(bytes, at + 30) + u16(bytes, at + 32);
  const start = local + 30 + u16(bytes, local + 26) + u16(bytes, local + 28);
  const data = bytes.subarray(start, start + size);
  if (method === 0) files.set(name, data);
  else if (method === 8) files.set(name, await inflate(data));
 }
 return files;
}

const entities: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'" };
const unescapeXml = (s: string) => s.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e: string) =>
 e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : entities[e.toLowerCase()]);
// The text of the <t> elements inside a piece of XML (a shared string may be split into runs).
const texts = (xml: string) => [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m => unescapeXml(m[1])).join("");
const column = (ref: string) => [...ref.replace(/\d+$/, "")].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

// readXlsx reads the first sheet of a workbook.
export async function readXlsx(bytes: Uint8Array): Promise<Sheet> {
 const [first] = await readXlsxSheets(bytes, 1);
 return first.rows;
}

// readXlsxSheets reads the sheets of a workbook in their order (the first limit of them), each by its name.
export async function readXlsxSheets(bytes: Uint8Array, limit = Infinity): Promise<{ name: string; rows: Sheet }[]> {
 const files = await unzip(bytes);
 const text = (name: string) => { const f = files.get(name); return f ? new TextDecoder().decode(f) : ""; };
 const shared = [...text("xl/sharedStrings.xml").matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => texts(m[1]));
 const rels = text("xl/_rels/workbook.xml.rels");
 // A sheet is found through its relationship (usually xl/worksheets/sheetN.xml).
 const sheetPath = (rid: string) => {
  const target = rels.match(new RegExp(`<Relationship\\b[^>]*\\bId="${rid}"[^>]*\\bTarget="([^"]+)"`))?.[1]
   ?? rels.match(new RegExp(`<Relationship\\b[^>]*\\bTarget="([^"]+)"[^>]*\\bId="${rid}"`))?.[1];
  return target ? target.startsWith("/") ? target.slice(1) : `xl/${target}` : "";
 };
 const sheets = [...text("xl/workbook.xml").matchAll(/<sheet\b([^>]*)\/?>/g)].map(m => ({ name: unescapeXml(m[1].match(/\bname="([^"]*)"/)?.[1] ?? ""), rid: m[1].match(/\br:id="([^"]+)"/)?.[1] ?? "" }));
 const out: { name: string; rows: Sheet }[] = [];
 for (const sheet of sheets.length ? sheets : [{ name: "", rid: "" }]) {
  if (out.length >= limit) break;
  const xml = (sheet.rid && text(sheetPath(sheet.rid))) || (out.length === 0 ? text("xl/worksheets/sheet1.xml") : "");
  if (xml) out.push({ name: sheet.name, rows: sheetRows(xml, shared) });
 }
 if (!out.length) throw new Error("в файле нет листа");
 return out;
}

function sheetRows(xml: string, shared: string[]): Sheet {
 const rows: Sheet = [];
 for (const row of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
  const index = Number(row[1].match(/\br="(\d+)"/)?.[1] ?? rows.length + 1) - 1;
  const cells: Cell[] = [];
  for (const c of (row[2] ?? "").matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
   const attrs = c[1], body = c[2] ?? "";
   const ref = attrs.match(/\br="([A-Z]+\d+)"/)?.[1];
   const type = attrs.match(/\bt="(\w+)"/)?.[1];
   const v = body.match(/<v>([\s\S]*?)<\/v>/)?.[1];
   let value: Cell = "";
   if (type === "s") value = shared[Number(v)] ?? "";
   else if (type === "inlineStr") value = texts(body);
   else if (type === "str" || type === "e") value = v === undefined ? "" : unescapeXml(v);
   else if (type === "b") value = v === "1" ? "TRUE" : "FALSE";
   else if (v !== undefined) value = Number(v);
   cells[ref ? column(ref) : cells.length] = value;
  }
  rows[index] = Array.from(cells, v => v ?? "");
 }
 return Array.from(rows, v => v ?? []);
}

// readCsv reads text with ; , or tab between cells and "quoted" cells.
export function readCsv(text: string): Sheet {
 const first = text.split(/\r?\n/, 1)[0] ?? "";
 const sep = [";", "\t", ","].map(s => [s, first.split(s).length] as const).sort((a, b) => b[1] - a[1])[0][0];
 const rows: Sheet = [];
 let row: Cell[] = [], cell = "", quoted = false;
 for (let i = 0; i < text.length; i++) {
  const ch = text[i];
  if (quoted) {
   if (ch === "\"" && text[i + 1] === "\"") { cell += "\""; i++; } else if (ch === "\"") quoted = false; else cell += ch;
  } else if (ch === "\"") quoted = true;
  else if (ch === sep) { row.push(cell); cell = ""; }
  else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
  else cell += ch;
 }
 if (cell || row.length) { row.push(cell); rows.push(row); }
 return rows;
}

// readSheet reads an .xlsx or .csv file; anything else is refused with a message for the user.
export async function readSheet(name: string, bytes: Uint8Array): Promise<Sheet> {
 if (/\.xlsx$/i.test(name)) return readXlsx(bytes);
 if (/\.csv$/i.test(name)) {
  const utf8 = new TextDecoder("utf-8").decode(bytes);
  return readCsv((utf8.includes("\uFFFD") ? new TextDecoder("windows-1251").decode(bytes) : utf8).replace(/^\uFEFF/, ""));
 }
 if (/\.xls$/i.test(name)) throw new Error("Старый формат .xls не читается — сохраните файл в Excel как .xlsx.");
 throw new Error("Нужен файл Excel (.xlsx) или .csv.");
}

const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ c >>> 1 : c >>> 1; return c >>> 0; });
const crc32 = (b: Uint8Array) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ c >>> 8; return (c ^ 0xffffffff) >>> 0; };

// zip packs files without compression.
function zip(files: [string, string][]): Uint8Array {
 const enc = new TextEncoder(), parts: Uint8Array[] = [], dir: Uint8Array[] = [];
 let offset = 0;
 for (const [name, content] of files) {
  const n = enc.encode(name), data = enc.encode(content), crc = crc32(data);
  const head = new Uint8Array(30 + n.length), v = new DataView(head.buffer);
  v.setUint32(0, 0x04034b50, true); v.setUint16(4, 20, true); v.setUint16(6, 0x0800, true);
  v.setUint32(14, crc, true); v.setUint32(18, data.length, true); v.setUint32(22, data.length, true); v.setUint16(26, n.length, true);
  head.set(n, 30);
  const entry = new Uint8Array(46 + n.length), d = new DataView(entry.buffer);
  d.setUint32(0, 0x02014b50, true); d.setUint16(4, 20, true); d.setUint16(6, 20, true); d.setUint16(8, 0x0800, true);
  d.setUint32(16, crc, true); d.setUint32(20, data.length, true); d.setUint32(24, data.length, true); d.setUint16(28, n.length, true); d.setUint32(42, offset, true);
  entry.set(n, 46);
  parts.push(head, data);
  dir.push(entry);
  offset += head.length + data.length;
 }
 const size = dir.reduce((a, b) => a + b.length, 0), end = new Uint8Array(22), e = new DataView(end.buffer);
 e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, offset, true);
 const out = new Uint8Array(offset + size + 22);
 let at = 0;
 for (const p of [...parts, ...dir, end]) { out.set(p, at); at += p.length; }
 return out;
}

const escapeXml = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" })[c] as string);
const letters = (n: number): string => n < 26 ? String.fromCharCode(65 + n) : letters(Math.floor(n / 26) - 1) + letters(n % 26);

// writeXlsx makes a workbook of one sheet; widths are the column widths in characters.
export function writeXlsx(sheetName: string, rows: Cell[][], widths: number[] = []): Uint8Array {
 const cells = rows.map((row, r) => `<row r="${r + 1}">${row.map((v, c) => {
  const ref = `${letters(c)}${r + 1}`;
  return typeof v === "number" ? `<c r="${ref}"><v>${v}</v></c>` : v === "" ? "" : `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(v)}</t></is></c>`;
 }).join("")}</row>`).join("");
 const cols = widths.length ? `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>` : "";
 const ns = "http://schemas.openxmlformats.org";
 return zip([
  ["[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="${ns}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`],
  ["_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${ns}/package/2006/relationships"><Relationship Id="rId1" Type="${ns}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
  ["xl/workbook.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="${ns}/spreadsheetml/2006/main" xmlns:r="${ns}/officeDocument/2006/relationships"><sheets><sheet name="${escapeXml(sheetName.slice(0, 31))}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
  ["xl/_rels/workbook.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${ns}/package/2006/relationships"><Relationship Id="rId1" Type="${ns}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`],
  ["xl/worksheets/sheet1.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="${ns}/spreadsheetml/2006/main">${cols}<sheetData>${cells}</sheetData></worksheet>`],
 ]);
}
