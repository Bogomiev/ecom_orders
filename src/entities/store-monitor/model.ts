import type { SalesChannel } from "../sales-plan/sales";

// «Мониторинг магазинов» (from the «АРМ территориального управляющего» prototype): every open store today — its sales
// against the plan of the day, the receipts and the tasks of the day. RMS gives what it has: no opening hours, staff,
// incidents or link with the cash desks yet, so those parts of the prototype are not shown.
export type MonitorTask = { name: string; short_name: string; service: string; status: "new" | "in_progress" | "completed"; start: string; pending: number | null };
// A seller of the store on the day: in — the time of the badge scanned in first, out — of «Выйти» after the last scan
// in ("" — still in the store).
export type MonitorSeller = { seller_id: string; name: string; in: string; out: string };
// pace: the share of a day's retail sales the store usually makes by now (null: too little history). Since the 1st of
// the month: plan — of the days since the 1st with today, pace — the share of it usually done by now, month_plan — the
// plan of the whole month.
export type MonitorStore = {
 store_id: string; code: string; name: string; address: string; plan: number | null; month_plan?: number | null; retail: SalesChannel; ecom: SalesChannel;
 last_receipt: string; pace: number | null; tasks: MonitorTask[]; sellers?: MonitorSeller[];
};
export type MonitorDay = "today" | "yesterday" | "month";
// day: the day shown (an RMS before the choice of the day sends none: today); the month — from the 1st (from) to today.
export type StoreMonitor = { day?: MonitorDay; now: string; date: string; from?: string; stores: MonitorStore[] };
export type MonitorScope = "all" | "mine";

// Yesterday is a whole day: the share of the plan is judged against the whole plan (the pace of a store is 1).
export function forDay(data: StoreMonitor): StoreMonitor {
 return data.day === "yesterday" ? { ...data, stores: data.stores.map(s => ({ ...s, pace: s.plan ? 1 : null })) } : data;
}
// «Мои магазины»: the favourite stores of the user only.
export const inScope = (stores: MonitorStore[], scope: MonitorScope, favorites: string[]) =>
 scope === "mine" ? stores.filter(s => favorites.some(id => id.toLowerCase() === s.store_id.toLowerCase())) : stores;
// The search of a store: by the name, the code or the address.
export function searchStores(stores: MonitorStore[], query: string) {
 const q = query.trim().toLocaleLowerCase("ru");
 return q ? stores.filter(s => `${s.name} ${s.code} ${s.address}`.toLocaleLowerCase("ru").includes(q)) : stores;
}
export const isFavorite = (favorites: string[], id: string) => favorites.some(v => v.toLowerCase() === id.toLowerCase());
export const toggleFavorite = (favorites: string[], id: string) => isFavorite(favorites, id) ? favorites.filter(v => v.toLowerCase() !== id.toLowerCase()) : [...favorites, id];

// The sellers of a store: those in the store first (by the time they came), then those gone (by the time they left).
export function sellersOf(s: MonitorStore) {
 const list = [...(s.sellers ?? [])];
 return list.sort((a, b) => Number(Boolean(a.out)) - Number(Boolean(b.out)) || (a.out ? a.out.localeCompare(b.out) : a.in.localeCompare(b.in)));
}
// The line under the name of a seller: «вход 09:48», «вход 09:48 · вышел 14:10», «вышел 14:10» (no scan in that day).
export const sellerTimes = (v: MonitorSeller) => [v.in ? `вход ${v.in}` : "", v.out ? `вышел ${v.out}` : ""].filter(Boolean).join(" · ");
export type MonitorFilter = "all" | "low" | "tasks" | "ok";
export type MonitorSort = "pct" | "pctd" | "rev" | "name";
export type MonitorLayout = "cards" | "table";

// The sales of a store today: the receipts and the e-com orders delivered today.
export const fact = (s: MonitorStore) => s.retail.sum + s.ecom.sum;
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

