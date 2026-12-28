import { formatScannedMark } from "../../shared/lib/format-scanned-mark";

// Markdowns (уценка): a position is a batch — a product with its production and expiry dates in a store. The office approves (with a
// discount) or rejects a batch in «АРМ товароведа»; nobody deciding, RMS approves it automatically after a while with a
// fixed discount — the store is not told so. Dates are YYYY-MM-DD, moments YYYY-MM-DDTHH:MM:SS (the RMS timezone).
// kind: the same table keeps the returns and the write-offs of the stores (the store list has markdowns only);
// decision: the message of the office to the store; cancelled — the store withdrew its request before the decision.
export type MarkdownStatus = "pending" | "approved" | "rejected" | "done" | "cancelled";
export type Markdown = {
 id: number; store_id: string; store_code: string; store_name: string; product_id: string; code: string; name: string; barcode: string;
 is_weight: boolean; price: string | null; quantity: number; produced: string; expires: string; shelf_life: string; comment: string;
 status: MarkdownStatus; discount: number | null;
 created_by: string; created_at: string; status_by: string; status_at: string; photos: string[];
 kind: "markdown" | "return" | "writeoff"; reason: string; decision: string; checked_by: string; checked_at: string;
 // manual: the office cancelled its approval — it waits for the office, RMS does not approve it automatically.
 manual?: boolean;
 // auto_at: when RMS approves the pending markdown automatically if the office does not decide it (the office only).
 // rule: the code of the rule that approves it then or approved it; review: the approval by the rule is shown for the
 // check (without a rule what RMS approved is simply approved).
 auto_at?: string; rule?: string; review?: boolean;
 // marked: the product is marked (Честный ЗНАК); marks — the marking codes of its units, one per unit.
 marked?: boolean; marks?: string[];
 // A return or a write-off sent (done): the return request it went to 1C with, its status in 1C and the sending
 // (pending, processing, done, failed); document — the number of the document of 1C for a return (empty until 1C
 // gives it), the one entered by the store for a write-off.
 return_request_id?: string; return_status?: string; return_queue?: string; document?: string;
};
export type GoodsKind = Markdown["kind"];
export type MarkdownInput = { kind?: GoodsKind; store_id: string; product_id: string; quantity: number; produced: string; expires: string; shelf_life: string; comment: string; marks: string[]; reason_id?: number };
export type MarkdownProduct = { id: string; code: string; name: string; barcode: string; is_weight: boolean; marked?: boolean; price: string | null; quantity: number };

export const statusLabels: Record<MarkdownStatus, string> = { pending: "На согласовании", approved: "Согласована", rejected: "Отклонена", done: "Завершена", cancelled: "Отозвана" };
// The store list: statuses in this order, rejected, finished and withdrawn ones are those of today.
export const storeStatusOrder: MarkdownStatus[] = ["pending", "approved", "rejected", "done", "cancelled"];
export const storeChipLabels: Record<MarkdownStatus, string> = { pending: "На согласовании", approved: "Согласованы", rejected: "Отклонены сегодня", done: "Завершены сегодня", cancelled: "Отозваны сегодня" };
// The store window of a kind: «Уценка», «Возврат» and «Списание» are the same window. A return or a write-off approved
// is sent by the store (done): a return goes to 1C, a write-off is written off with its document; the sent ones stay
// for a week (a return — until 1C gives the number of its document).
// The kinds a store may not add batches to / send its approved batches of for now (their lists stay).
export const addClosedKinds: readonly GoodsKind[] = ["return"];
export const sendClosedKinds: readonly GoodsKind[] = ["return"];
export type KindTexts = { title: string; tile: string; add: string; newTitle: string; empty: string; scanHint: string; duplicate: string; markTaken: string; sent: string;
 send: string; done: string; doneChip: string };
