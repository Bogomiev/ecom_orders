import type { SalesChannel } from "../sales-plan/sales";
import { dateRu, formatName, type DayHours, type SpecialDay } from "../store-directory/model";

// «Мониторинг магазинов» (from the «АРМ территориального управляющего» prototype): every open store today — its sales
// against the plan of the day, the receipts and the tasks of the day. RMS gives what it has: no opening hours, staff,
// incidents or link with the cash desks yet, so those parts of the prototype are not shown.
export type MonitorTask = { name: string; short_name: string; service: string; status: "new" | "in_progress" | "completed"; start: string; pending: number | null; total?: number;
 // later: «Приёмка» of a past day — the receipts accepted after the day (pending — those not accepted by now).
 later?: number };
// A seller of the store on the day: in — the time of the badge scanned in first, out — of «Выйти» after the last scan
// in ("" — still in the store; at 23:30 RMS goes out everyone still in at their last activity), active — of the last
// action on a device of the store with the seller chosen ("" — none; an RMS before the activity sends none).
export type MonitorSeller = { seller_id: string; name: string; in: string; out: string; active?: string };
// pace: the share of a day's retail sales the store usually makes by now (null: too little history). Since the 1st of
// the month: plan — of the days since the 1st with today, pace — the share of it usually done by now, month_plan — the
// plan of the whole month.
export type MonitorStore = {
 store_id: string; code: string; name: string; address: string; plan: number | null; month_plan?: number | null; retail: SalesChannel; ecom: SalesChannel;
 last_receipt: string; pace: number | null; tasks: MonitorTask[]; sellers?: MonitorSeller[];
 // From the stores directory (an RMS before it sends none): status — on or opening, region and tu — the names of the
 // region and the territorial manager, opens/closes — the hours of the day ("" — not set; a special day overrides them),
 // day_off — a day off, special — the reason of a special day; first_receipt — the time of the first receipt of the day.
 status?: "on" | "opening"; region?: string; tu?: string; opens?: string; closes?: string; day_off?: boolean; special?: string; first_receipt?: string;
 // report: the retail sales report (ОРП) of yesterday is in — for a store that sold yesterday, today and yesterday
 // (none: it did not sell, the month, or an RMS before it).
 report?: boolean;
 // The card of the store (the stores directory; an RMS before the card sends none): the date of the status, the format,
 // the owner with its legal entity and whether it is a franchise, the hours of the week (null — not set), the special
 // days from the day shown on.
 status_date?: string; format?: string; owner?: string; legal_entity?: string; franchise?: boolean; hours?: DayHours[] | null; special_days?: SpecialDay[];
};

