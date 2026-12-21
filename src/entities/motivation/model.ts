import type { Sheet } from "@/entities/sales-plan/xlsx";

// «Мотивационные акции»: a bonus to the sellers for the sales of some products (as RMS keeps them).
export type MotFile = { id: string; name: string; type: string };
export type MotGroup = { id: string; name: string; stores: string[] };
export type MotUnit = "pc" | "kg" | "pct";
// The pay of a product by group (the key "_" without groups).
export type MotItem = { product_id: string; code: string; name: string; weight: boolean; unit: MotUnit; pay: Record<string, number> };
export type MotShow = { name: boolean; pay: boolean; left: boolean; my: boolean };
export type MotWidget = { name: string; sub: string; image: MotFile | null; background: string; show: MotShow; from: string; to: string; details: "list" | "file"; details_file: MotFile | null };
export type MotRow = { seller: string; store: string; sum: number; earn: number };
export type MotData = { file: string; at: string; user: string; rows: MotRow[] };
export type MotResults = { from: string; to: string; mode: "template" | "file"; template: "podium" | "top"; scope: "all" | "groups"; files: Record<string, MotFile>; data: Record<string, MotData> };
export type MotStatus = "draft" | "planned" | "active" | "finished";
export type MotAction = {
 id: number; name: string; from: string; to: string; note: string; all: boolean; stores: string[]; groups: MotGroup[] | null; items: MotItem[];
 widget: MotWidget; results: MotResults; status: MotStatus; published_at: string; published_by: string; updated_at: string; updated_by: string;
};
export type MotStore = { id: string; code: string; name: string };
export type MotList = { actions: MotAction[]; stores: MotStore[]; today: string };
export type MotProduct = { id: string; code: string; name: string; weight: boolean };

// The widget of a store.
export type MotCardItem = { code: string; name: string; unit: MotUnit; pay: number };
export type MotCard = {
 id: number; name: string; title: string; from: string; to: string; note: string; sub: string; image: MotFile | null; background: string; show: MotShow;
 details: "list" | "file"; details_file: MotFile | null; group: string; items: MotCardItem[]; state: "run" | "results";
 mine: { sum: number; earn: number } | null; results: { mode: "template" | "file"; template: "podium" | "top"; file: MotFile | null; rows: MotRow[] } | null;
};
export type MotCards = { today: string; cards: MotCard[] };

export const ALL = "_";
export const statusNames: Record<MotStatus, [string, string]> = { active: ["Действует", "g"], planned: ["Запланирована", "w"], draft: ["Черновик", ""], finished: ["Завершена", ""] };
export const unitNames: Record<MotUnit, string> = { pc: "₽ за шт.", kg: "₽ за кг", pct: "% от суммы продажи" };
export const unitShort: Record<MotUnit, string> = { pc: "₽/шт", kg: "₽/кг", pct: "%" };
// The backgrounds of a widget without a picture (on a dark one the text is white).
export const backgrounds = ["", "#e8ecff", "#e3f4e9", "#fff4d6", "#fde8e6", "#1f2a5a", "#0d3b26", "#6e0f1d"];
export const WIDGET_NAME = 28, WIDGET_SUB = 40;

const pad = (n: number) => String(n).padStart(2, "0");
const parse = (iso: string) => { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d); };
export const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const addDays = (iso: string, n: number) => { const d = parse(iso); d.setDate(d.getDate() + n); return isoDay(d); };
export const daysBetween = (a: string, b: string) => Math.round((parse(b).getTime() - parse(a).getTime()) / 864e5);
export const shortDate = (iso: string) => iso ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}` : "—";
export const fullDate = (iso: string) => iso ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}` : "—";
export const period = (from: string, to: string) => from.slice(0, 4) === to.slice(0, 4) ? `${shortDate(from)} – ${fullDate(to)}` : `${fullDate(from)} – ${fullDate(to)}`;
export const plural = (n: number, one: string, few: string, many: string) => { const m = n % 10, h = n % 100; return m === 1 && h !== 11 ? one : m >= 2 && m <= 4 && (h < 12 || h > 14) ? few : many; };
export const dayWord = (n: number) => `${n} ${plural(n, "день", "дня", "дней")}`;
export const rub = (v: number) => Math.round(v).toLocaleString("ru-RU");
const num = (v: number) => v.toLocaleString("ru-RU", { maximumFractionDigits: 2 });

