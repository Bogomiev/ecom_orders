// The sales of a store today and yesterday against the plan of the day, for the «Продажи и план» widget.
// Retail is the receipts of the day, e-com the orders delivered on the day; lines are the lines of receipts and
// orders. The plan of a day is the plan of the month spread evenly over its days.
export type SalesChannel = { sum: number; count: number; lines: number };
export type SalesDay = { date: string; plan: number | null; retail: SalesChannel; ecom: SalesChannel; report: boolean | null };
// pace: the share of a day's retail sales usually made by now (null: too little history).
// The place of the store in the network by the share of the plan done since the 1st: now, a day before, of how many.
export type SalesPlace = { place: number; was: number; total: number };
// The month to date: day — today, days — in the month, plan — of the month (null: no plan), plan_past and sum_past —
// the plan and the sales of the days before today; today / past — the place with today or by the days before only.
export type SalesMonth = { day: number; days: number; plan: number | null; plan_past: number; sum_past: number; today: SalesPlace | null; past: SalesPlace | null };
// month: null for a store closed in 1C (an RMS before the month block sends none).
export type StoreSales = { now: string; last_receipt: string; pace: number | null; today: SalesDay; yesterday: SalesDay; month?: SalesMonth | null };
export type MonthMode = "today" | "past";
// The rating of the network since the 1st (the window «Рейтинг магазинов»): share — of the plan done, sum — the sales.
export type RatingStore = { store_id: string; name: string; rank: number; share: number; sum: number };
export type SalesRating = { period: MonthMode; date: string; last: number; stores: RatingStore[] };

// «С начала месяца»: with today — the sales of today and the plan of today by the usual pace (no history — none of
// it, as RMS ranks); past — the days before today only.
export function monthStats(s: StoreSales, mode: MonthMode) {
 const m = s.month;
 if (!m) return null;
 const withToday = mode === "today";
 const sum = m.sum_past + (withToday ? total(s.today).sum : 0);
 const planToDate = m.plan_past + (withToday ? (s.today.plan ?? 0) * (s.pace ?? 0) : 0);
 const last = withToday ? m.day : m.day - 1;
 const scale = Math.max(m.plan ?? 0, sum) || 1;
 return {
  sum, planToDate, last, plan: m.plan, place: withToday ? m.today : m.past,
  share: m.plan && planToDate > 0 ? sum / planToDate : null,
  monthShare: m.plan ? sum / m.plan : null,
  left: m.plan ? Math.max(0, m.plan - sum) : null, daysLeft: m.days - last,
  // The bar: the whole — the plan of the month (or the sales above it), the mark — the plan by now.
  bar: m.plan ? { fill: sum / scale * 100, mark: planToDate / scale * 100 } : null,
 };
}

export const total = (d: SalesDay): SalesChannel => ({ sum: d.retail.sum + d.ecom.sum, count: d.retail.count + d.ecom.count, lines: d.retail.lines + d.ecom.lines });
export const percent = (x: number) => `${Math.round(x * 100)}%`;
// The depth of a receipt: lines per receipt, «4,6»; «—» without receipts.
export const depth = (c: SalesChannel) => c.count ? (c.lines / c.count).toLocaleString("ru-RU", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : "—";
// «2026-11-30» → «30.11».
export const dayMonth = (date: string) => { const m = date.match(/^\d{4}-(\d{2})-(\d{2})$/); return m ? `${m[2]}.${m[1]}` : date; };

// The bar of a day: the shares of the channels and the marks, in percent of its scale (the plan, or the sum when
// it is above the plan or there is no plan). usual: where the usual pace is by now (today only).
export function dayBar(d: SalesDay, pace: number | null) {
 const t = total(d).sum;
 const scale = Math.max(d.plan ?? 0, t) || 1;
 return {
  retail: Math.max(0, d.retail.sum) / scale * 100,
  ecom: Math.max(0, d.ecom.sum) / scale * 100,
  done: d.plan ? t / d.plan : null,
  usual: d.plan && pace !== null ? pace * d.plan / scale * 100 : null,
  plan: d.plan && t > d.plan ? d.plan / scale * 100 : null,
 };
}
