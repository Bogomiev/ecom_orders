import { describe, expect, it } from "vitest";
import { monthClosed, type PlanStore } from "./model";
import { coefficientRows, dayOf, dayPlanRows, distribute, generatedAmount, generatedLabel, holidayWeights, parseCoefficients, weekWeights, weekdayOf } from "./split";

const stores: PlanStore[] = [
 { id: "a", code: "10001", name: "01_Рогожский рынок (СИД)" },
 { id: "b", code: "10056", name: "56_Астраханский пер. (СИД)" },
];

describe("plans by day", () => {
 it("tells the closed months", () => {
  expect([monthClosed(2026, 11, "2026-12-01"), monthClosed(2026, 12, "2026-12-01"), monthClosed(2027, 1, "2026-12-01"), monthClosed(2025, 12, "2026-01-15"), monthClosed(2026, 1, "")]).toEqual([true, false, false, true, false]);
 });
 it("spreads a plan over the days in whole rubles", () => {
  expect(distribute(1000, [1, 1, 1])).toEqual([334, 333, 333]);
  expect(distribute(1001, [1, 2, 0])).toEqual([333, 668, 0]);
  expect(distribute(500, [0, 0])).toEqual([0, 0]);
 });
 it("weighs the days by the days of the week and the holidays", () => {
  // December 2026 starts on a Tuesday.
  expect(weekdayOf(2026, 12, 1)).toBe(1);
  const week = [1, 1, 1, 1, 1, 2, 2], w = weekWeights(week, 2026, 12);
  expect([w.length, w[0], w[4], w[5]]).toEqual([31, 1, 2, 2]);
  const h = holidayWeights(week, 2026, 12);
  // The 31st is a Thursday before the New Year: ×1,7.
  expect([h[0], h[30], h[29]]).toEqual([1, 1.7, 1.4]);
 });
 it("reads the days of a file", () => {
  expect([dayOf(5, 31), dayOf("05.12", 31), dayOf("пт 05.12.2026", 31), dayOf(46361, 31), dayOf("32", 31), dayOf("итого", 31)]).toEqual([5, 5, 5, 5, 0, 0]);
 });
 it("reads the coefficients of stores × days", () => {
  const head = ["Код", "Магазин", ...Array.from({ length: 28 }, (_, d) => d + 1)];
  const sheet = [["Коэффициенты"], head, ["10001", "Рогожский", ...Array<number>(28).fill(1.2)], ["", "Вся сеть", ...Array<number>(28).fill(0.9)], ["999", "Нет такого", ...Array<number>(28).fill(1)]];
  const r = parseCoefficients(sheet, stores, 2027, 2);
  expect(r.kind).toBe("matrix");
  expect(r.byStore?.get("a")?.[0]).toBe(1.2);
  expect(r.all?.[27]).toBe(0.9);
  expect(r.unknown).toEqual(["999 · Нет такого"]);
 });
 it("reads a list of days or days of the week", () => {
  const days = parseCoefficients(Array.from({ length: 20 }, (_, d) => [d + 1, "1,5"]), stores, 2027, 2);
  expect([days.kind, days.all?.[0], days.all?.[27]]).toEqual(["days", 1.5, 1]);
  const week = parseCoefficients([["Пн", 1], ["Вт", 1], ["Ср", 1], ["Чт", 1], ["Пт", 1.2], ["Сб", 1.5], ["Вс", 1.3]], stores, 2027, 2);
  // February 1st 2027 is a Monday, the 6th a Saturday.
  expect([week.kind, week.all?.[0], week.all?.[5]]).toEqual(["week", 1, 1.5]);
  expect(parseCoefficients([["что-то"]], stores, 2027, 2).kind).toBe("");
 });
 it("writes the template and the plans by day", () => {
  const t = coefficientRows(stores, 2027, 2, [1, 1, 1, 1, 1, 1, 1]);
  expect([t.length, t[0][2], t[1][0], t[1].length]).toEqual([3, "01 пн", "10001", 30]);
  const d = dayPlanRows(2027, 2, [{ store: stores[0], amount: 2800, method: "even", plan: Array<number>(28).fill(100) }]);
  expect([d[0][4], d[1][3], d[1][4]]).toEqual(["Пн 01.02", "Равномерно", 100]);
 });
 it("forms a plan from another month", () => {
  expect([generatedAmount(3_100_000, 1.05), generatedAmount(1499, 1)]).toEqual([3_255_000, 1000]);
  expect(generatedLabel(2026, 11, 1.05)).toBe("Сформирован от ноября 2026 ×1,05");
 });
});