// A dark background takes a white text.
export function isDark(c: string) {
 if (!/^#[0-9a-f]{6}$/i.test(c)) return false;
 const n = parseInt(c.slice(1), 16);
 return 0.299 * (n >> 16) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255) < 140;
}
// The keys of the pay: the ids of the groups, "_" without groups.
export const payKeys = (a: Pick<MotAction, "groups">) => a.groups?.length ? a.groups.map(g => g.id) : [ALL];
// The stores of an action (all of the network for «Все магазины»).
export function actionStores(a: Pick<MotAction, "all" | "stores" | "groups">, stores: MotStore[]) {
 if (a.groups?.length) { const s = new Set(a.groups.flatMap(g => g.stores)); return stores.filter(v => s.has(v.id)).map(v => v.id); }
 return a.all ? stores.map(v => v.id) : a.stores;
}
const range = (list: number[], f = num) => { const lo = Math.min(...list), hi = Math.max(...list); return lo === hi ? f(lo) : `${f(lo)}–${f(hi)}`; };
// The pay of an action in short: «30–70 ₽/шт · 3%».
export function payRange(a: Pick<MotAction, "groups" | "items">) {
 const by: Partial<Record<MotUnit, number[]>> = {};
 const ks = payKeys(a);
 for (const it of a.items) for (const k of ks) { const p = it.pay[k]; if (p > 0) (by[it.unit] ??= []).push(p); }
 return (["pc", "kg", "pct"] as MotUnit[]).filter(u => by[u]).map(u => `${range(by[u]!)}${u === "pct" ? "" : " "}${unitShort[u]}`).join(" · ") || "—";
}
// The line under the name of a widget when it is not set: by the pay of the products.
export function autoSub(items: { unit: MotUnit; pays: number[] }[]) {
 if (!items.length) return "Доплата за продажу товаров акции";
 const units = [...new Set(items.map(i => i.unit))];
 if (units.length > 1) return `Доплата за ${items.length} ${plural(items.length, "товар", "товара", "товаров")} акции`;
 const list = items.flatMap(i => i.pays).filter(p => p > 0);
 if (!list.length) return "Доплата за продажу товаров акции";
 return `+${range(list)} ${{ pc: "₽ за каждую штуку", kg: "₽ за килограмм", pct: "% от суммы продажи" }[units[0]]}`;
}
export const actionSub = (a: Pick<MotAction, "groups" | "items">) => autoSub(a.items.map(i => ({ unit: i.unit, pays: payKeys(a).map(k => i.pay[k] ?? 0) })));
export const payText = (v: number | undefined, unit: MotUnit) => !v || v <= 0 ? "—" : unit === "pct" ? `${num(v)}%` : `+${num(v)} ${unit === "kg" ? "₽ за кг" : "₽ за шт."}`;
export const widgetName = (a: Pick<MotAction, "name" | "widget">) => a.widget.name.trim() || a.name.trim();

// A new action: from tomorrow for two weeks, all the stores; the widget at the dates of the action, the results the week after.
export function newAction(today: string): MotAction {
 const from = addDays(today, 1), to = addDays(today, 14);
 return {
  id: 0, name: "", from, to, note: "", all: true, stores: [], groups: null, items: [], status: "draft", published_at: "", published_by: "", updated_at: "", updated_by: "",
  widget: { name: "", sub: "", image: null, background: "", show: { name: true, pay: true, left: true, my: true }, from, to, details: "list", details_file: null },
  results: { from: addDays(to, 1), to: addDays(to, 7), mode: "template", template: "podium", scope: "all", files: {}, data: {} },
 };
}
// A copy of an action as a new draft from tomorrow, of the same length; its results are empty.
export function copyAction(a: MotAction, today: string): MotAction {
 const d: MotAction = structuredClone(a);
 const len = daysBetween(a.from, a.to);
 d.id = 0; d.name = `Копия — ${a.name}`.slice(0, 80); d.status = "draft"; d.published_at = ""; d.published_by = "";
 d.from = addDays(today, 1); d.to = addDays(d.from, len);
 d.widget.from = d.from; d.widget.to = d.to;
 d.results = { ...newAction(today).results, from: addDays(d.to, 1), to: addDays(d.to, 7), mode: a.results.mode, template: a.results.template, scope: a.results.scope };
 return d;
}
// An action as RMS takes it (the groups null when none).
export function normalize(a: MotAction): MotAction {
 return { ...a, name: a.name.trim(), widget: { ...a.widget, name: a.widget.name.trim(), sub: a.widget.sub.trim() }, groups: a.groups?.length ? a.groups : null, stores: a.groups?.length || a.all ? [] : a.stores };
}

// The other actions (not ended) with the product in the same stores on the same days: the seller is paid by both.
export function overlaps(d: MotAction, productId: string, list: MotAction[], stores: MotStore[]) {
 if (!d.from || !d.to) return [];
 const mine = new Set(actionStores(d, stores));
 return list.filter(x => x.id !== d.id && x.status !== "finished" && x.from <= d.to && x.to >= d.from && x.items.some(i => i.product_id === productId) && actionStores(x, stores).some(s => mine.has(s)));
}