export const kindTexts: Record<GoodsKind, KindTexts> = {
 markdown: { title: "Уценка", tile: "Товары на уценку", add: "Добавить товар на уценку", newTitle: "Добавить на уценку", empty: "Товаров на уценке нет.", scanHint: "Отсканируйте товар, который нужно уценить.",
  duplicate: "Эта партия уже на уценке", markTaken: "Марка уже в другой заявке на уценку", sent: "Партия отправлена на согласование", send: "", done: "Завершена", doneChip: "Завершены сегодня" },
 return: { title: "Возврат", tile: "Товары на возврат поставщику", add: "Добавить товар на возврат", newTitle: "Добавить на возврат", empty: "Товаров на возврат нет.", scanHint: "Отсканируйте товар, который нужно вернуть.",
  duplicate: "Эта партия уже на возврате", markTaken: "Марка уже в другой заявке на возврат", sent: "Партия отправлена на согласование возврата", send: "Вернуть товар", done: "Отправлена в 1С", doneChip: "Отправлены в 1С" },
 writeoff: { title: "Списание", tile: "Товары на списание", add: "Добавить товар на списание", newTitle: "Добавить на списание", empty: "Товаров на списание нет.", scanHint: "Отсканируйте товар, который нужно списать.",
  duplicate: "Эта партия уже на списании", markTaken: "Марка уже в другой заявке на списание", sent: "Партия отправлена на согласование списания", send: "Списать товар", done: "Списана", doneChip: "Списаны" },
};
export function kindStatusLabel(status: MarkdownStatus, kind: GoodsKind = "markdown") { return status === "done" ? kindTexts[kind].done : statusLabels[status]; }
export function kindChipLabel(status: MarkdownStatus, kind: GoodsKind = "markdown") { return status === "done" ? kindTexts[kind].doneChip : storeChipLabels[status]; }
// The document of a sent return or write-off as the store sees it.
export function documentLabel(v: Pick<Markdown, "kind" | "status" | "document" | "return_request_id" | "return_queue" | "return_status">) {
 if (v.status !== "done" || v.kind === "markdown") return "";
 if (v.kind === "writeoff") return v.document ? `Документ списания: ${v.document}` : "Реквизит документа не указан";
 if (!v.return_request_id) return "Завершена без отправки в 1С";
 if (v.document) return `Документ 1С № ${v.document}${v.return_status === "COMPLETED" ? " · завершён" : v.return_status === "CANCELLED" ? " · отменён в 1С" : ""}`;
 if (v.return_queue === "failed") return "Ошибка отправки в 1С — RMS повторит позже";
 if (v.return_status === "CANCELLED") return "Отменён в 1С";
 return v.return_queue === "done" ? "Принят 1С — ждём номер документа" : "Отправляется в 1С…";
}
export const maxComment = 1000;