// The card of a store: its facts ("" — not set in the directory).
export function cardFacts(s: MonitorStore): { label: string; value: string }[] {
 const since = s.status_date ? dateRu(s.status_date) : "";
 const status = !s.status ? "" : s.status === "opening" ? `Открывается${since ? ` ${since}` : ""}` : `Работает${since ? ` с ${since}` : ""}`;
 const owner = s.owner ? [s.owner, s.legal_entity && s.legal_entity !== s.owner ? s.legal_entity : "", s.franchise ? "франшиза" : "собственный"].filter(Boolean).join(" · ") : "";
 return [{ label: "Код", value: s.code }, { label: "Статус", value: status }, { label: "Формат", value: formatName(s.format ?? "") }, { label: "Регион", value: s.region ?? "" },
  { label: "ТУ", value: s.tu ?? "" }, { label: "Владелец", value: owner }, { label: "Адрес", value: s.address }];
}
const shortDays = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
const weekdayOf = (date: string) => /^\d{4}-\d\d-\d\d$/.test(date) ? (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7 : -1;
// The hours of the week from Monday; today — the day of the week of the date shown (YYYY-MM-DD); [] — not set.
export function weekHours(s: Pick<MonitorStore, "hours">, date: string): { day: string; text: string; off: boolean; today: boolean }[] {
 if (!s.hours || !s.hours.some(Boolean)) return [];
 const d = weekdayOf(date);
 return s.hours.map((h, i) => ({ day: shortDays[i], text: h ? `${h[0]}–${h[1]}` : "выходной", off: !h, today: i === d }));
}
// A special day of the card: «12.12.2026, пт — 12:00–18:00 · Инвентаризация», «… — закрыт».
export function specialText(d: SpecialDay) {
 const w = weekdayOf(d.day), day = w < 0 ? "" : `, ${shortDays[w].toLowerCase()}`;
 const hours = d.open ? (d.opens ? `${d.opens}–${d.closes}` : "работает") : "закрыт";
 return `${dateRu(d.day)}${day} — ${hours}${d.reason ? ` · ${d.reason}` : ""}`;
}
// The sales of a store by hour: fact — the receipts of the hour, usual — the share of a day's sales the store usually
// makes in it (the last four weeks).
export type StoreHours = { store_id: string; date: string; hours: { hour: number; fact: number; usual: number }[] };
// The plan and the sales by channel of each day of the current month of a store (day 1 first); plan null — no plan.
export type StoreDays = { store_id: string; year: number; month: number; days: number; current: string; plan: number[] | null; retail: number[]; ecom: number[] };
export type MonitorDay = "today" | "yesterday" | "month";
// day: the day shown (an RMS before the choice of the day sends none: today); the month — from the 1st (from) to today.
// «АРМ УФ»: the monitoring of the stores of the owner (franchise) given to the user (0 — none given).
export type FranchiseMonitor = StoreMonitor & { franchise_owner_id: number; franchise_owner: string };
export type StoreMonitor = { day?: MonitorDay; now: string; date: string; from?: string; stores: MonitorStore[] };
export type MonitorScope = "all" | "mine";

// Yesterday is a whole day: the share of the plan is judged against the whole plan (the pace of a store is 1). The month is
// judged against the plan of the whole month: the share usually done by now is of that plan.
export function forDay(data: StoreMonitor): StoreMonitor {
 if (data.day === "yesterday") return { ...data, stores: data.stores.map(s => ({ ...s, pace: s.plan ? 1 : null })) };
 if (data.day !== "month") return data;
 return { ...data, stores: data.stores.map(s => s.month_plan ? { ...s, plan: s.month_plan, pace: s.pace === null || !s.plan ? null : s.pace * s.plan / s.month_plan } : s) };
}
// The period changes the sales only: the state, the sellers, the tasks, the ОРП and the last receipt are always of now.
export function withSales(today: MonitorStore[], period: MonitorStore[]): MonitorStore[] {
 const sales = new Map(period.map(s => [s.store_id, s]));
 const none: SalesChannel = { sum: 0, count: 0, lines: 0 };
 return today.map(s => { const v = sales.get(s.store_id); return { ...s, plan: v?.plan ?? null, pace: v?.pace ?? null, retail: v?.retail ?? none, ecom: v?.ecom ?? none }; });
}
// «Мои магазины»: the favourite stores of the user only.
export const inScope = (stores: MonitorStore[], scope: MonitorScope, favorites: string[]) =>
 scope === "mine" ? stores.filter(s => favorites.some(id => id.toLowerCase() === s.store_id.toLowerCase())) : stores;
// The territorial managers or the owners of the stores (the stores directory) with the number of their stores, by name;
// the stores without one — UNSET, last.
export const UNSET = "(не указан)";
export type PersonKey = "tu" | "owner";
export function peopleOf(stores: MonitorStore[], key: PersonKey): [string, number][] {
 const counts = stores.reduce((m, s) => m.set(s[key] || UNSET, (m.get(s[key] || UNSET) ?? 0) + 1), new Map<string, number>());
 return [...counts].sort((a, b) => a[0] === UNSET ? 1 : b[0] === UNSET ? -1 : a[0].localeCompare(b[0], "ru"));
}
// The stores of the territorial manager and of the owner chosen ("" — any).
export const byPeople = (stores: MonitorStore[], tu: string, owner: string) =>
 stores.filter(s => (!tu || (s.tu || UNSET) === tu) && (!owner || (s.owner || UNSET) === owner));
// The search of a store: by the name, the code, the owner or the address.
export function searchStores(stores: MonitorStore[], query: string) {
 const q = query.trim().toLocaleLowerCase("ru");
 return q ? stores.filter(s => `${s.name} ${s.code} ${s.owner ?? ""} ${s.address}`.toLocaleLowerCase("ru").includes(q)) : stores;
}
export const isFavorite = (favorites: string[], id: string) => favorites.some(v => v.toLowerCase() === id.toLowerCase());
export const toggleFavorite = (favorites: string[], id: string) => isFavorite(favorites, id) ? favorites.filter(v => v.toLowerCase() !== id.toLowerCase()) : [...favorites, id];

// The sellers of a store: those in the store with the badge scanned first (by the time they came), then those working
// with no badge scanned that day (by their last action), then those gone (by the time they left).
export function sellersOf(s: MonitorStore) {
 const rank = (v: MonitorSeller) => v.out ? 2 : v.in ? 0 : 1;
 const key = (v: MonitorSeller) => v.out || v.in || v.active || "";
 return [...(s.sellers ?? [])].sort((a, b) => rank(a) - rank(b) || key(a).localeCompare(key(b)));
}
// The line under the name of a seller: «вход 09:48 · активен 14:20», «вход 09:48 · вышел 14:10», «вышел 14:10» (no scan
// in that day), «без отметки · активен 10:15» (working with no badge scanned that day).
export const sellerTimes = (v: MonitorSeller) => [
 v.in ? `вход ${v.in}` : !v.out && v.active ? "без отметки" : "",
 v.active && !v.out ? `активен ${v.active}` : "",
 v.out ? `вышел ${v.out}` : "",
].filter(Boolean).join(" · ");
// The state of a seller in the list of the sellers of a store: gone out, in the store with the badge scanned, working
// with no badge scanned that day.
export function sellerState(v: MonitorSeller): { tone: "g" | "w" | ""; text: string } {
 if (v.out) return { tone: "", text: "вышел" };
 return v.in ? { tone: "g", text: "в магазине" } : { tone: "w", text: "без отметки" };
}
export type MonitorFilter = "all" | "problems" | "closed" | "reports" | "low" | "tasks" | "ok";
export type MonitorSort = "pct" | "pctd" | "risk" | "rev" | "ecomd" | "ecom" | "name";
export type MonitorLayout = "cards" | "table";

// The sales of a store today: the receipts and the e-com orders delivered today.
export const fact = (s: MonitorStore) => s.retail.sum + s.ecom.sum;
// The share of the e-com orders in the sales of a store (null: no sales).
export const ecomShare = (s: MonitorStore) => { const f = fact(s); return f > 0 ? s.ecom.sum / f : null; };
// The share of the plan of the day done (null: no plan).
export const done = (s: MonitorStore) => s.plan ? fact(s) / s.plan : null;
// Before the store usually sells anything the pace says nothing.
const usual = (s: MonitorStore) => s.pace !== null && s.pace >= 0.01 ? s.pace : null;
// The pace: the share done against the share usually done by now (1 — as usual).
export function pace(s: MonitorStore) {
 const d = done(s), u = usual(s);
 return d === null || u === null ? null : d / u;
}
// The colour of the pace: as usual or better — good, down to 85% — warning, below — critical.
export const paceTone = (p: number | null) => p === null ? "" : p >= 1 ? "g" : p >= 0.85 ? "w" : "c";
export const belowPlan = (s: MonitorStore) => { const p = pace(s); return p !== null && p < 0.85; };

// «Приёмка» (goods_receipt): the receipts shipped to the store — pending of them not accepted (by now) out of total; of a
// past day also those accepted after it (accepted, but late).
const lateLabel = (t: MonitorTask, pending: boolean) => t.later ? ` · ${t.later} ${pending ? "принято " : ""}позже` : "";
const receiptLeft = (t: MonitorTask) => `не принято ${t.pending} из ${t.total ?? t.pending}${lateLabel(t, true)}`;
// A task is done when completed; «Печать ценников» — when nothing is left to print.
export const taskDone = (t: MonitorTask) => t.status === "completed" || t.service === "price_print" && t.pending === 0;
// «Мониторинг магазинов» does not show the cash collection: it is not a task to watch there («Задания магазинов» lists it).
export const withoutCash = (stores: MonitorStore[]) => stores.map(s => ({ ...s, tasks: s.tasks.filter(t => t.service !== "cash_collection") }));
export const openTasks = (s: MonitorStore) => s.tasks.filter(t => !taskDone(t));
// The tasks to ask a store for now: none before it opens and when it does not work today.
export const tasksLeft = (s: MonitorStore, now: string) => now && notWorking(s, now) ? [] : openTasks(s);
// The line of the tasks of a store: the first one not done (started ones first) and how many more.
export function taskLine(s: MonitorStore, now = ""): { tone: "g" | "w" | ""; text: string; more: number } {
 if (!s.tasks.length) return { tone: "", text: "Заданий на сегодня нет", more: 0 };
 if (now && notWorking(s, now)) return { tone: "", text: storeState(s, now).k === "before" ? `Задания дня — после открытия в ${s.opens}` : "Сегодня магазин не работает", more: 0 };
 const left = openTasks(s).sort((a, b) => Number(b.status === "in_progress") - Number(a.status === "in_progress") || a.start.localeCompare(b.start));
 if (!left.length) return { tone: "g", text: `Задания дня выполнены ${s.tasks.length}/${s.tasks.length}`, more: 0 };
 const t = left[0];
 const state = t.service === "price_print" && t.pending ? `к печати ${t.pending}` : t.service === "goods_receipt" && t.pending ? receiptLeft(t) : t.status === "in_progress" ? "выполняется" : "не начато";
 return { tone: "w", text: `${t.short_name || t.name} · ${state}`, more: left.length - 1 };
}

// All the tasks of a store for the list: those not done first (started ones first), then the done ones, by the start.
export function taskList(s: MonitorStore) {
 const rank = (t: MonitorTask) => taskDone(t) ? 2 : t.status === "in_progress" ? 0 : 1;
 return [...s.tasks].sort((a, b) => rank(a) - rank(b) || a.start.localeCompare(b.start));
}
// The state of a task in the list: «Печать ценников» tells the tags left to print, «Приёмка» — the receipts not accepted.
export function taskState(t: MonitorTask): { tone: "g" | "w" | ""; text: string } {
 if (t.service === "price_print" && t.pending !== null) return t.pending ? { tone: "w", text: `к печати ${t.pending}` } : { tone: "g", text: "всё напечатано" };
 if (t.service === "goods_receipt" && t.pending !== null) return t.pending ? { tone: "w", text: receiptLeft(t) } : { tone: "g", text: `принято ${t.total ?? ""}`.trim() + lateLabel(t, false) };
 if (t.status === "completed") return { tone: "g", text: "выполнено" };
 return t.status === "in_progress" ? { tone: "w", text: "выполняется" } : { tone: "", text: "не начато" };
}

// now: the time of the data («HH:MM») for the problems of the stores (today only).
export function filterStores(stores: MonitorStore[], filter: MonitorFilter, now = "") {
 if (filter === "problems") return stores.filter(s => storeIssues(s, now).length > 0);
 if (filter === "closed") return stores.filter(s => closedWhy(s, now) !== "");
 if (filter === "reports") return stores.filter(s => noReport(s) || noReceipts(s, now));
 if (filter === "low") return stores.filter(belowPlan);
 if (filter === "tasks") return stores.filter(s => tasksLeft(s, now).length > 0);
 if (filter === "ok") return stores.filter(s => isOk(s, now));
 return stores;
}
// % плана ↑ by default (the stores not working yet and without a plan last), % плана ↓, by the sales, by the share of e-com ↓ and ↑ (the stores without sales last), by the name.
export function sortStores(stores: MonitorStore[], sort: MonitorSort, now = "") {
 const list = [...stores];
 // The problems first: the critical ones weigh more; then the lower pace.
 const risk = (s: MonitorStore) => storeIssues(s, now).reduce((n, i) => n + (i.tone === "c" ? 110 : 10), 0) + tasksLeft(s, now).length;
 const share = (s: MonitorStore) => now && fact(s) === 0 && notWorking(s, now) ? null : done(s);
 if (sort === "risk") list.sort((a, b) => risk(b) - risk(a) || (pace(a) ?? 9) - (pace(b) ?? 9));
 if (sort === "pct") list.sort((a, b) => (share(a) ?? 9) - (share(b) ?? 9));
 if (sort === "pctd") list.sort((a, b) => (share(b) ?? -1) - (share(a) ?? -1));
 if (sort === "rev") list.sort((a, b) => fact(b) - fact(a));
 if (sort === "ecomd") list.sort((a, b) => (ecomShare(b) ?? -1) - (ecomShare(a) ?? -1));
 if (sort === "ecom") list.sort((a, b) => (ecomShare(a) ?? 9) - (ecomShare(b) ?? 9));
 if (sort === "name") list.sort((a, b) => a.name.localeCompare(b.name, "ru"));
 return list;
}

// The network for the period: the sales against the plan (of the stores with a plan), the share usually done by now
// (weighted by the plans); the cash desks — the sum, the receipts and the average one; e-com — the sum, the orders, the
// average one and the share in the sales.
export function networkSummary(stores: MonitorStore[]) {
 const planned = stores.filter(s => s.plan);
 const plan = planned.reduce((n, s) => n + (s.plan ?? 0), 0);
 const factPlanned = planned.reduce((n, s) => n + fact(s), 0);
 const paced = planned.filter(s => usual(s) !== null);
 const pacedPlan = paced.reduce((n, s) => n + (s.plan ?? 0), 0);
 const expected = pacedPlan ? paced.reduce((n, s) => n + (s.plan ?? 0) * (usual(s) ?? 0), 0) / pacedPlan : null;
 const checks = stores.reduce((n, s) => n + s.retail.count, 0), retail = stores.reduce((n, s) => n + s.retail.sum, 0);
 const total = stores.reduce((n, s) => n + fact(s), 0), ecom = stores.reduce((n, s) => n + s.ecom.sum, 0), orders = stores.reduce((n, s) => n + s.ecom.count, 0);
 return {
  fact: total, plan, done: plan ? factPlanned / plan : null, expected,
  retail, checks, average: checks ? retail / checks : null,
  ecom, orders, averageOrder: orders ? ecom / orders : null, ecomShare: total > 0 ? ecom / total : null,
 };
}

// The time «HH:MM» in minutes (null — none).
export const minutesOf = (v: string | undefined) => { const m = /^(\d{1,2}):(\d{2})/.exec(v ?? ""); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
export const span = (min: number) => min >= 60 ? `${Math.floor(min / 60)} ч${min % 60 ? ` ${min % 60} мин` : ""}` : `${min} мин`;
// The store opened today at: the first receipt or the first badge scanned, whichever is earlier ("" — no sign of work).
export function openedAt(s: MonitorStore) {
 return [s.first_receipt ?? "", ...(s.sellers ?? []).map(v => v.in)].filter(Boolean).sort()[0] ?? "";
}
export type StoreState = { k: "open" | "before" | "late" | "closed" | "off" | "opening" | "unknown"; label: string; sub: string; tone: "g" | "w" | "c" | "" };
// The state of a store today by its hours (the stores directory) and the signs of work: open, closed before the opening,
// not open after the time of opening, closed after the hours, a day off, opening (not working yet), the hours not set.
export function storeState(s: MonitorStore, now: string): StoreState {
 const opened = openedAt(s), n = minutesOf(now) ?? 0, o = minutesOf(s.opens), c = minutesOf(s.closes);
 if (s.status === "opening") return { k: "opening", label: "Открывается", sub: "ещё не работает", tone: "" };
 if (s.day_off) return opened ? { k: "open", label: "Открыт", sub: `в выходной · с ${opened}`, tone: "w" } : { k: "off", label: "Выходной", sub: s.special || "по режиму работы", tone: "" };
 if (o === null) return opened ? { k: "open", label: "Открыт", sub: `с ${opened}`, tone: "g" } : { k: "unknown", label: "Нет отметок", sub: "режим не задан", tone: "" };
 if (!opened) {
  if (n < o) return { k: "before", label: "Закрыт", sub: `открытие в ${s.opens}`, tone: "" };
  if (c !== null && n >= c) return { k: "late", label: "Не работал", sub: `режим ${s.opens}–${s.closes}`, tone: "c" };
  return { k: "late", label: "Закрыт", sub: `открытие в ${s.opens}`, tone: "c" };
 }
 if (c !== null && n >= c) return { k: "closed", label: "Закрыт", sub: `работал до ${s.closes}`, tone: "" };
 return { k: "open", label: "Открыт", sub: c !== null ? `до ${s.closes}` : `с ${opened}`, tone: "g" };
}
// Nothing is asked of a store before it opens, on a day off and before its first day.
const notWorking = (s: MonitorStore, now: string) => ["before", "off", "opening"].includes(storeState(s, now).k);
// Nobody in the store by the badge.
const nobodyIn = (s: MonitorStore) => !(s.sellers ?? []).some(v => v.in && !v.out);
// Why a store does not sell: not open after the time of opening, open with nobody in by the badge ("" — it works).
export function closedWhy(s: MonitorStore, now: string): "late" | "seller" | "" {
 const k = now ? storeState(s, now).k : "";
 return k === "late" ? "late" : k === "open" && nobodyIn(s) ? "seller" : "";
}
export const noReport = (s: MonitorStore) => s.report === false;
// The minutes of an open store without a receipt: since the last one, before the first one — since the opening (null — it is
// not open). E-com orders do not count.
export function receiptGap(s: MonitorStore, now: string) {
 const n = minutesOf(now);
 if (n === null || storeState(s, now).k !== "open") return null;
 const from = minutesOf(s.last_receipt) ?? Math.max(minutesOf(openedAt(s)) ?? n, minutesOf(s.opens) ?? 0);
 return Math.max(0, n - from);
}
export const RECEIPT_GAP = 120;
export const noReceipts = (s: MonitorStore, now: string) => (receiptGap(s, now) ?? 0) > RECEIPT_GAP;
// A store in none of the lists of the filter.
export const isOk = (s: MonitorStore, now: string) =>
 !storeIssues(s, now).length && !belowPlan(s) && !tasksLeft(s, now).length && !closedWhy(s, now) && !noReport(s) && !noReceipts(s, now);
// The stripe of a store: below the plan or a critical problem — critical, anything else — warning.
export const storeLevel = (s: MonitorStore, now: string): "c" | "w" | "" =>
 belowPlan(s) || storeIssues(s, now).some(i => i.tone === "c") ? "c" : isOk(s, now) ? "" : "w";

// The problems of a store now: not open after the time of opening, opened late (more than 5 minutes), open with nobody in
// by the badge. The tasks not done, the ОРП and the receipts are apart.
export type StoreIssue = { kind: "late" | "late_open" | "seller"; tone: "c" | "w"; text: string };
export function storeIssues(s: MonitorStore, now: string): StoreIssue[] {
 if (!now) return [];
 const st = storeState(s, now), out: StoreIssue[] = [];
 const o = minutesOf(s.opens), op = minutesOf(openedAt(s));
 if (st.k === "late") out.push({ kind: "late", tone: "c", text: st.label === "Не работал" ? "Магазин не работал" : `Магазин не открыт · опоздание ${span((minutesOf(now) ?? 0) - (o ?? 0))}` });
 else if (!s.day_off && o !== null && op !== null && op - o > 5) out.push({ kind: "late_open", tone: "w", text: `Позднее открытие на ${span(op - o)}` });
 if (st.k === "open" && nobodyIn(s)) out.push({ kind: "seller", tone: "w", text: "Продавец не отметился" });
 return out;
}
// The hours of the store on the day for the chart: the plan of the hour (the plan of the day by the usual share), the
// fact; from the opening (or the first sales) to the closing (or the last ones).
export function hourBars(h: StoreHours | null, s: MonitorStore) {
 if (!h) return [];
 const busy = h.hours.filter(x => x.fact > 0 || x.usual >= 0.005).map(x => x.hour);
 const o = minutesOf(s.opens), c = minutesOf(s.closes);
 const from = Math.min(o !== null ? Math.floor(o / 60) : 24, ...busy), to = Math.max(c !== null ? Math.ceil(c / 60) - 1 : -1, ...busy);
 if (from > to) return [];
 return h.hours.filter(x => x.hour >= from && x.hour <= to).map(x => ({ hour: x.hour, fact: x.fact, plan: s.plan ? s.plan * x.usual : null }));
}
// The days of the month of the store card: the sales of each day (receipts and e-com, apart and together) against the
// plan of the day; the days after today — the plan only.
export function dayBars(d: StoreDays | null) {
 if (!d) return [];
 const today = Number(d.current.slice(8, 10)), sameMonth = d.current.slice(0, 7) === `${d.year}-${String(d.month).padStart(2, "0")}`;
 return Array.from({ length: d.days }, (_, i) => ({ day: i + 1, retail: d.retail[i] ?? 0, ecom: d.ecom[i] ?? 0, fact: (d.retail[i] ?? 0) + (d.ecom[i] ?? 0), plan: d.plan ? d.plan[i] ?? null : null, today: sameMonth && i + 1 === today, future: sameMonth && i + 1 > today }));
}
// The tasks of the day across the stores: by name — in how many stores, done in how many, the stores not done.
export function taskBoard(stores: MonitorStore[]) {
 const byName = new Map<string, { name: string; short: string; service: string; start: string; stores: { store: MonitorStore; task: MonitorTask }[] }>();
 for (const s of stores) for (const t of s.tasks) {
  const key = t.name || t.short_name;
  const v = byName.get(key) ?? { name: t.name || t.short_name, short: t.short_name || t.name, service: t.service, start: t.start, stores: [] };
  v.stores.push({ store: s, task: t });
  // start — the earliest start of the task in the stores.
  if (t.start && (!v.start || t.start < v.start)) v.start = t.start;
  byName.set(key, v);
 }
 return [...byName.values()].map(v => {
  const left = v.stores.filter(x => !taskDone(x.task)).sort((a, b) => Number(b.task.status === "in_progress") - Number(a.task.status === "in_progress") || a.store.name.localeCompare(b.store.name, "ru", { numeric: true }));
  return { ...v, total: v.stores.length, done: v.stores.length - left.length, left };
 }).sort((a, b) => (b.total - b.done) - (a.total - a.done) || a.name.localeCompare(b.name, "ru"));
}
