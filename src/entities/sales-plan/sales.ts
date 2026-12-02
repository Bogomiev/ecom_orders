// The sales of a store today and yesterday against the plan of the day, for the «Продажи и план» widget.
// Retail is the receipts of the day, e-com the orders delivered on the day; lines are the lines of receipts and
// orders. The plan of a day is the plan of the month spread evenly over its days.
export type SalesChannel = { sum: number; count: number; lines: number };
export type SalesDay = { date: string; plan: number | null; retail: SalesChannel; ecom: SalesChannel; report: boolean | null };
// pace: the share of a day's retail sales usually made by now (null: too little history).
export type StoreSales = { now: string; last_receipt: string; pace: number | null; today: SalesDay; yesterday: SalesDay };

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
