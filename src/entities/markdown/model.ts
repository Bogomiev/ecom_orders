// Markdowns (уценка): a position is a batch — a product and its production date in a store. The office approves (with a
// discount) or rejects a batch in «АРМ товароведа»; nobody deciding, RMS approves it automatically after a while with a
// fixed discount — the store is not told so. Dates are YYYY-MM-DD, moments YYYY-MM-DDTHH:MM:SS (the RMS timezone).
// kind: the same table keeps the returns and the write-offs of the stores (the store list has markdowns only);
// decision: the message of the office to the store.
export type MarkdownStatus = "pending" | "approved" | "rejected" | "done";
export type Markdown = {
 id: number; store_id: string; store_code: string; store_name: string; product_id: string; code: string; name: string; barcode: string;
 is_weight: boolean; price: string | null; quantity: number; produced: string; expires: string; shelf_life: string; comment: string;
 status: MarkdownStatus; discount: number | null;
 created_by: string; created_at: string; status_by: string; status_at: string; photos: string[];
 kind: "markdown" | "return" | "writeoff"; reason: string; decision: string; checked_by: string; checked_at: string;
 // manual: the office cancelled its approval — it waits for the office, RMS does not approve it automatically.
 manual?: boolean;
};
export type MarkdownInput = { store_id: string; product_id: string; quantity: number; produced: string; expires: string; shelf_life: string; comment: string };
export type MarkdownProduct = { id: string; code: string; name: string; barcode: string; is_weight: boolean; price: string | null; quantity: number };

export const statusLabels: Record<MarkdownStatus, string> = { pending: "На согласовании", approved: "Согласована", rejected: "Отклонена", done: "Завершена" };
// The store list: statuses in this order, rejected and finished ones are those of today.
export const storeStatusOrder: MarkdownStatus[] = ["pending", "approved", "rejected", "done"];
export const storeChipLabels: Record<MarkdownStatus, string> = { pending: "На согласовании", approved: "Согласованы", rejected: "Отклонены сегодня", done: "Завершены сегодня" };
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
// The name without the 1C mark $$$ at its start (the markdown screens show it as the prototype does).
export function displayName(name: string) { return name.replace(/^\s*\$+\s*/, ""); }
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
 const counts: Record<MarkdownStatus, number> = { pending: 0, approved: 0, rejected: 0, done: 0 };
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
// two give the third, which is marked «авто».
export type ShelfUnit = "сут" | "мес";
export type BatchDraft = { produced: string; shelf: string; unit: ShelfUnit; expires: string; auto: "" | "produced" | "shelf" | "expires"; quantity: string; comment: string };
export function emptyBatch(): BatchDraft { return { produced: "", shelf: "", unit: "сут", expires: "", auto: "", quantity: "", comment: "" }; }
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
// What is wrong (shown at once) and what is missing (the send button waits) in the form. A batch already pending or
// approved in the store is a duplicate; a finished one may be sent again.
export function batchErrors(draft: BatchDraft, product: Pick<MarkdownProduct, "id" | "is_weight">, opts: { today: string; list: Pick<Markdown, "product_id" | "produced" | "status">[]; photos: number; mobile: boolean }) {
 const wrong: string[] = [], missing: string[] = [];
 const p = parseDate(draft.produced), x = parseDate(draft.expires), today = parseDate(opts.today)!;
 if (!p) missing.push("дата производства");
 else if (p > today) wrong.push("Дата производства не может быть в будущем");
 if (!x) missing.push("годен до");
 else if (p && x <= p) wrong.push("«Годен до» раньше даты производства");
 else if (x < today) wrong.push("Срок истёк — это списание, а не уценка");
 const same = p && opts.list.find(v => v.product_id === product.id && v.produced === draft.produced && (v.status === "pending" || v.status === "approved"));
 if (same) wrong.push(`Эта партия уже на уценке (статус: ${statusLabels[same.status]})`);
 if (!draft.quantity.trim()) missing.push(product.is_weight ? "вес" : "количество");
 else if (parseQuantity(draft.quantity, product.is_weight) === null) wrong.push(product.is_weight ? "Вес — число больше нуля, до 3 знаков после запятой" : "Количество — целое число больше нуля");
 if (opts.mobile && opts.photos === 0) missing.push("фото");
 if (!opts.mobile && !draft.comment.trim()) missing.push("комментарий");
 if (draft.comment.length > maxComment) wrong.push(`Комментарий — не длиннее ${maxComment} символов`);
 return { wrong, missing, ok: !wrong.length && !missing.length };
}
export function batchInput(draft: BatchDraft, product: Pick<MarkdownProduct, "id" | "is_weight">, storeID: string): MarkdownInput {
 return { store_id: storeID, product_id: product.id, quantity: parseQuantity(draft.quantity, product.is_weight) ?? 0, produced: draft.produced, expires: draft.expires,
  shelf_life: draft.shelf ? `${draft.shelf} ${draft.unit}` : "", comment: draft.comment.trim() };
}
// The shelf life of a position: as sent, or computed from its dates.
export function shelfLabel(v: Pick<Markdown, "shelf_life" | "produced" | "expires">) {
 if (v.shelf_life) return v.shelf_life;
 const p = parseDate(v.produced), x = parseDate(v.expires);
 if (!p || !x) return "—";
 const s = shelfBetween(p, x);
 return `${s.n} ${s.unit}`;
}
