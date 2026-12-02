// Sales plans of the stores by month (the office service «Планы продаж», admins only) and the sales of a store
// against the plan of the day (the «Продажи и план» widget of the store dashboard). Amounts are in rubles.
import type { Cell, Sheet } from "./xlsx";

export type PlanStore = { id: string; code: string; name: string };
export type PlanUpload = {
 id: number; year: number; month: number; kind: "file" | "edit"; file: string; store_id: string; store_name: string;
 old_amount: number | null; new_amount: number | null; stores: number; amount: number; user: string; at: string; active: boolean;
 // reason: why the plan of a closed month was uploaded; retro: uploaded after its month was over.
 reason?: string; retro?: boolean;
};
// A part of a month in the file: the days from..to and the plan of the store for them. The plan of a day is the share
// of its period in the plan of the month spread over the days of the period (no periods: the month over its days).
export type PlanPeriod = { from: number; to: number; amount: number };
// day_method: how the plan is split by day (even, week, custom, file; "" — not split).
export type Plan = { store_id: string; month: number; amount: number | null; file_amount: number | null; edited_by: string; edited_at: string; periods?: PlanPeriod[]; day_method?: string };
// months: the file upload in force of each month (null: no plan for the month).
export type PlanYear = { year: number; stores: PlanStore[]; months: (PlanUpload | null)[]; plans: Plan[]; current: string };

// The stats of a month by day (RMS /sales_plans/days): per store the plan of each day (null: no plan for the month)
// and the sales of each day in the store and in e-com, in rubles; day 1 is [0]; method: how the plan is split by day.
export type PlanDayStore = { store_id: string; method?: string; plan: number[] | null; retail: number[]; ecom: number[] };
export type PlanDays = { year: number; month: number; days: number; current: string; stores: PlanDayStore[] };

export const monthNames = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
export const monthShort = ["Янв", "Фев", "Мар", "Апр", "Май", "Июн", "Июл", "Авг", "Сен", "Окт", "Ноя", "Дек"];
// «к марту»: the month in the dative case.
export const monthDative = ["январю", "февралю", "марту", "апрелю", "маю", "июню", "июлю", "августу", "сентябрю", "октябрю", "ноябрю", "декабрю"];
export const monthLower = (m: number) => monthNames[m - 1].toLowerCase();
export const daysIn = (year: number, month: number) => new Date(year, month, 0).getDate();
// The stems of the months in the headers of a file: «План декабрь 26», «ПЛАН ноябрь 2026».
const monthStems = [/январ/, /феврал/, /март/, /апрел/, /(^|[^а-я])ма[йя]/, /июн/, /июл/, /август/, /сентябр/, /октябр/, /ноябр/, /декабр/];

const space = (s: string) => s.replace(/[\s\u00A0\u202F]/g, "\u00A0");
// 3 100 000 ₽ → «3 100» (thousands), «3 100 000», «3,1 млн ₽».
export const thousands = (v: number) => space(Math.round(v / 1000).toLocaleString("ru-RU"));
export const rubles = (v: number) => space(Math.round(v).toLocaleString("ru-RU"));
export const millions = (v: number, digits = 1) => space((v / 1e6).toLocaleString("ru-RU", { maximumFractionDigits: digits }));
// «2026-03-05T10:20:00» → «05.03.2026 10:20» (the time of RMS as it is).
export function moment(at: string) {
 const m = at.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
 return m ? `${m[3]}.${m[2]}.${m[1]} ${m[4]}:${m[5]}` : at;
}
// A change in percent with its sign: «+4,2%», «−3%».
export function delta(value: number, base: number) {
 const d = (value / base - 1) * 100;
 return `${d >= 0 ? "+" : "−"}${Math.abs(d).toLocaleString("ru-RU", { maximumFractionDigits: 1 })}%`;
}

