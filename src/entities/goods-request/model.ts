import { plural, type Markdown } from "../markdown/model";

// The requests of the stores in «АРМ товароведа» (from the «Уценки, возвраты, списания» prototype): markdowns,
// returns and write-offs, kept by RMS in the markdowns table (a batch of a product in a store with its photos). The
// office approves a request (a markdown — with a discount) or rejects it with a message to the store. A markdown nobody
// decided is approved by RMS automatically (status_by empty). The store may withdraw its
// request before the decision (cancelled): nothing is to be decided then. Moments are
// YYYY-MM-DDTHH:MM:SS in the timezone of RMS (the same as the office's).
export type GoodsRequest = Markdown;
export type RequestKind = Markdown["kind"];
export const requestKinds: RequestKind[] = ["markdown", "return", "writeoff"];
export const kindNames: Record<RequestKind, { one: string; many: string; color: string }> = {
 markdown: { one: "Уценка", many: "Уценки", color: "#7B2FB0" },
 return: { one: "Возврат", many: "Возвраты", color: "#1D5FA8" },
 writeoff: { one: "Списание", many: "Списания", color: "#BC3A2C" },
};

// The answer is due in 4 hours; a request waiting longer is overdue.
export const SLA_MINUTES = 240;
// The variants of the discount (from the prototype); the default one is chosen first, approves many and is the discount
// of an automatic approval.
export const discountVariants = [{ value: 20, name: "Небольшая" }, { value: 30, name: "Стандартная" }, { value: 50, name: "Большая" }, { value: 70, name: "Максимальная" }];
export const defaultDiscount = 30;
export const maxMessage = 1000;
// The quick reasons of a rejection by kind.
export const quickReasons: Record<RequestKind, string[]> = {
 markdown: ["Срок ещё не подошёл", "Нет фото с датой производства", "Товар пригоден — продавайте по обычной цене"],
 return: ["Нет основания для возврата", "Оформите списание", "Нет фото брака"],
 writeoff: ["Оформите уценку вместо списания", "Нет фото", "Оформите возврат поставщику"],
};
// What the store reads when a return or a write-off is approved without a message (a markdown shows its discount). The
// documents of the accounting system are not formed from the requests yet.
export const approvalTemplates: Record<RequestKind, string> = {
 markdown: "",
 return: "Возврат согласован. Отложите товар в зону возврата с пометкой «Возврат поставщику».",
 writeoff: "Списание согласовано. Утилизируйте товар по правилам.",
};

// What cancelling the approval does, told before it is done.
export function revokeWarning(r: Pick<GoodsRequest, "kind" | "status_by">) {
 // Only markdowns are approved automatically: a cancelled one is not any more.
 const what = r.kind === "markdown" ? "Скидка снимется, магазин увидит, что уценка снова ждёт решения. Автоматически она больше не согласуется — решите её вручную." : "Магазин увидит, что заявка снова ждёт решения.";
 return `Отменить ${r.status_by ? "согласование" : "автосогласование"}? Заявка вернётся в «На согласовании». ${what}`;
}

