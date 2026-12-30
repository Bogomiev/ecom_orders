import { describe, expect, it } from "vitest";
import { badgeName, badgeSheets, badgeSvg, code128Path } from "./badge";
import { emptyPerson, hoursText, inState, lastMonth, needsBadge, periodError, personError, personMatches, placeTime, sortBy, storeTitle, thisMonth, typesFor, type Person } from "./model";

const person = (v: Partial<Person>): Person => ({ ...emptyPerson(), type: "seller", id: 1, onec: false, onec_badge: "", badge: "", badge_at: "", printed_at: "", blocked_on: "", places: [], ...v });

describe("executors", () => {
 it("tells who has no badge", () => {
  expect([person({ badge: "7700000001" }), person({ badge: "7700000001", printed_at: "2026-12-01" }), person({ onec: true }), person({ onec: true, badge: "77" }), person({ type: "technician" }), person({ badge: "77", blocked: true })].map(needsBadge)).toEqual([true, false, false, true, false, false]);
 });
 it("filters by the state", () => {
  const now = person({ places: [{ store_id: "s", at: "2026-12-29T10:00", now: true }] }), off = person({ blocked: true });
  expect([inState(now, "now"), inState(now, "on"), inState(off, "on"), inState(off, "off"), inState(off, "all"), inState(person({}), "now")]).toEqual([true, true, false, true, true, false]);
 });
 it("checks a card", () => {
  const ok = { ...emptyPerson(), type: "seller" as const, name: "Иванова Анна", store_id: "s", tab_no: "12" }, others = [person({ id: 2, tab_no: "15", user_id: 9 })];
  expect([personError(ok, others), personError({ ...ok, name: " " }, others), personError({ ...ok, store_id: "" }, others), personError({ ...ok, type: "courier", store_id: "" }, others), personError({ ...ok, tab_no: "15 " }, others), personError({ ...ok, user_id: 9 }, others), personError({ ...ok, user_id: 3, boss_id: 3 }, others)])
   .toEqual(["", "Укажите ФИО", "Выберите базовый магазин", "", "Такой табельный номер уже есть", "Этот пользователь уже связан с другим исполнителем", "Руководитель не может быть самим исполнителем"]);
 });
 it("makes no sellers by hand", () => {
  const types = (p?: Person) => typesFor(p).map(([k]) => k);
  expect(types()).toEqual(["warehouse", "courier", "picker", "technician"]);
  expect([types(person({ type: "courier" })), types(person({ type: "technician" }))]).toEqual([["warehouse", "courier", "picker"], ["technician"]]);
  expect([types(person({})), types(person({ type: "courier", onec: true }))].every(v => v[0] === "seller")).toBe(true);
 });
 it("writes the times and the stores", () => {
  expect(["2026-12-29T10:12", "2026-12-28T18:00", "2026-12-01T09:00"].map(v => placeTime(v, "2026-12-29"))).toEqual(["сегодня 10:12", "вчера 18:00", "01.12.2026 09:00"]);
  expect([storeTitle("10_Арбат"), storeTitle("Склад")]).toEqual(["Арбат", "Склад"]);
 });
 it("draws the badges", () => {
  expect(code128Path("7700000001", 0, 0, 100, 10)).toMatch(/^<path d="M0 0h/);
  expect(code128Path("Бейдж", 0, 0, 100, 10)).toBe("");
  expect(badgeName("Иванова Анна  Петровна")).toBe("Иванова Анна");
  expect(badgeSvg({ store: "Арбат", name: "<b>", code: "" })).toContain("Штрихкод не выпущен");
  expect(badgeSvg({ store: "Арбат", name: "<b>", code: "1" })).toContain("&lt;b&gt;");
  expect(badgeSheets(Array.from({ length: 11 }, () => ({ store: "Арбат", name: "Анна", code: "77" })))).toHaveLength(2);
 });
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
