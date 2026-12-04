import { rmsRequest } from "@/entities/task/api";
import type { PlanDays, PlanPeriod, PlanUpload, PlanYear } from "./model";
import type { SplitMethod } from "./split";
import type { MonthMode, SalesRating, StoreSales } from "./sales";

// The office service (admins only in RMS).
export const loadPlanYear = (year: number) => rmsRequest<PlanYear>(`sales_plans?year=${year}`);
export const loadPlanDays = (year: number, month: number) => rmsRequest<PlanDays>(`sales_plans/days?year=${year}&month=${month}`);
export const loadPlanLog = (year: number) => rmsRequest<PlanUpload[]>(`sales_plans/log?year=${year}`);
// A closed month takes the confirmation (past) with its reason.
export const importPlan = (year: number, month: number, file: string, rows: { store_id: string; amount: number; periods?: PlanPeriod[] }[], past?: { reason: string }) =>
 rmsRequest<{ id: number }>("sales_plans/import", "POST", { year, month, file, rows, ...(past ? { confirm_past: true, reason: past.reason } : {}) });
// The split of the plans of stores by day: a coefficient per day of the month for each store.
export const splitPlan = (year: number, month: number, method: SplitMethod, week: number[] | null, stores: { store_id: string; weights: number[] }[]) =>
 rmsRequest<unknown>("sales_plans/days", "PUT", { year, month, method, ...(week ? { week } : {}), stores });
// The plan of a month from another month by a coefficient: stores — only these (none: all of the base month).
export type GenerateInput = { year: number; month: number; base_year: number; base_month: number; k: number; overrides: Record<string, number>; stores: string[]; days: boolean; file: string };
export const generatePlan = (input: GenerateInput) => rmsRequest<{ id: number; stores: number }>("sales_plans/generate", "POST", input);
// The coefficients of Monday..Sunday from the sales of the network (null: too little history).
export const loadWeekdays = () => rmsRequest<{ weeks: number; coef: number[] | null }>("sales_plans/weekdays");
export const editPlan = (year: number, month: number, storeId: string, amount: number | null) =>
 rmsRequest<unknown>("sales_plans/plan", "PUT", { year, month, store_id: storeId, amount });

// The dashboard widget of a store.
export const loadStoreSales = (storeId: string) => rmsRequest<StoreSales>(`sales/store?${new URLSearchParams({ store_id: storeId })}`);
// The rating of the network since the 1st: with today or the days before today.
export const loadSalesRating = (period: MonthMode) => rmsRequest<SalesRating>(`sales/rating?${new URLSearchParams({ period })}`);