// The lists of the screen, chosen by the tiles: by status; «unchecked» — approved automatically with a check asked and
// not checked yet (they are among «Согласованы» too). The requests withdrawn by the store are only in «Все статусы».
export type RequestFilter = "pending" | "unchecked" | "approved" | "rejected" | "done" | "all";
export const filterNames: Record<RequestFilter, string> = {
 pending: "На согласовании", unchecked: "Автосогласовано, не проверено", approved: "Согласованы", rejected: "Отклонено", done: "Завершено", all: "Все статусы",
};
export const isAuto = (r: Pick<GoodsRequest, "status" | "status_by">) => (r.status === "approved" || r.status === "done") && !r.status_by;
type AutoState = Pick<GoodsRequest, "status" | "status_by" | "checked_at" | "check_required">;
export const isUnchecked = (r: AutoState) => r.status === "approved" && !r.status_by && !r.checked_at && r.check_required === true;
// How an automatic approval stands with the check of an employee.
export const checkLabel = (r: AutoState) => r.checked_at ? "проверено" : isUnchecked(r) ? "не проверено" : "без проверки";
// A pending request the office took over: its approval was cancelled (the status changed since the store sent it) or the
// automatic approval was stopped (it did not).
export const isRevoked = (r: Pick<GoodsRequest, "status" | "manual" | "status_at" | "created_at">) => r.status === "pending" && Boolean(r.manual) && r.status_at !== r.created_at;
export const isHeld = (r: Pick<GoodsRequest, "status" | "manual" | "status_at" | "created_at">) => r.status === "pending" && Boolean(r.manual) && r.status_at === r.created_at;
export function matchesFilter(r: AutoState, filter: RequestFilter) {
 return filter === "all" || (filter === "unchecked" ? isUnchecked(r) : r.status === filter);
}
// A request is acted on in the list (selected, decided, checked, its approval cancelled) while pending or approved.
export const isActionable = (r: Pick<GoodsRequest, "status">) => r.status === "pending" || r.status === "approved";
// Finished: the store finished it (or a document of 1C did) or withdrew it.
export const isFinished = (r: Pick<GoodsRequest, "status">) => r.status === "done" || r.status === "cancelled";

// The order of the requests of a kind in a store: pending, approved automatically and not checked, approved, rejected,
// finished, withdrawn.
export function statusRank(r: AutoState) {
 return r.status === "pending" ? 0 : r.status === "approved" ? isUnchecked(r) ? 1 : 2 : r.status === "rejected" ? 3 : r.status === "done" ? 4 : 5;
}

// The finished requests are shown for the last days chosen (from their finishing); the others always.
export const depths = [1, 3, 7, 14, 30, 90];
export const defaultDepth = 3;
export function withinDepth(r: Pick<GoodsRequest, "status" | "status_at">, days: number, now: Date) {
 return !isFinished(r) || minutesSince(r.status_at, now) <= days * 1440;
}

// The document of 1C a return or a write-off went to: a return — the return request sent to 1C (its number comes
// from 1C later), a write-off — the document entered by the store. key groups the requests of one document.
export type RequestDocument = { key: string; kind: "return" | "writeoff"; number: string; returnID: string };
export function requestDocument(r: Pick<GoodsRequest, "kind" | "status" | "store_id" | "return_request_id" | "document">): RequestDocument | null {
 if (r.status !== "done" || r.kind === "markdown") return null;
 if (r.kind === "return" && r.return_request_id) return { key: `rr:${r.return_request_id}`, kind: "return", number: r.document ?? "", returnID: r.return_request_id };
 if (r.kind === "writeoff" && r.document) return { key: `wo:${r.store_id}:${r.document}`, kind: "writeoff", number: r.document, returnID: "" };
 return null;
}
export const documentKinds: Record<RequestDocument["kind"], string> = { return: "Возврат товаров поставщику", writeoff: "Акт списания товаров" };

// The filter «Магазины»: the stores of the user (assigned to them and the favourite ones), the favourite ones, the stores
// of a manager, those not assigned, all.
export type StoreScope = "my" | "fav" | "none" | "all" | `m${number}`;
export type ScopeContext = { assigned: ReadonlyMap<string, number | null>; me: number; favorites: ReadonlySet<string> };
export function inScope(store: string, scope: StoreScope, c: ScopeContext) {
 const manager = c.assigned.get(store) ?? null;
 if (scope === "all") return true;
 if (scope === "fav") return c.favorites.has(store);
 if (scope === "my") return c.favorites.has(store) || (manager !== null && manager === c.me);
 if (scope === "none") return manager === null;
 return manager !== null && scope === `m${manager}`;
}

