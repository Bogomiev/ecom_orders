import { describe, expect, it } from "vitest";
import { hoursText, lastMonth, periodError, personMatches, sortBy, thisMonth } from "./model";

describe("executors", () => {
 it("offers the periods", () => {
  expect([thisMonth("2026-12-25"), lastMonth("2026-12-25"), lastMonth("2027-01-05")]).toEqual([{ from: "2026-12-01", to: "2026-12-25" }, { from: "2026-11-01", to: "2026-11-30" }, { from: "2026-12-01", to: "2026-12-31" }]);
 });
 it("checks the period", () => {
  expect([periodError({ from: "2026-12-01", to: "2026-12-25" }), periodError({ from: "", to: "2026-12-25" }), periodError({ from: "2026-12-26", to: "2026-12-25" }), periodError({ from: "2025-01-01", to: "2026-12-25" })]).toEqual(["", "Укажите период", "Начало позже конца", "Период — не больше года"]);
 });
 it("tells the time in work", () => {
  expect([null, .01, .75, 6.6, 24, 53].map(hoursText)).toEqual(["—", "1 мин", "45 мин", "7 ч", "1 дн", "2 дн 5 ч"]);
 });
 it("finds and sorts the people", () => {
  const list = [{ name: "Борис", hours: null }, { name: "Анна", hours: 3 }, { name: "Вера", hours: 9 }];
  expect(sortBy(list, "hours", false).map(v => v.name)).toEqual(["Вера", "Анна", "Борис"]);
  expect(sortBy(list, "hours", true).map(v => v.name)).toEqual(["Анна", "Вера", "Борис"]);
  expect(sortBy(list, "name", false).map(v => v.name)).toEqual(["Анна", "Борис", "Вера"]);
  expect([personMatches("Иванова Анна Тверская", "анна твер"), personMatches("Иванова Анна", "пётр")]).toEqual([true, false]);
 });
});
