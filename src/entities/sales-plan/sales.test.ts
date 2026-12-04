import { describe, expect, it } from "vitest";
import { monthStats, type SalesDay, type StoreSales } from "./sales";

const day = (retail: number, ecom: number, plan: number | null): SalesDay => ({ date: "2026-12-10", plan, retail: { sum: retail, count: 1, lines: 1 }, ecom: { sum: ecom, count: 1, lines: 1 }, report: null });
const sales = (patch: Partial<StoreSales>): StoreSales => ({
 now: "19:40", last_receipt: "19:39", pace: 0.84, today: day(207_000, 78_000, 300_000), yesterday: day(0, 0, 300_000),
 month: { day: 10, days: 31, plan: 9_300_000, plan_past: 2_700_000, sum_past: 2_900_000, today: { place: 7, was: 9, total: 61 }, past: { place: 5, was: 5, total: 61 } }, ...patch,
});

describe("month to date", () => {
 it("counts today with the plan of today by the usual pace", () => {
  const m = monthStats(sales({}), "today")!;
  expect(m.sum).toBe(3_185_000);
  expect(m.planToDate).toBeCloseTo(2_952_000);
  expect(m.share).toBeCloseTo(3_185_000 / 2_952_000);
  expect(m.monthShare).toBeCloseTo(3_185_000 / 9_300_000);
  expect([m.last, m.daysLeft, m.left]).toEqual([10, 21, 6_115_000]);
  expect(m.place).toEqual({ place: 7, was: 9, total: 61 });
  expect(m.bar!.mark).toBeCloseTo(2_952_000 / 9_300_000 * 100);
 });
 it("counts the days before today only", () => {
  const m = monthStats(sales({}), "past")!;
  expect([m.sum, m.planToDate, m.last, m.daysLeft]).toEqual([2_900_000, 2_700_000, 9, 22]);
  expect(m.place).toEqual({ place: 5, was: 5, total: 61 });
 });
 it("has no share without a plan and no block for a closed store", () => {
  const m = monthStats(sales({ month: { day: 1, days: 31, plan: null, plan_past: 0, sum_past: 0, today: null, past: null } }), "today")!;
  expect([m.share, m.monthShare, m.left, m.bar, m.place]).toEqual([null, null, null, null, null]);
  expect(monthStats(sales({ month: null }), "today")).toBeNull();
  // No usual pace yet: the plan of today is not counted.
  expect(monthStats(sales({ pace: null }), "today")!.planToDate).toBe(2_700_000);
 });
});