// A moment of RMS as a time of the browser.
export function parseMoment(value: string): Date | null {
 const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/.exec(value);
 return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] ?? 0)) : null;
}
export function minutesSince(value: string, now: Date) {
 const d = parseMoment(value);
 return d ? Math.max(0, Math.floor((now.getTime() - d.getTime()) / 60000)) : 0;
}
export const isLate = (r: Pick<GoodsRequest, "status" | "created_at">, now: Date) => r.status === "pending" && minutesSince(r.created_at, now) > SLA_MINUTES;

// How long a request waits: «25 мин», «3 ч 10 мин», «2 дня».
export function ageLabel(minutes: number) {
 const m = Math.max(1, minutes);
 if (m < 60) return `${m} мин`;
 if (m < 1440) { const h = Math.floor(m / 60), r = m % 60; return `${h} ч${r ? ` ${r} мин` : ""}`; }
 const d = Math.floor(m / 1440);
 return `${d} ${plural(d, "день", "дня", "дней")}`;
}
const p2 = (n: number) => String(n).padStart(2, "0");
const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
// «сегодня, 14:05», «вчера, 09:30», «05.12, 18:00».
export function whenLabel(value: string, now: Date) {
 const d = parseMoment(value);
 if (!d) return "";
 const time = `${p2(d.getHours())}:${p2(d.getMinutes())}`;
 const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
 return sameDay(d, now) ? `сегодня, ${time}` : sameDay(d, yesterday) ? `вчера, ${time}` : `${p2(d.getDate())}.${p2(d.getMonth() + 1)}, ${time}`;
}
// In a table: today the time only, «вчера 15:09», earlier «16.12 15:49».
export function shortWhen(value: string, now: Date) {
 return whenLabel(value, now).replace(/^сегодня, /, "").replace(",", "");
}
export const timeLabel = (value: string) => value.slice(11, 16);
// The sum of a request at the regular price (null: no price).
export function requestSum(r: Pick<GoodsRequest, "price" | "quantity">) {
 const p = Number(r.price ?? "");
 return r.price !== null && Number.isFinite(p) && p > 0 ? Math.round(p * r.quantity * 100) / 100 : null;
}

// The number of a document is found with its hyphens and without them.
const plain = (v: string) => v.toLowerCase().replaceAll("-", "");
const hasNumber = (number: string, query: string) => plain(query) !== "" && plain(number).includes(plain(query));
// The search: the product, its code, the number of the request, the store, the reason, the number of the document.
export function matchesSearch(r: GoodsRequest, query: string) {
 const q = query.trim().toLowerCase();
 return !q || [r.name, r.code, r.barcode, String(r.id), r.store_code, r.store_name, r.reason, r.comment].some(v => v.toLowerCase().includes(q)) || hasNumber(r.document ?? "", q);
}
// RMS is asked for the finished requests of any age only by what may be a number of a request or of a document.
export const isNumberQuery = (query: string) => /\d/.test(query);
// The requests (returns) of the lists with those found by a number; the lists are fresher.
export function withFound<T extends { id: number | string }>(list: T[], found: T[]) {
 const known = new Set(list.map(v => v.id));
 const extra = found.filter(v => !known.has(v.id));
 return extra.length ? [...list, ...extra] : list;
}
// The order of a list: the pending ones oldest first (the most overdue on top), the others newest decision first.
export function sortRequests(rows: GoodsRequest[], filter: RequestFilter) {
 return rows.slice().sort(filter === "pending" ? (a, b) => a.created_at.localeCompare(b.created_at) || a.id - b.id
  : (a, b) => b.status_at.localeCompare(a.status_at) || b.id - a.id);
}

// What blocks a decision (empty: it may be sent); RMS checks the same.
export function decisionError(kind: RequestKind, approve: boolean, discount: number | null, message: string) {
 if (message.trim().length > maxMessage) return `Сообщение — не длиннее ${maxMessage} символов`;
 if (!approve) return message.trim() ? "" : "Напишите причину отказа — её увидит магазин";
 if (kind === "markdown") return discount !== null && discount >= 1 && discount <= 99 ? "" : "Выберите скидку";
 return "";
}
// The message sent with an approval: the one typed or the template of the kind.
export const approvalMessage = (kind: RequestKind, message: string) => message.trim() || approvalTemplates[kind];