// «1 магазин», «3 магазина», «5 магазинов».
export function plural(n: number, [one, few, many]: [string, string, string]) {
 const a = Math.abs(n) % 100, b = a % 10;
 return `${n} ${a > 10 && a < 20 ? many : b === 1 ? one : b >= 2 && b <= 4 ? few : many}`;
}

// The plans of a year by store and month, and the totals of the months.
export function planIndex(year: PlanYear | null) {
 const byStore = new Map<string, Map<number, Plan>>();
 const totals = Array<number>(12).fill(0), counts = Array<number>(12).fill(0);
 for (const p of year?.plans ?? []) {
  let months = byStore.get(p.store_id);
  if (!months) byStore.set(p.store_id, months = new Map());
  months.set(p.month, p);
  if (p.amount !== null) { totals[p.month - 1] += p.amount; counts[p.month - 1]++; }
 }
 return { get: (store: string, month: number) => byStore.get(store)?.get(month), totals, counts };
}

export const weekdays = ["вс", "пн", "вт", "ср", "чт", "пт", "сб"];
export const monthGenitive = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];

// A month before the current one is closed: its plan is not edited, formed or split by day, and an upload for it is
// confirmed separately. current: today, «2026-12-01».
export function monthClosed(year: number, month: number, current: string) {
 const [y, m] = current.split("-").map(Number);
 return Boolean(y) && year * 12 + month < y * 12 + m;
}

// Where today is in a month: the days that are over (before today) and today's day (0: today is not in the month).
export function monthProgress(days: Pick<PlanDays, "year" | "month" | "days" | "current">) {
 const [y, m, d] = days.current.split("-").map(Number);
 const now = y * 12 + m, month = days.year * 12 + days.month;
 if (now < month) return { done: 0, today: 0 };
 if (now > month) return { done: days.days, today: 0 };
 return { done: d - 1, today: d };
}

// A day (or days) against the plan: met (from 100%), close (from 90%) or behind; "" when there is no plan.
export function planTone(fact: number, plan: number | null | undefined): "good" | "warn" | "bad" | "" {
 if (!plan) return "";
 const r = fact / plan;
 return r >= 1 ? "good" : r >= 0.9 ? "warn" : "bad";
}
export const percent = (fact: number, plan: number) => `${Math.round(fact / plan * 100)}%`;

// The sales of a store by day (the store and e-com) and the sums of its first n days.
export const daySales = (s: PlanDayStore, day: number) => s.retail[day] + s.ecom[day];
export const sumDays = (values: number[] | null, n: number) => (values ?? []).slice(0, n).reduce((a, v) => a + v, 0);

// The network by day: the sales and the plans of all the stores (a store without a plan adds no plan).
export function networkDays(days: PlanDays) {
 const fact = Array<number>(days.days).fill(0), plan = Array<number>(days.days).fill(0), retail = Array<number>(days.days).fill(0), ecom = Array<number>(days.days).fill(0);
 for (const s of days.stores) for (let d = 0; d < days.days; d++) {
  retail[d] += s.retail[d]; ecom[d] += s.ecom[d]; fact[d] += daySales(s, d);
  if (s.plan) plan[d] += s.plan[d];
 }
 return { fact, plan, retail, ecom };
}

// An amount typed in a cell: thousands of rubles («3 300» → 3 300 000), a full amount from 100 000 on; empty
// removes the plan; anything else is null.
export function parseCellAmount(raw: string): number | null | undefined {
 const s = raw.trim();
 if (!s) return null;
 const v = amountOf(s);
 if (v === null || v <= 0) return undefined;
 return Math.round(v < 100_000 ? v * 1000 : v);
}

// A number from a cell of a file: «4 000 000,00», «4000000 ₽», «4 000 000 руб.».
export function amountOf(x: Cell): number | null {
 if (typeof x === "number") return Number.isFinite(x) ? x : null;
 const s = x.replace(/[\s\u00A0\u202F]|₽|руб\.?|р\./gi, "").replace(",", ".");
 return s !== "" && !Number.isNaN(Number(s)) ? Number(s) : null;
}

