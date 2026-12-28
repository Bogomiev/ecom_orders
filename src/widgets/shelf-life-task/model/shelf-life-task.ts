import { displayName, formatDate, formatQuantity, formatQuantityInput } from "../../../entities/markdown/model";
import {
 actionBlock, daysLabel, earliestOf, expiryOf, leftOf, markdownDue, markdownPercent, parseAmount, toneOf, type LotAction, type LotDraft, type ShelfLifeItemLot, type ShelfLifeTaskItem, type Tone,
} from "../../../entities/shelf-life/model";

// The store task «Контроль сроков годности»: a position with its earliest date on sale and the days left to its expiry.
export type ItemView = { item: ShelfLifeTaskItem; produced: string; quantity: number | null; left: number | null; tone: Tone | "none"; checked: boolean; expired: boolean };
export function itemView(item: ShelfLifeTaskItem, today: string): ItemView {
 const e = earliestOf(item), left = e ? leftOf(today, e.produced, item.shelf_life) : null;
 return { item, produced: e?.produced ?? "", quantity: e?.quantity ?? null, left, tone: left === null ? "none" : toneOf(left), checked: Boolean(item.checked_at), expired: left !== null && left < 0 };
}

export type ItemFilter = "all" | "todo" | "expired" | "requests";
export function taskCounts(views: ItemView[]) {
 return { total: views.length, checked: views.filter(v => v.checked).length, expired: views.filter(v => v.expired).length, requests: views.filter(v => v.item.requests.length > 0).length };
}
// The positions by the storage groups: the nearest expiry first (unknown dates — first of all, they must be looked at),
// the groups by their nearest expiry.
export function groupItems(views: ItemView[], { query, filter }: { query: string; filter: ItemFilter }) {
 const q = query.trim().toLowerCase();
 const list = views.filter(v => (!q || displayName(v.item.name).toLowerCase().includes(q) || v.item.code.toLowerCase().includes(q) || v.item.barcode.includes(q))
  && (filter === "all" || filter === "todo" && !v.checked || filter === "expired" && v.expired || filter === "requests" && v.item.requests.length > 0));
 const rank = (v: ItemView) => v.left ?? -1e6;
 const groups = new Map<string, ItemView[]>();
 for (const v of [...list].sort((a, b) => rank(a) - rank(b) || displayName(a.item.name).localeCompare(displayName(b.item.name), "ru"))) groups.set(v.item.storage_group, [...(groups.get(v.item.storage_group) ?? []), v]);
 return [...groups.entries()].map(([name, items]) => ({ name, items })).sort((a, b) => rank(a.items[0]) - rank(b.items[0]) || (a.name || "я").localeCompare(b.name || "я", "ru"));
}

// The rows of the dates of a position: the saved ones (with a request — fixed), else the date of the last control with
// the quantity to count again, else one empty row.
export function draftLots(item: ShelfLifeTaskItem): LotDraft[] {
 if (item.checked_at && item.lots.length) return item.lots.map(l => ({ produced: l.produced, quantity: formatQuantityInput(l.quantity, item.is_weight), action: l.action, markdown_id: l.markdown_id, fixed: Boolean(l.markdown_id), dated: true }));
 if (item.last) return [{ produced: item.last.produced, quantity: "", dated: true }];
 return [{ produced: "", quantity: "" }];
}
export function lotInputs(lots: LotDraft[], weighed: boolean): ShelfLifeItemLot[] {
 return lots.map(l => ({ produced: l.produced, quantity: parseAmount(l.quantity, weighed) ?? 0, ...(l.action ? { action: l.action } : {}), ...(l.markdown_id ? { markdown_id: l.markdown_id } : {}) }));
}

// A quantity of a forecast: a weighed one to grams, pieces to a tenth («≈ 1,4 шт»).
const about = (n: number, weighed: boolean) => weighed ? formatQuantity(Math.round(n * 1000) / 1000, true) : `${String(Math.round(n * 10) / 10).replace(".", ",")} шт`;

// The advice of a date (the note above the dates and the action lit in its row): expired or the last day — remove from
// sale and write off; within the markdown of the rule — the markdown with its percent; far more than sells in four weeks
// and the return still allowed — the return with its last day; else the forecast alone, without an action.
export type AdviceTone = Tone | "info";
export type LotAdvice = { tone: AdviceTone; action: LotAction | null; text: string };
export function lotAdvice(item: ShelfLifeTaskItem, today: string, produced: string, quantity: number | null): LotAdvice | null {
 if (!produced || produced > today) return null;
 const left = leftOf(today, produced, item.shelf_life), expires = formatDate(expiryOf(produced, item.shelf_life));
 if (left < 0) return { tone: "exp", action: "writeoff", text: `Срок годности истёк ${expires} — товар нужно убрать с продажи и оформить заявку.` };
 if (left === 0) return { tone: "crit", action: "writeoff", text: `Сегодня последний день срока — после закрытия уберите товар с продажи и оформите списание.` };
 if (!quantity || quantity <= 0) return null;
 const w = item.is_weight, sold = item.sales_week / 7 * (left + 1), week = about(item.sales_week, w);
 const fc = item.sales_week <= 0 ? `продаж за неделю не было — до ${expires} товар, скорее всего, не продастся` : sold >= quantity ? `при продажах ${week} в неделю товар успеет продаться до ${expires}`
  : `при продажах ${week} в неделю до ${expires} продастся ≈ ${about(sold, w)} из ${about(quantity, w)}, останется ≈ ${about(quantity - sold, w)}`;
 const percent = markdownPercent(item.markdown, item.steps, left);
 if (markdownDue(item.markdown, left)) return { tone: "warn", action: "markdown", text: `До конца срока ${daysLabel(left)} — по правилу ${percent !== null ? `уценка −${percent}%` : "пора уценивать"}. Прогноз: ${fc}.` };
 if (left > 30 && quantity > item.sales_week * 4 && !actionBlock(item, "return", left) && item.return) {
  const last = formatDate(expiryOf(produced, item.shelf_life - (item.return.days ?? 0)));
  return { tone: "info", action: "return", text: `На полке ${about(quantity, w)} — больше, чем продаётся за 4 недели (≈ ${about(item.sales_week * 4, w)}). Верните поставщику: возврат принимается до ${last}.` };
 }
 return { tone: sold >= quantity ? "ok" : "warn", action: null, text: `Прогноз: ${fc}.` };
}

// What is counted against the stock by the books: «Учтено N из M по учёту» with the difference (a hint, saving goes on).
export function countedText(total: number, stock: number | null, weighed: boolean) {
 const q = (n: number) => formatQuantity(Math.round(n * 1000) / 1000, weighed);
 if (stock === null) return { ok: false, total: q(total), text: "" };
 const diff = Math.round((stock - total) * 1000) / 1000;
 return { ok: diff === 0, total: q(total), text: diff === 0 ? "совпадает с остатком" : `из ${q(stock)} по учёту · ${diff > 0 ? `не указано ${q(diff)}` : `больше учёта на ${q(-diff)}`}` };
}
