// Plans by day: the plan of a store for a month spread over its days by a coefficient per day (RMS keeps the method
// and the coefficients; the plan of a day follows the plan of the month in force, the days add up to it).
import { amountOf, daysIn, findStore, monthGenitive, monthShort, type PlanStore } from "./model";
import type { Cell, Sheet } from "./xlsx";

export type SplitMethod = "even" | "week" | "custom" | "file";
export const methodNames: Record<SplitMethod, string> = { even: "Равномерно", week: "По дням недели", custom: "Свои коэффициенты", file: "Из файла" };
export const isSplitMethod = (m: string | undefined): m is SplitMethod => m === "even" || m === "week" || m === "custom" || m === "file";
// Monday first.
export const weekNames = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
// The typical week of the network: 1 is an average day.
export const typicalWeek = [0.9, 0.9, 0.95, 1, 1.1, 1.25, 1.1];
// The days before and after the holidays: a multiplier to the coefficient of the day of the week (month → day → ×).
export const holidays: Record<number, Record<number, number>> = { 1: { 1: 0.6, 2: 0.8 }, 2: { 20: 1.15, 21: 1.3 }, 3: { 6: 1.3, 7: 1.6 }, 12: { 29: 1.15, 30: 1.4, 31: 1.7 } };

// The day of the week of a date, Monday = 0.
export const weekdayOf = (year: number, month: number, day: number) => (new Date(year, month - 1, day).getDay() + 6) % 7;
export const round2 = (x: number) => Math.round(x * 100) / 100;
// «1,05».
export const coef = (x: number) => x.toLocaleString("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const evenWeights = (year: number, month: number) => Array<number>(daysIn(year, month)).fill(1);
export const weekWeights = (week: number[], year: number, month: number) => Array.from({ length: daysIn(year, month) }, (_, d) => week[weekdayOf(year, month, d + 1)] ?? 0);
// The coefficients of the days by the days of the week and the holidays (a start for «own» coefficients).
export const holidayWeights = (week: number[], year: number, month: number) =>
 Array.from({ length: daysIn(year, month) }, (_, d) => round2((week[weekdayOf(year, month, d + 1)] || 1) * (holidays[month]?.[d + 1] ?? 1)));

// A plan spread over the days by their coefficients in whole rubles, as RMS does: each day its share rounded down,
// the rest to the day with the largest coefficient.
export function distribute(total: number, weights: number[]): number[] {
 const sum = weights.reduce((a, w) => a + w, 0);
 if (sum <= 0) return weights.map(() => 0);
 const out = weights.map(w => Math.floor(total * w / sum));
 out[weights.indexOf(Math.max(...weights))] += Math.round(total) - out.reduce((a, v) => a + v, 0);
 return out;
}

// The day of the month in a cell of a file: a number, an Excel date or «05», «05.12», «пт 05.12.2026»; 0 — not a day.
export function dayOf(x: Cell, days: number): number {
 if (typeof x === "number") {
  if (Number.isInteger(x) && x >= 1 && x <= days) return x;
  if (x > 30000 && x < 80000) {
   const d = new Date(Date.UTC(1899, 11, 30) + Math.round(x) * 86_400_000).getUTCDate();
   return d <= days ? d : 0;
  }
  return 0;
 }
 const s = x.trim().toLowerCase().replace(/^(пн|вт|ср|чт|пт|сб|вс)\.?\s*/, "");
 const m = s.match(/^(\d{1,2})(?:[./-]\d{1,2}(?:[./-]\d{2,4})?)?(\s|$)/);
 const d = m ? Number(m[1]) : 0;
 return d >= 1 && d <= days ? d : 0;
}

const weekShort = ["пн", "вт", "ср", "чт", "пт", "сб", "вс"];
const networkRow = /вся сеть|все магазин|^сеть|общ/i;

// Coefficients read from a file: byStore — each store its own (a table of stores × days); all — one set for every
// store (a «вся сеть» row, «day — coefficient» or «Mon..Sun — coefficient»); unknown — rows of no store.
export type FileCoefficients = { byStore: Map<string, number[]> | null; all: number[] | null; kind: "matrix" | "days" | "week" | ""; unknown: string[] };

export function parseCoefficients(sheet: Sheet, stores: PlanStore[], year: number, month: number): FileCoefficients {
 const days = daysIn(year, month), out: FileCoefficients = { byStore: null, all: null, kind: "", unknown: [] };
 // Stores × days: a header row where at least half of the cells are days of the month.
 for (let h = 0; h < Math.min(sheet.length, 12); h++) {
  const cols = new Map<number, number>(), seen = new Set<number>();
  (sheet[h] ?? []).forEach((x, j) => { const d = dayOf(x, days); if (d && !seen.has(d)) { cols.set(j, d); seen.add(d); } });
  if (cols.size < days / 2) continue;
  const head = (sheet[h] ?? []).map(x => String(x).toLowerCase());
  const codeCol = head.findIndex(x => /^код|№/.test(x.trim())), nameCol = head.findIndex(x => /магазин|точк|наимен/.test(x));
  const byStore = new Map<string, number[]>();
  for (let i = h + 1; i < sheet.length; i++) {
   const row = sheet[i];
   if (!row || row.every(x => String(x).trim() === "")) continue;
   const code = codeCol >= 0 ? row[codeCol] ?? "" : row[0] ?? "", name = nameCol >= 0 ? row[nameCol] ?? "" : row[1] ?? "";
   const raw = [code, name].map(x => String(x).trim()).filter(Boolean).join(" · ");
   const w = Array<number | null>(days).fill(null);
   cols.forEach((d, j) => { const v = amountOf(row[j] ?? ""); if (v !== null && v >= 0) w[d - 1] = v; });
   if (w.every(v => v === null)) continue;
   const weights = w.map(v => v ?? 1);
   if (networkRow.test(raw)) { out.all = weights; continue; }
   const store = findStore(stores, code, name);
   if (store) byStore.set(store.id, weights); else out.unknown.push(raw || `строка ${i + 1}`);
  }
  out.byStore = byStore.size ? byStore : null;
  out.kind = "matrix";
  return out;
 }
 // A list: a day (a date) or a day of the week — a coefficient.
 const byDay = Array<number | null>(days).fill(null), byWeek = Array<number | null>(7).fill(null);
 for (const row of sheet) {
  if (!row || row.length < 2) continue;
  const v = row.slice(1).map(x => amountOf(x)).find(x => x !== null);
  if (v === null || v === undefined || v < 0) continue;
  const first = String(row[0]).trim().toLowerCase(), wd = weekShort.indexOf(first.slice(0, 2));
  if (wd >= 0 && !/\d/.test(first)) { byWeek[wd] = v; continue; }
  const d = dayOf(row[0], days);
  if (d) byDay[d - 1] = v;
 }
 if (byDay.filter(v => v !== null).length >= days / 2) return { ...out, all: byDay.map(v => v ?? 1), kind: "days" };
 if (byWeek.filter(v => v !== null).length >= 5) return { ...out, all: weekWeights(byWeek.map(v => v ?? 1), year, month), kind: "week" };
 return out;
}

// The template of coefficients: the stores × the days of the month, filled by the days of the week and the holidays.
export function coefficientRows(stores: PlanStore[], year: number, month: number, week: number[]): Cell[][] {
 const days = daysIn(year, month), base = holidayWeights(week, year, month);
 const head: Cell[] = ["Код", "Магазин", ...Array.from({ length: days }, (_, d) => `${String(d + 1).padStart(2, "0")} ${weekShort[weekdayOf(year, month, d + 1)]}`)];
 return [head, ...stores.map(s => [s.code, s.name, ...base] as Cell[])];
}

// The plans by day for Excel: a row per store with its plan of the month, the method and the plan of each day.
export function dayPlanRows(year: number, month: number, rows: { store: PlanStore; amount: number; method: SplitMethod; plan: number[] }[]): Cell[][] {
 const days = daysIn(year, month), mm = String(month).padStart(2, "0");
 const head: Cell[] = ["Код", "Магазин", "План месяца, ₽", "Способ", ...Array.from({ length: days }, (_, d) => `${weekNames[weekdayOf(year, month, d + 1)]} ${String(d + 1).padStart(2, "0")}.${mm}`)];
 return [head, ...rows.map(r => [r.store.code, r.store.name, r.amount, methodNames[r.method], ...r.plan.map(v => Math.round(v))] as Cell[])];
}

// The label of a plan formed from another month in the journal: «Сформирован от ноября 2026 ×1,05».
export const generatedLabel = (baseYear: number, baseMonth: number, k: number) => `Сформирован от ${monthGenitive[baseMonth - 1]} ${baseYear} ×${coef(k)}`;
// The plan of a store formed by a coefficient: rounded to a thousand rubles.
export const generatedAmount = (base: number, k: number) => Math.round(base * k / 1000) * 1000;
export const sheetName = (year: number, month: number) => `${monthShort[month - 1]} ${year}`;