const normal = (s: string) => s.toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ").trim();
// «56_Астраханский пер. (СИД)» → number 56, name «астраханский пер.».
const storeNumber = (name: string) => name.match(/^\s*(\d+)[_\s.-]/)?.[1];
const bareName = (name: string) => normal(name.replace(/^\s*\d+[_\s.-]*/, "").replace(/\s*\((сид|ип[^)]*)\)\s*$/i, ""));

// findStore matches a row of a file to a store: by its code in RMS or its number (the digits before «_» in the
// name), then by the name with or without the number.
export function findStore(stores: PlanStore[], code: Cell, name: Cell): PlanStore | undefined {
 const c = String(code).trim(), n = String(name).trim();
 const digits = c.match(/^\d+/)?.[0] ?? storeNumber(n);
 if (digits) {
  const byCode = stores.find(s => s.code === digits);
  if (byCode) return byCode;
  const num = String(Number(digits));
  const byNumber = stores.find(s => storeNumber(s.name) !== undefined && String(Number(storeNumber(s.name))) === num);
  if (byNumber) return byNumber;
 }
 const text = normal(n || (digits ? "" : c));
 if (!text) return undefined;
 const bare = bareName(text);
 return stores.find(s => normal(s.name) === text) ?? stores.find(s => bareName(s.name) === bare) ?? (bare.length >= 4 ? stores.find(s => bareName(s.name).includes(bare)) : undefined);
}

// nameFits tells whether a name in a file may be the store: one bare name contains the other.
export function nameFits(store: PlanStore, name: Cell) {
 const a = bareName(String(name)), b = bareName(store.name);
 return !a || a.includes(b) || b.includes(a);
}

export type ImportRow = { line: number; raw: string; value: string; amount: number | null; periods?: PlanPeriod[]; store?: PlanStore; status: "ok" | "notFound" | "mismatch" | "noAmount" | "duplicate" | "total" };

// The layout of a sheet: the header row (-1: none), the columns of the store code and name, the plan column and the
// columns it may be chosen from, and the columns of the periods of the month (empty when the file has none).
export type SheetLayout = { head: number; codeCol: number; nameCol: number; valueCol: number; columns: { index: number; title: string }[]; periods: { from: number; to: number; col: number }[] };

const isNameHeader = (x: string) => /магазин|точк|наимен|^тт$|подразделен/.test(x);
const isCodeHeader = (x: string) => /^код|^№/.test(x);
// «*1-17», «18–31»: the plan of the days of a period.
const periodOf = (x: string) => x.match(/^[^\p{L}\d]*(\d{1,2})\s*[-–—]\s*(\d{1,2})[^\p{L}\d]*$/u);
// A plan, not the facts, the forecast, a share or a plan per day.
const isPlanHeader = (x: string) => /план|сумм|выручк|₽/.test(x) && !/факт|прогноз|выполн|коэф|в день|отработ/.test(x);