// The return requests of the stores: a flow of its own — the store sends a return to RMS, RMS keeps it and sends it to
// 1C through its queue (with the marking codes of marked goods). The office only watches it here. date and queued_at
// are moments of RMS; number — the number 1C gave ("" — none yet); queue — the last sending to 1C ("" — none).
export type ReturnQueue = "" | "pending" | "processing" | "done" | "failed";
export type StoreReturnLine = { line: number; product_id: string; code: string; name: string; amount: number; marks: string[] };
export type StoreReturn = {
 id: string; date: string; number: string; status: string; store_id: string; store_code: string; store_name: string; manager: string; seller: string;
 lines: number; units: number; marks: number; product: string; queue: ReturnQueue; attempts: number; max_attempts: number; error: string; queued_at: string; items?: StoreReturnLine[];
};
export const returnStatusNames: Record<string, string> = { NEW: "Создана", SENT: "Отправлена в 1С", PROCESSED: "Обработана в 1С", CANCELLED: "Отменена", COMPLETED: "Завершена" };
export const queueNames: Record<ReturnQueue, string> = { "": "не отправлялась", pending: "ждёт отправки", processing: "отправляется", done: "отправлена", failed: "ошибка отправки" };
// The tone of the sending: failed — red, waiting with errors — amber, sent — green.
export function queueTone(r: Pick<StoreReturn, "queue" | "error">) {
 return r.queue === "failed" ? "c" : r.queue === "done" ? "g" : r.error ? "w" : "";
}
// A return in the lists of the requests (the office decides nothing on it): an active one is with those «На
// согласовании», a finished one (1C processed or completed it) with «Завершены», one the store cancelled only in «Все».
export const isDoneReturn = (r: Pick<StoreReturn, "status">) => r.status === "PROCESSED" || r.status === "COMPLETED";
export const isActiveReturn = (r: Pick<StoreReturn, "status">) => r.status !== "CANCELLED" && !isDoneReturn(r);
export function returnMatchesFilter(r: Pick<StoreReturn, "status">, filter: RequestFilter) {
 return filter === "all" || (filter === "pending" ? isActiveReturn(r) : filter === "done" && isDoneReturn(r));
}
// A return finished or cancelled is shown for the last days chosen, from its date.
export function returnWithinDepth(r: Pick<StoreReturn, "status" | "date">, days: number, now: Date) {
 return isActiveReturn(r) || minutesSince(r.date, now) <= days * 1440;
}
// A sending to 1C to look at: failed, or with an error and not sent yet.
export const returnFailed = (r: Pick<StoreReturn, "queue" | "error">) => r.queue === "failed" || (r.queue !== "done" && Boolean(r.error));
export function matchesReturnSearch(r: StoreReturn, query: string) {
 const q = query.trim().toLowerCase();
 return !q || [r.product, r.store_code, r.store_name, r.manager, r.seller, r.id].some(v => v.toLowerCase().includes(q)) || hasNumber(r.number, q);
}

// The stores of the application with their managers (merchandiser_id null — not assigned), the managers of the
// department and the user.
export type RequestStore = { id: string; code: string; name: string; merchandiser_id: number | null };
// settings — the personal ones of the user (null — not changed yet).
export type RequestStores = { stores: RequestStore[]; managers: { id: number; name: string }[]; me: number; settings?: RequestSettings | null };
// The personal settings, kept by RMS: whose stores are shown (empty — not chosen), the favourite stores, the finished
// requests shown among all the statuses and for how many days.
export type RequestSettings = { scope: StoreScope | ""; favorites: string[]; show_done: boolean; depth: number };
export const defaultSettings: RequestSettings = { scope: "", favorites: [], show_done: false, depth: defaultDepth };
// A change of a request: the status it got (held — the automatic approval was stopped), who (empty — RMS), when (a moment of RMS).
export type RequestEvent = { status: string; by: string; at: string };