// A task is done when completed; «Печать ценников» — when nothing is left to print.
export const taskDone = (t: MonitorTask) => t.status === "completed" || t.service === "price_print" && t.pending === 0;
export const openTasks = (s: MonitorStore) => s.tasks.filter(t => !taskDone(t));
// The line of the tasks of a store: the first one not done (started ones first) and how many more.
export function taskLine(s: MonitorStore, yesterday = false): { tone: "g" | "w" | ""; text: string; more: number } {
 if (!s.tasks.length) return { tone: "", text: yesterday ? "Заданий за день не было" : "Заданий на сегодня нет", more: 0 };
 const left = openTasks(s).sort((a, b) => Number(b.status === "in_progress") - Number(a.status === "in_progress") || a.start.localeCompare(b.start));
 if (!left.length) return { tone: "g", text: `Задания дня выполнены ${s.tasks.length}/${s.tasks.length}`, more: 0 };
 const t = left[0];
 const state = t.service === "price_print" && t.pending ? `к печати ${t.pending}` : t.status === "in_progress" ? "выполняется" : "не начато";
 return { tone: "w", text: `${t.short_name || t.name} · ${state}`, more: left.length - 1 };
}

// All the tasks of a store for the list: those not done first (started ones first), then the done ones, by the start.
export function taskList(s: MonitorStore) {
 const rank = (t: MonitorTask) => taskDone(t) ? 2 : t.status === "in_progress" ? 0 : 1;
 return [...s.tasks].sort((a, b) => rank(a) - rank(b) || a.start.localeCompare(b.start));
}
// The state of a task in the list: «Печать ценников» tells the tags left to print.
export function taskState(t: MonitorTask): { tone: "g" | "w" | ""; text: string } {
 if (t.service === "price_print" && t.pending !== null) return t.pending ? { tone: "w", text: `к печати ${t.pending}` } : { tone: "g", text: "всё напечатано" };
 if (t.status === "completed") return { tone: "g", text: "выполнено" };
 return t.status === "in_progress" ? { tone: "w", text: "выполняется" } : { tone: "", text: "не начато" };
}

export function filterStores(stores: MonitorStore[], filter: MonitorFilter) {
 if (filter === "low") return stores.filter(belowPlan);
 if (filter === "tasks") return stores.filter(s => openTasks(s).length > 0);
 if (filter === "ok") return stores.filter(s => !belowPlan(s) && !openTasks(s).length);
 return stores;
}
// % плана ↑ by default (the stores without a plan last), % плана ↓, by the sales, by the name.
export function sortStores(stores: MonitorStore[], sort: MonitorSort) {
 const list = [...stores];
 if (sort === "pct") list.sort((a, b) => (done(a) ?? 9) - (done(b) ?? 9));
 if (sort === "pctd") list.sort((a, b) => (done(b) ?? -1) - (done(a) ?? -1));
 if (sort === "rev") list.sort((a, b) => fact(b) - fact(a));
 if (sort === "name") list.sort((a, b) => a.name.localeCompare(b.name, "ru"));
 return list;
}

// The network today: the sales against the plan (of the stores with a plan), the share usually done by now (weighted
// by the plans), the receipts, the average receipt and the e-com orders.
export function networkSummary(stores: MonitorStore[]) {
 const planned = stores.filter(s => s.plan);
 const plan = planned.reduce((n, s) => n + (s.plan ?? 0), 0);
 const monthPlan = planned.reduce((n, s) => n + (s.month_plan ?? 0), 0);
 const factPlanned = planned.reduce((n, s) => n + fact(s), 0);
 const paced = planned.filter(s => usual(s) !== null);
 const pacedPlan = paced.reduce((n, s) => n + (s.plan ?? 0), 0);
 const expected = pacedPlan ? paced.reduce((n, s) => n + (s.plan ?? 0) * (usual(s) ?? 0), 0) / pacedPlan : null;
 const checks = stores.reduce((n, s) => n + s.retail.count, 0), retail = stores.reduce((n, s) => n + s.retail.sum, 0);
 return {
  fact: stores.reduce((n, s) => n + fact(s), 0), plan, done: plan ? factPlanned / plan : null, expected,
  monthPlan, monthDone: monthPlan ? factPlanned / monthPlan : null,
  checks, average: checks ? retail / checks : null, orders: stores.reduce((n, s) => n + s.ecom.count, 0),
  planned: planned.length, below: stores.filter(belowPlan).length, withTasks: stores.filter(s => openTasks(s).length > 0).length,
 };
}