const DAY = 864e5;
export function parseDate(value: string): Date | null {
 const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
 if (!m) return null;
 const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
 return d.getUTCMonth() === +m[2] - 1 ? d : null;
}
export function isoDate(d: Date) { return d.toISOString().slice(0, 10); }
// Today of the browser as YYYY-MM-DD (the store's local day).
export function localToday(now = new Date()) { return isoDate(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()))); }
export function daysBetween(from: string, to: string) {
 const a = parseDate(from), b = parseDate(to);
 return a && b ? Math.round((b.getTime() - a.getTime()) / DAY) : 0;
}
export function plural(n: number, one: string, few: string, many: string) {
 const m = Math.abs(n) % 10, h = Math.abs(n) % 100;
 return m === 1 && h !== 11 ? one : m >= 2 && m <= 4 && (h < 10 || h >= 20) ? few : many;
}
export function daysLeftLabel(expires: string, today: string) {
 const n = daysBetween(today, expires);
 return n < 0 ? "истёк" : `${n} ${plural(n, "день", "дня", "дней")}`;
}
// «2026-11-05» → «05.11.2026», short — «05.11».
export function formatDate(value: string, short = false) {
 const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
 return m ? short ? `${m[3]}.${m[2]}` : `${m[3]}.${m[2]}.${m[1]}` : "";
}
export function formatMoment(value: string) {
 const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
 return m ? `${m[3]}.${m[2]}.${m[1]} ${m[4]}:${m[5]}` : "";
}
export function formatMoney(value: number) { return `${new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(value)} ₽`; }
export function formatQuantity(quantity: number, weighed: boolean) {
 return weighed ? `${quantity.toLocaleString("ru-RU", { minimumFractionDigits: 3, maximumFractionDigits: 3 })} кг` : `${quantity} шт`;
}
export function formatPrice(price: string | null, weighed: boolean) {
 const n = Number(price ?? "");
 return price !== null && Number.isFinite(n) && n > 0 ? `${formatMoney(n)}${weighed ? "/кг" : ""}` : "нет цены";
}
// A weighed product is shown by its PLU (1C keeps it as the template 2_PPPPP00000_).
export function codeLabel(v: Pick<Markdown, "barcode" | "is_weight">) {
 const plu = /^2_(\d{5})00000_$/.exec(v.barcode);
 return plu ? `Весовой · PLU ${plu[1]}` : v.barcode ? `Штрихкод ${v.barcode}` : v.is_weight ? "Весовой" : "Без штрихкода";
}
// The short code of a row (as the prototype): the barcode, or PLU of a weighed product.
export function shortCode(v: Pick<Markdown, "barcode" | "is_weight">) {
 const plu = /^2_(\d{5})00000_$/.exec(v.barcode);
 return plu ? `PLU ${plu[1]}` : v.barcode || (v.is_weight ? "весовой" : "—");
}
// The name without the 1C marks «$» and «*» at its start (the markdown screens show it as the prototype does).
export function displayName(name: string) { return name.replace(/^[\s$*]+/, ""); }
// The price after the discount, down to whole rubles: never above the approved discount (agreed instead of the …9 ₽
// rounding of the prototype, which lifts cheap goods above the discount).
export function discountedPrice(price: number, discount: number) {
 return Math.max(0, Math.floor(price * (1 - discount / 100) + 1e-9));
}

// The store list: the counts by status, the positions of a status (or all) sorted by a date and grouped by status
// (in storeStatusOrder) or by product (rows of one product together, in the order of their first row).
export type MarkdownView = { group: "status" | "product"; sort: "produced" | "expires"; dir: 1 | -1 };
export const defaultView: MarkdownView = { group: "status", sort: "expires", dir: 1 };
export function statusCounts(list: Pick<Markdown, "status">[]) {
 const counts: Record<MarkdownStatus, number> = { pending: 0, approved: 0, rejected: 0, done: 0, cancelled: 0 };
 for (const v of list) counts[v.status]++;
 return counts;
}
export function arrangeMarkdowns<T extends Pick<Markdown, "status" | "product_id" | "produced" | "expires" | "id">>(list: T[], filter: MarkdownStatus | "all", view: MarkdownView) {
 const rows = (filter === "all" ? list : list.filter(v => v.status === filter)).slice()
  .sort((a, b) => a[view.sort].localeCompare(b[view.sort]) * view.dir || a.expires.localeCompare(b.expires) || a.id - b.id);
 if (view.group === "status") return storeStatusOrder.flatMap(s => rows.filter(v => v.status === s));
 const order: string[] = [], by = new Map<string, T[]>();
 for (const v of rows) { if (!by.has(v.product_id)) { by.set(v.product_id, []); order.push(v.product_id); } by.get(v.product_id)!.push(v); }
 return order.flatMap(id => by.get(id)!);
}

