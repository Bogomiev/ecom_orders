// «Хозснабжение»: the requests of the stores for stationery and household goods (RMS /supplies). The dates are YYYY-MM-DD
// of the network, "" — not known.

export type SupplyIcon = "pen" | "paper" | "spray" | "broom" | "roll" | "wear" | "box";
export type SupplyCategory = { id: number; name: string; icon: SupplyIcon };
// pack — the quantities are multiples of it; max — the limit of a request, 0 — none; kit — how many in the typical set of a
// new store; photo — the stamp of the photo, "" — none; used — some request has the position.
export type SupplyItem = {
 id: number; category_id: number; name: string; unit: string; pack: number; max: number; note: string;
 rest_required: boolean; active: boolean; kit: number; photo: string; used: boolean;
};
export type SupplyCatalog = { categories: SupplyCategory[]; items: SupplyItem[] };
// weekly — the requests are taken every week on order_day (1 Monday … 7 Sunday); delivery_day 0 — with the nearest delivery.
export type SupplyGroup = { id: number; name: string; weekly: boolean; order_day: number; delivery_day: number; stores: string[]; skipped: string[]; windows: boolean; requests: boolean };
export type SupplyStore = { id: string; name: string; group_id: number; requests: boolean };
export type SupplyWindow = { id: number; group_id: number; from: string; to: string; deliver: string; nominal: string; requests: number; submitted: number };
export type SupplySetup = SupplyCatalog & { today: string; groups: SupplyGroup[]; stores: SupplyStore[] };

// ordered by the store, to_ship after the corrections of the office, shipped — gathered, received by the store; picked —
// marked by the picker, needed — how many had to be gathered; rest — the rest in the store.
export type SupplyLine = { item_id: number; ordered: number; to_ship: number; shipped: number | null; received: number | null; picked: boolean; needed: number | null; rest: number | null };
export type SupplyKind = "" | "add" | "new";
export type SupplyHistory = { at: string; text: string; author: string };
export type SupplyPrevious = { id: number; items: Record<string, number> };
// status — by the order of supplyStatuses; dates — the days of the statuses; gone — a weekly request the store did not fill
// before the next one opened.
export type SupplyRequest = {
 id: number; store_id: string; store: string; group_id: number; group: string; kind: SupplyKind; status: number;
 from: string; to: string; deliver: string; extended: string; reason: string; comment: string; dates: string[];
 picked_by: string; picked_at: string; gone: boolean;
 positions: number; fixed: number; short: number; pick_total: number; pick_done: number;
 lines?: SupplyLine[]; history?: SupplyHistory[]; previous?: SupplyPrevious;
};
export type SupplyView = SupplyCatalog & { today: string; requests: SupplyRequest[] };

export const supplyStatuses = ["Новая", "Оформлена магазином", "На комплектации", "Отгружена", "Получена"];
export const S = { new: 0, submitted: 1, picking: 2, shipped: 3, received: 4 } as const;
export const kindNames: Record<SupplyKind, string> = { "": "", add: "дозаявка", new: "новый магазин" };
export const numberOf = (r: Pick<SupplyRequest, "id">) => `К-${r.id}`;
// The code of the QR of an invoice and of a marker: only digits, so the layout of the keyboard does not spoil the scan.
export const codeOf = (r: Pick<SupplyRequest, "id">) => String(r.id).padStart(8, "0");