export type MotTab = "head" | "main" | "goods" | "wid" | "res";
// The errors of an action: [tab, text]; full — to publish (or a published one), results — the results alone.
export function actionErrors(d: MotAction, full: boolean, today: string, resultsOnly = false): [MotTab, string][] {
 const out: [MotTab, string][] = [];
 const e = (t: MotTab, m: string) => out.push([t, m]);
 if (!resultsOnly) {
  if (!d.name.trim()) e("head", "Нет названия акции");
  if (!d.from || !d.to) e("head", "Не указан период"); else if (d.to < d.from) e("head", "Дата окончания раньше даты начала"); else if (full && d.to < today) e("head", "Период уже прошёл");
  if (full) {
   if (d.groups?.length) {
    if (d.groups.some(g => !g.name.trim())) e("main", "У группы нет названия");
    const empty = d.groups.find(g => !g.stores.length);
    if (empty) e("main", `В группе «${empty.name || "без названия"}» нет магазинов`);
   } else if (!d.all && !d.stores.length) e("main", "Не выбраны магазины");
   if (!d.items.length) e("goods", "Нет товаров");
   const ks = payKeys(d);
   const noPay = d.items.filter(i => ks.some(k => !(i.pay[k] > 0))).length;
   if (noPay) e("goods", `Не указана доплата у ${noPay} ${plural(noPay, "товара", "товаров", "товаров")}`);
   if (d.items.some(i => i.unit === "pct" && ks.some(k => i.pay[k] > 50))) e("goods", "Доплата больше 50% от продажи — проверьте");
   const w = d.widget;
   if (!w.from || !w.to) e("wid", "Не указаны даты показа на виджете");
   else if (w.to < w.from) e("wid", "Показ на виджете заканчивается раньше, чем начинается");
   else if (d.from && d.to && (w.from > d.to || w.to < d.from)) e("wid", "Показ на виджете не пересекается с датами акции");
   if (w.details === "file" && !w.details_file) e("wid", "Не загружен файл для «Подробнее»");
   if (!w.show.name && !w.show.pay && !w.image) e("wid", "На виджете нечего показать — включите название или строку, или загрузите картинку");
  }
 }
 if (full || resultsOnly) {
  const r = d.results;
  if (!r.from || !r.to) e("res", "Не указаны даты показа итогов");
  else if (r.to < r.from) e("res", "Показ итогов заканчивается раньше, чем начинается");
  else if (d.from && r.from < d.from) e("res", "Итоги показываются раньше начала акции");
 }
 return out;
}

// The keys of the results: by group or one for the action.
export const resultKeys = (d: MotAction): [string, string][] => d.groups?.length && d.results.scope === "groups" ? d.groups.map(g => [g.id, g.name || "Без названия"]) : [[ALL, "Все магазины"]];

const cellNumber = (v: unknown) => {
 if (typeof v === "number") return v;
 const s = String(v ?? "").replace(/[\s ]|₽|руб\.?/gi, "").replace(",", ".");
 return s && !isNaN(+s) ? +s : null;
};
// A table of the results: the head row has «Продавец» (ФИО, сотрудник) and «Доплата» or «Продажи»; «Магазин» is optional.
export function parseResults(sheet: Sheet): { rows: MotRow[] } | { error: string } {
 const head = sheet.findIndex(r => r.some(x => /продав|фио|сотрудн/i.test(String(x ?? ""))));
 if (head < 0) return { error: "Не найден столбец «Продавец»" };
 const h = sheet[head].map(x => String(x ?? "").toLowerCase());
 const col = (re: RegExp) => h.findIndex(x => re.test(x));
 const cN = col(/продав|фио|сотрудн/), cS = col(/магаз/), cSum = col(/продаж|сумм|выруч/), cE = col(/доплат|прем|бонус|выплат/);
 if (cE < 0 && cSum < 0) return { error: "Нет столбцов «Продажи» или «Доплата»" };
 const rows = sheet.slice(head + 1).filter(r => String(r[cN] ?? "").trim() && !/^итог|^всего/i.test(String(r[cN]).trim())).map(r => ({
  seller: String(r[cN]).trim().slice(0, 100), store: cS >= 0 ? String(r[cS] ?? "").trim().slice(0, 100) : "",
  sum: cSum >= 0 ? cellNumber(r[cSum]) ?? 0 : 0, earn: cE >= 0 ? cellNumber(r[cE]) ?? 0 : 0,
 }));
 if (!rows.length) return { error: "В файле нет строк с продавцами" };
 if (rows.length > 5000) return { error: "В файле больше 5000 продавцов" };
 return { rows };
}
export const byEarn = (a: MotRow, b: MotRow) => b.earn - a.earn || b.sum - a.sum;
const norm = (t: string) => t.toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ").trim();
export const sameSeller = (a: string, b: string) => !!a && !!b && norm(a) === norm(b);