// sheetLayout finds the header row among the first rows: a store column and a plan column. The plan of the month is
// the column chosen (column), else the last plan column naming the month of the plan, else the last plan column not
// naming another month. The periods are taken when they cover the month day by day.
export function sheetLayout(sheet: Sheet, target?: { year: number; month: number }, column?: number | null): SheetLayout {
 for (let i = 0; i < Math.min(sheet.length, 15); i++) {
  const r = (sheet[i] ?? []).map(x => String(x).toLowerCase().trim());
  const nameCol = r.findIndex(isNameHeader), codeCol = r.findIndex(isCodeHeader);
  const plans = r.flatMap((x, index) => isPlanHeader(x) ? [index] : []);
  if ((nameCol < 0 && codeCol < 0) || !plans.length) continue;
  const periods: SheetLayout["periods"] = [];
  r.forEach((x, col) => { const m = periodOf(x); if (m) periods.push({ from: Number(m[1]), to: Number(m[2]), col }); });
  periods.sort((a, b) => a.from - b.from);
  const covers = target !== undefined && periods.length > 0 && periods.every((p, k) => p.from === (k ? periods[k - 1].to + 1 : 1) && p.to >= p.from) && periods[periods.length - 1].to === daysIn(target.year, target.month);
  const taken = new Set([nameCol, codeCol, ...periods.map(p => p.col)]);
  const columns = r.flatMap((x, index) => x && !taken.has(index) && !isNameHeader(x) ? [{ index, title: String(sheet[i][index]).trim() }] : []);
  const stem = target ? monthStems[target.month - 1] : null;
  const named = stem ? plans.filter(c => stem.test(r[c])) : [];
  const other = plans.filter(c => !monthStems.some(m => m.test(r[c])));
  const valueCol = column !== undefined && column !== null && columns.some(c => c.index === column) ? column : (named.length ? named : other.length ? other : plans).at(-1)!;
  return { head: i, codeCol, nameCol, valueCol, columns, periods: covers ? periods : [] };
 }
 return { head: -1, codeCol: 0, nameCol: 1, valueCol: -1, columns: [], periods: [] };
}

// parseSheet reads the rows under the header of the layout; without a header the store is in the first columns and
// the plan is the last number of a row. Rows of totals and rows without a store (sums, notes, a repeated header)
// are skipped, a store met twice keeps its first row.
export function parseSheet(sheet: Sheet, stores: PlanStore[], layout: SheetLayout = sheetLayout(sheet)): ImportRow[] {
 const { head, codeCol, nameCol, valueCol } = layout;
 const out: ImportRow[] = [], seen = new Set<string>();
 const header = (x: unknown) => { const v = String(x).toLowerCase().trim(); return isNameHeader(v) || isCodeHeader(v); };
 for (let i = head + 1; i < sheet.length; i++) {
  const row = sheet[i] ?? [];
  if (row.every(x => String(x).trim() === "")) continue;
  const code = codeCol >= 0 ? row[codeCol] ?? "" : "", name = nameCol >= 0 ? row[nameCol] ?? "" : "";
  const raw = [code, name].map(x => String(x).trim()).filter(Boolean).join(" · ");
  // No store: a sum of a section or a note; a header repeated over a section of the file.
  if (!raw || (head >= 0 && (header(code) || header(name)) && amountOf(row[valueCol] ?? "") === null)) continue;
  const value = valueCol >= 0 ? row[valueCol] ?? "" : [...row].reverse().find(x => String(x).trim() !== "" && amountOf(x) !== null && x !== code) ?? "";
  const e: ImportRow = { line: i + 1, raw, value: String(value), amount: amountOf(value), status: "ok" };
  if (/итог|всего|общая сумма/i.test(raw)) { out.push({ ...e, status: "total" }); continue; }
  const periods = layout.periods.map(p => ({ from: p.from, to: p.to, amount: Math.round(amountOf(row[p.col] ?? "") ?? 0) }));
  if (periods.length && periods.every(p => p.amount > 0)) e.periods = periods;
  e.store = findStore(stores, code, name);
  if (!e.store) e.status = "notFound";
  // A number and a name of different stores: the row is not trusted.
  else if (String(code).trim() && String(name).trim() && !nameFits(e.store, name)) e.status = "mismatch";
  else if (e.amount === null || e.amount <= 0) e.status = "noAmount";
  else if (seen.has(e.store.id)) e.status = "duplicate";
  if (e.status === "ok" && e.store) { seen.add(e.store.id); e.amount = Math.round(e.amount ?? 0); }
  out.push(e);
 }
 return out;
}

// The rows of the template: the code and the name of every store, the plan to fill in.
export const templateRows = (stores: PlanStore[]): Cell[][] => [["Код", "Магазин", "План продаж, ₽"], ...stores.map(s => [s.code, s.name, ""])];