/* ---------- the dates ---------- */
const at = (d: string) => new Date(`${d}T12:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);
export function addDays(d: string, n: number) { const x = at(d); x.setUTCDate(x.getUTCDate() + n); return iso(x); }
// The same day of a month n months away, the last one of a shorter month.
export function addMonths(d: string, n: number) {
 const x = at(d), day = x.getUTCDate();
 x.setUTCDate(1); x.setUTCMonth(x.getUTCMonth() + n);
 x.setUTCDate(Math.min(day, new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate()));
 return iso(x);
}
export const daysBetween = (from: string, to: string) => Math.round((at(to).getTime() - at(from).getTime()) / 864e5);
export const shortDay = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}`;
const monthsOf = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
export const monthNames = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
const weekdays = ["вс", "пн", "вт", "ср", "чт", "пт", "сб"];
export const longDay = (d: string) => `${weekdays[at(d).getUTCDay()]}, ${Number(d.slice(8, 10))} ${monthsOf[Number(d.slice(5, 7)) - 1]}`;
export const dayRange = (a: string, b: string) => a === b ? shortDay(a) : a.slice(0, 7) === b.slice(0, 7) ? `${a.slice(8, 10)}–${shortDay(b)}` : `${shortDay(a)}–${shortDay(b)}`;
export const monthName = (m: string) => monthNames[Number(m.slice(5, 7)) - 1] ?? "";
export const monthTitle = (m: string) => `${monthName(m)} ${m.slice(0, 4)}`;
export const weekdayOf = (d: string) => at(d).getUTCDay() || 7;
export const dayNames = ["", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота", "воскресенье"];
export const dayNamesBy = ["", "понедельникам", "вторникам", "средам", "четвергам", "пятницам", "субботам", "воскресеньям"];
// The months one after another from the first one with requests to the current one.
export function monthList(first: string, today: string) {
 const out: string[] = [], last = today.slice(0, 7);
 for (let m = first && first < last ? first : last; m <= last && out.length < 240; m = addMonths(`${m}-01`, 1).slice(0, 7)) out.push(m);
 return out;
}

export function plural(n: number, one: string, few: string, many: string) {
 const v = Math.abs(n) % 100, k = v % 10;
 return v > 10 && v < 20 ? many : k > 1 && k < 5 ? few : k === 1 ? one : many;
}
export const positions = (n: number) => `${n} ${plural(n, "позиция", "позиции", "позиций")}`;
export const daysText = (n: number) => `${n} ${plural(n, "день", "дня", "дней")}`;

/* ---------- a request ---------- */
// The date of the delivery may be not known: the request goes with the nearest delivery, it has no term and is never late.
export const nearest = "с ближайшей поставкой";
export const deliverText = (r: { deliver: string }, lead = "доставить до", format = shortDay) => r.deliver ? `${lead} ${format(r.deliver)}` : nearest;
// The last day the store may fill the request.
export const deadlineOf = (r: SupplyRequest) => r.extended || r.to;
export const canFill = (r: SupplyRequest, today: string) => r.status === S.new && today <= deadlineOf(r);
export const canEdit = (r: SupplyRequest, today: string) => r.status === S.submitted && today <= deadlineOf(r);
export const pastDue = (r: SupplyRequest, today: string) => r.deliver !== "" && today > r.deliver;
export function isLate(r: SupplyRequest, today: string) {
 return r.status === S.new ? today > deadlineOf(r) && !r.gone : r.status < S.received && pastDue(r, today);
}
export const monthOf = (r: SupplyRequest) => r.from.slice(0, 7);
// How many go to the store: shipped once it is known, before it — to ship.
export const leaving = (l: SupplyLine) => l.shipped ?? l.to_ship;
// How many the picker has to gather.
export const needOf = (l: SupplyLine) => l.picked && l.needed !== null ? l.needed : leaving(l);
const dueKey = (r: SupplyRequest) => r.deliver || r.to;
export const byDue = (a: SupplyRequest, b: SupplyRequest) => dueKey(a).localeCompare(dueKey(b)) || a.store.localeCompare(b.store, "ru") || a.id - b.id;

// The quantity of a position: whole packs, not over the limit (free — without it: the first request of a new store).
export function quantity(i: Pick<SupplyItem, "pack" | "max">, v: number, free = false) {
 const n = Math.max(0, Math.floor(Number.isFinite(v) ? v : 0));
 return Math.min(topOf(i, free), Math.ceil(n / i.pack) * i.pack);
}
export const topOf = (i: Pick<SupplyItem, "pack" | "max">, free = false) => Math.floor((i.max && !free ? i.max : 1_000_000) / i.pack) * i.pack;

export type SupplyRow = { line: SupplyLine; item: SupplyItem };
// The lines with their positions; a position deleted meanwhile is left out.
export function rowsOf(lines: readonly SupplyLine[] | undefined, catalog: SupplyCatalog): SupplyRow[] {
 const byID = new Map((lines ?? []).map(l => [l.item_id, l]));
 return catalog.items.flatMap(item => { const line = byID.get(item.id); return line ? [{ line, item }] : []; });
}
// The rows or the positions by the categories in their order, the empty ones left out.
export function byCategory<T>(list: readonly T[], catalog: SupplyCatalog, item: (v: T) => SupplyItem): { category: SupplyCategory; list: T[] }[] {
 return catalog.categories.map(category => ({ category, list: list.filter(v => item(v).category_id === category.id) })).filter(g => g.list.length);
}
// The words of a search by a store or by a number, with or without «К-».
export function matches(r: SupplyRequest, query: string) {
 // «k-1001» typed in the Latin layout is the same number.
 const q = query.trim().toLowerCase().replace(/^k(?=-?\d)/, "к");
 return !q || `${numberOf(r)} ${r.store}`.toLowerCase().includes(q);
}

/* ---------- the store ---------- */
export type SupplyDraft = Record<number, { ordered: number; rest: number | null }>;
export const draftOf = (r: SupplyRequest): SupplyDraft => Object.fromEntries((r.lines ?? []).map(l => [l.item_id, { ordered: l.ordered, rest: l.rest }]));
export const draftLines = (d: SupplyDraft) => Object.entries(d).filter(([, v]) => v.ordered > 0 || v.rest !== null).map(([id, v]) => ({ item_id: Number(id), ordered: v.ordered, rest: v.rest }));
// The ordered positions whose rest is required but not told; a new store has no rests.
export function needRest(d: SupplyDraft, catalog: SupplyCatalog, kind: SupplyKind) {
 return kind === "new" ? [] : catalog.items.filter(i => i.rest_required && (d[i.id]?.ordered ?? 0) > 0 && d[i.id].rest === null);
}
export const mustAct = (r: SupplyRequest, today: string) => canFill(r, today) || r.status === S.shipped;
// What is with the request now, for the store.
export function stateText(r: SupplyRequest, today: string) {
 const delivery = r.deliver ? `доставка до ${shortDay(r.deliver)}` : `привезут ${nearest}`;
 if (canFill(r, today)) {
  const what = r.reason ? "Исправьте заявку" : r.kind === "new" ? "Проверьте первую заявку" : (r.lines ?? []).some(l => l.ordered > 0) ? "Закончите заявку" : r.kind === "add" ? "Заполните дозаявку" : "Заполните заявку";
  return `${what} до ${shortDay(deadlineOf(r))}`;
 }
 if (r.status === S.new) return `Не оформлена, приём закрыт ${shortDay(deadlineOf(r))}`;
 if (r.status === S.submitted) return `Оформлена, ${delivery}`;
 if (r.status === S.picking) return `Собирают, ${delivery}`;
 if (r.status === S.shipped) return "Отгружена — примите товар";
 return `Получена ${shortDay(r.dates[S.received])}${r.short ? `, недостача: ${positions(r.short)}` : ""}`;
}

/* ---------- the picking ---------- */
export const pickRows = (r: SupplyRequest, catalog: SupplyCatalog) => rowsOf(r.lines, catalog).filter(({ line }) => line.picked || leaving(line) > 0);
// A mark of the picker as RMS makes it: shown at once, before the answer. The first one takes the request into the picking.
export function withMark(r: SupplyRequest, item: number, picked: boolean, amount: number): SupplyRequest {
 return {
  ...r, status: picked && r.status === S.submitted ? S.picking : r.status,
  lines: r.lines?.map(l => l.item_id !== item ? l : picked ? { ...l, shipped: amount, needed: needOf(l), picked: true } : l.picked ? { ...l, shipped: l.needed, needed: null, picked: false } : l),
 };
}
// The digits of a scan or of a typed number; "" — not a number.
export const numberQuery = (q: string) => /^\D*\d+$/.test(q.trim()) ? q.replace(/\D/g, "").replace(/^0+(?=\d{3})/, "") : "";
export function findRequests(list: readonly SupplyRequest[], query: string) {
 const q = query.trim().toLowerCase(), n = numberQuery(q);
 return list.filter(r => !q || r.store.toLowerCase().includes(q) || (n !== "" && String(r.id).includes(n)));
}
export function refusal(id: number, status: number | null) {
 return status === null ? `Заявка с номером ${id} не найдена`
  : status === S.new ? `К-${id}: магазин ещё не оформил заявку`
  : status === S.shipped ? `К-${id} уже отгружена` : status === S.received ? `К-${id} уже получена магазином` : `К-${id} сейчас не в сборке`;
}