// The form of a batch: the production date, the shelf life (days or months) and the expiry date are linked — any
// two give the third, which is marked «авто». A marked product is counted by its marking codes (marks), one per unit.
export type ShelfUnit = "сут" | "мес";
export type BatchDraft = { produced: string; shelf: string; unit: ShelfUnit; expires: string; auto: "" | "produced" | "shelf" | "expires"; quantity: string; comment: string; marks: string[]; reason: number | null };
export function emptyBatch(): BatchDraft { return { produced: "", shelf: "", unit: "сут", expires: "", auto: "", quantity: "", comment: "", marks: [], reason: null }; }
function addMonths(d: Date, n: number) {
 return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, d.getUTCDate()));
}
export function addShelf(produced: Date, n: number, unit: ShelfUnit) { return unit === "мес" ? addMonths(produced, n) : new Date(produced.getTime() + n * DAY); }
export function subShelf(expires: Date, n: number, unit: ShelfUnit) { return unit === "мес" ? addMonths(expires, -n) : new Date(expires.getTime() - n * DAY); }
// The shelf life between two dates: whole months when it is exactly N months, days otherwise.
export function shelfBetween(produced: Date, expires: Date): { n: number; unit: ShelfUnit } {
 for (let m = 1; m <= 60; m++) if (addMonths(produced, m).getTime() === expires.getTime()) return { n: m, unit: "мес" };
 return { n: Math.round((expires.getTime() - produced.getTime()) / DAY), unit: "сут" };
}
// Recomputes the third date after a field changed.
export function relink(draft: BatchDraft, changed: "produced" | "shelf" | "unit" | "expires"): BatchDraft {
 const d = { ...draft, auto: draft.auto === changed ? "" as const : draft.auto };
 const p = parseDate(d.produced), x = parseDate(d.expires), n = parseInt(d.shelf, 10), hasN = n > 0;
 if (changed === "expires") {
  if (p && x && x > p) { const s = shelfBetween(p, x); return { ...d, shelf: String(s.n), unit: s.unit, auto: "shelf" }; }
  if (!p && x && hasN) return { ...d, produced: isoDate(subShelf(x, n, d.unit)), auto: "produced" };
  return d;
 }
 if (p && hasN) return { ...d, expires: isoDate(addShelf(p, n, d.unit)), auto: "expires" };
 if (changed !== "produced" && x && hasN) return { ...d, produced: isoDate(subShelf(x, n, d.unit)), auto: "produced" };
 if (changed === "produced" && p && x && x > p) { const s = shelfBetween(p, x); return { ...d, shelf: String(s.n), unit: s.unit, auto: "shelf" }; }
 return d;
}
// A quantity typed by hand: whole pieces, or kg with up to 3 decimals («1,245»).
export function parseQuantity(value: string, weighed: boolean) {
 const n = Number(value.replace(",", ".").replace(/\s/g, ""));
 if (!Number.isFinite(n) || n <= 0) return null;
 return weighed ? Math.round(n * 1000) / 1000 : Number.isInteger(n) ? n : null;
}
export function formatQuantityInput(quantity: number, weighed: boolean) {
 return weighed ? quantity.toLocaleString("ru-RU", { minimumFractionDigits: 3, maximumFractionDigits: 3, useGrouping: false }) : String(quantity);
}
// What is wrong (shown at once) and what is missing (the send button waits) in the form. A batch (the product with
// both dates) already pending or approved in the store is a duplicate; a finished or withdrawn one may be sent again,
// the same product with another date is another batch. A marking code may be in one active request only.
// An expired batch is written off or returned, not marked down. reasons — the typical reasons when one must be chosen;
// «Другое» (other) needs a comment.
export function batchErrors(draft: BatchDraft, product: Pick<MarkdownProduct, "id" | "is_weight" | "marked">, opts: { today: string; list: Pick<Markdown, "product_id" | "produced" | "expires" | "status" | "marks">[]; photos: number; mobile: boolean; kind?: GoodsKind; reasons?: { id: number; other: boolean }[] }) {
 const wrong: string[] = [], missing: string[] = [];
 const kind = opts.kind ?? "markdown";
 const p = parseDate(draft.produced), x = parseDate(draft.expires), today = parseDate(opts.today)!;
 if (!p) missing.push("дата производства");
 else if (p > today) wrong.push("Дата производства не может быть в будущем");
 if (!x) missing.push("годен до");
 else if (p && x <= p) wrong.push("«Годен до» раньше даты производства");
 else if (x < today && kind === "markdown") wrong.push("Срок истёк — это списание, а не уценка");
 const active = opts.list.filter(v => v.status === "pending" || v.status === "approved");
 const same = p && x && active.find(v => v.product_id === product.id && v.produced === draft.produced && v.expires === draft.expires);
 if (same) wrong.push(`${kindTexts[kind].duplicate} (статус: ${statusLabels[same.status]})`);
 if (product.marked) {
  if (!draft.marks.length) missing.push("марки");
  const taken = draft.marks.filter(m => active.some(v => v.marks?.includes(m)));
  if (taken.length) wrong.push(`${kindTexts[kind].markTaken}: ${taken.length} шт`);
 } else if (!draft.quantity.trim()) missing.push(product.is_weight ? "вес" : "количество");
 else if (parseQuantity(draft.quantity, product.is_weight) === null) wrong.push(product.is_weight ? "Вес — число больше нуля, до 3 знаков после запятой" : "Количество — целое число больше нуля");
 if (opts.mobile && opts.photos === 0) missing.push("фото");
 const reason = opts.reasons?.find(r => r.id === draft.reason);
 if (opts.reasons && !reason) missing.push("причина");
 if ((!opts.mobile || reason?.other) && !draft.comment.trim()) missing.push("комментарий");
 if (draft.comment.length > maxComment) wrong.push(`Комментарий — не длиннее ${maxComment} символов`);
 return { wrong, missing, ok: !wrong.length && !missing.length };
}
export function batchInput(draft: BatchDraft, product: Pick<MarkdownProduct, "id" | "is_weight" | "marked">, storeID: string, kind?: GoodsKind): MarkdownInput {
 const marks = product.marked ? draft.marks : [];
 return { ...(kind && kind !== "markdown" ? { kind } : {}), store_id: storeID, product_id: product.id, quantity: product.marked ? marks.length : parseQuantity(draft.quantity, product.is_weight) ?? 0, produced: draft.produced, expires: draft.expires,
  shelf_life: draft.shelf ? `${draft.shelf} ${draft.unit}` : "", comment: draft.comment.trim(), marks, ...(draft.reason !== null ? { reason_id: draft.reason } : {}) };
}
// A scanned marking code (DataMatrix of Честный ЗНАК): the canonical code «(01)GTIN(21)serial…» and the barcodes its
// product may be kept by in 1C (EAN-13 is the GTIN without its leading zero); null — the scan is not a marking code.
export function scannedMark(value: string): { mark: string; barcodes: string[] } | null {
 const mark = formatScannedMark(value.trim());
 if (!markPattern.test(mark)) return null;
 const gtin = mark.slice(4, 18);
 return { mark, barcodes: [...new Set([gtin.replace(/^0/, ""), gtin, gtin.replace(/^0+/, "")])] };
}
export const markPattern = /^\(01\)\d{14}\(21\).+/;
// A marking code for a list: the GTIN and the serial, without the crypto tail.
export function shortMark(mark: string) {
 const m = /^\(01\)(\d{14})\(21\)(.*?)(?:\(9[123]\)|$)/.exec(mark);
 return m ? `${m[1]} · ${m[2]}` : mark;
}
// The shelf life of a position: as sent, or computed from its dates.
export function shelfLabel(v: Pick<Markdown, "shelf_life" | "produced" | "expires">) {
 if (v.shelf_life) return v.shelf_life;
 const p = parseDate(v.produced), x = parseDate(v.expires);
 if (!p || !x) return "—";
 const s = shelfBetween(p, x);
 return `${s.n} ${s.unit}`;
}
