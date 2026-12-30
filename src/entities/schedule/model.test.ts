import { describe, expect, it } from "vitest";
import { exportRows, staffHtml, staffText, t13Html } from "./forms";
import { applyShifts, change, crewOf, editError, factOf, factText, gapsOf, hoursRu, indexOf, monthEnd, paidHours, periodDays, planOf, shiftMonth, staffError, storeSheet, timesheetDay, weekStart, weekTitle, type Schedule, type ScheduleStaff, type Shift } from "./model";

const store = (id: string) => ({ id, code: id, name: `Магазин ${id}`, address: "", tu: "", owner: "", legal_entity: "ООО <Ромашка>", hours: Array.from({ length: 7 }, (): [string, string] => ["10:00", "22:00"]), special_days: [{ day: "2026-12-25", open: false, opens: "", closes: "", reason: "" }] });
const man = (v: Partial<ScheduleStaff>): ScheduleStaff => ({ id: 1, name: "Иванова Анна", post: "", phone: "", tab_no: "", store_id: "a", rule: "c", rule_from: "2026-12-14", shift_from: "", shift_to: "", blocked_on: "", barcode: "", created: "2026-12-01", ...v });
const data = (v: Partial<Schedule>): Schedule => ({ now: "2026-12-20T12:00", from: "2026-12-01", to: "2026-12-31", stores: [store("a"), store("b")], people: [man({})], shifts: [], marks: [], days: [], exports: [], ...v });
const mark = (day: string, v: object = {}) => ({ executor_id: 1, day, store_id: "a", in: "09:55", out: "22:03", auto: false, last: "21:58", ...v });
const shift = (day: string, store_id: string, absence: Shift["absence"] = ""): Shift => ({ executor_id: 1, day, store_id, absence });

describe("the days", () => {
 it("counts the weeks and the months", () => {
  expect([weekStart("2026-12-20"), weekStart("2026-12-14"), weekTitle("2026-12-14"), weekTitle("2026-12-28"), shiftMonth("2026-12", 1), shiftMonth("2026-01", -1), monthEnd("2028-02")]).toEqual(["2026-12-14", "2026-12-14", "14–20 декабря", "28 декабря – 3 января", "2027-01", "2025-12", "2028-02-29"]);
  expect([periodDays("2026-12", 1).length, periodDays("2026-12", 2).length, periodDays("2026-11", 0).length]).toEqual([15, 16, 30]);
 });
});

describe("the plan", () => {
 const at = (v: Partial<Schedule>, days: string[]) => { const ix = indexOf(data(v)); return days.map(d => planOf(ix, ix.data.people[0], d).at); };
 it("follows the rules", () => {
  expect(at({}, ["2026-12-13", "2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18"])).toEqual(["", "a", "a", "", "", "a"]);
  expect(at({ people: [man({ rule: "wd" })] }, ["2026-12-18", "2026-12-19", "2026-12-21"])).toEqual(["a", "", "a"]);
  expect(at({ people: [man({ rule: "man", rule_from: "" })] }, ["2026-12-14"])).toEqual([""]);
 });
 it("has no shift on a closed day and after the seller left", () => {
  expect(at({ people: [man({ rule: "wd", blocked_on: "2026-12-30" })] }, ["2026-12-24", "2026-12-25", "2026-12-29", "2026-12-30"])).toEqual(["a", "", "a", ""]);
 });
 it("puts the days changed by hand over the rule", () => {
  const ix = indexOf(data({ shifts: [shift("2026-12-14", ""), shift("2026-12-16", "b"), shift("2026-12-15", "", "sick")] })), p = ix.data.people[0];
  expect(["2026-12-14", "2026-12-16", "2026-12-15"].map(d => planOf(ix, p, d))).toEqual([{ at: "", absence: "" }, { at: "b", absence: "" }, { at: "", absence: "sick" }]);
  expect(change(ix, p, "2026-12-14", { at: "a", absence: "" })).toEqual({ executor_id: 1, day: "2026-12-14", store_id: "a", absence: "", rule: true });
  expect(change(ix, p, "2026-12-14", { at: "b", absence: "" }).rule).toBeUndefined();
  expect(applyShifts(ix.data, [{ ...shift("2026-12-14", "a"), rule: true }, shift("2026-12-16", "a")]).shifts).toEqual([shift("2026-12-15", "", "sick"), shift("2026-12-16", "a")]);
 });
 it("finds the guests and the days without anybody", () => {
  const ix = indexOf(data({ shifts: [shift("2026-12-16", "b")] })), days = ["2026-12-15", "2026-12-16", "2026-12-25"];
  expect(crewOf(ix, "b", days).map(c => [c.p.id, c.guest])).toEqual([[1, true]]);
  expect([gapsOf(ix, "b", days), gapsOf(ix, "a", days)]).toEqual([["2026-12-15"], ["2026-12-16"]]);
 });
});

describe("the fact", () => {
 it("tells late, absent and extra", () => {
  const ix = indexOf(data({ marks: [mark("2026-12-14"), mark("2026-12-15", { in: "10:20" }), mark("2026-12-16")] })), p = ix.data.people[0];
  expect(["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-21"].map(d => factOf(ix, p, d)?.k ?? null)).toEqual(["ok", "late", "extra", null, "no", null]);
  expect(factText(factOf(ix, p, "2026-12-15"))).toBe("опоздание 20 мин · отметка 10:20");
 });
 it("waits for the shift of today", () => {
  const at = (now: string) => { const ix = indexOf(data({ now })); return factOf(ix, ix.data.people[0], "2026-12-18")?.k; };
  expect([at("2026-12-18T09:00"), at("2026-12-18T10:30")]).toEqual(["wait", "no"]);
 });
});

describe("the timesheet", () => {
 const day = (d: string, v: Partial<Schedule>) => { const ix = indexOf(data(v)), t = timesheetDay(ix, ix.data.people[0], d); return [t.code, t.hours, t.flag.split(":")[0]]; };
 it("counts the hours without the lunch", () => {
  expect([paidHours(720), paidHours(360), paidHours(361), paidHours(0)]).toEqual([11, 6, 5, 0]);
  expect(hoursRu(10.5)).toBe("10,5");
 });
 it("makes a day of the marks", () => {
  expect(day("2026-12-14", { marks: [mark("2026-12-14")] })).toEqual(["Я", 11, ""]);
  expect(day("2026-12-14", { marks: [mark("2026-12-14", { in: "11:00" })] })).toEqual(["Я", 10, ""]);
  expect(day("2026-12-14", { marks: [mark("2026-12-14", { out: "20:00" })] })).toEqual(["Я", 9, ""]);
  expect(day("2026-12-14", {})).toEqual(["НН", 0, "Невыход"]);
  expect(day("2026-12-16", {})).toEqual(["В", 0, ""]);
  expect(day("2026-12-20", {})).toEqual(["", 0, ""]);
  expect(day("2026-12-14", { shifts: [shift("2026-12-14", "", "vacation")] })).toEqual(["ОТ", 0, ""]);
  expect(day("2026-12-14", { shifts: [shift("2026-12-14", "", "vacation")], marks: [mark("2026-12-14")] })).toEqual(["ОТ", 0, "Есть отметки, хотя стоит отпуск"]);
 });
 it("takes the end of the shift for a seller who went out by itself", () => {
  expect(day("2026-12-14", { marks: [mark("2026-12-14", { out: "23:30", auto: true, last: "21:40" })] })).toEqual(["Я", 11, ""]);
  expect(day("2026-12-14", { marks: [mark("2026-12-14", { out: "23:30", auto: true, last: "15:00" })] })).toEqual(["Я", 11, "Нет отметки ухода"]);
 });
 it("counts a day without a shift by the marks", () => {
  expect(day("2026-12-16", { marks: [mark("2026-12-16", { in: "12:00", out: "18:00" })] })).toEqual(["Я", 6, ""]);
  expect(day("2026-12-16", { marks: [mark("2026-12-16", { in: "12:00", out: "", last: "17:00" })] })).toEqual(["Я", 5, "Нет отметки ухода"]);
  expect(day("2026-12-16", { marks: [mark("2026-12-16", { in: "", out: "", last: "17:00" })] })).toEqual(["Я", 0, "Нет отметки прихода"]);
 });
 it("joins a day in two stores", () => {
  expect(day("2026-12-16", { marks: [mark("2026-12-16", { store_id: "b", in: "15:00", out: "21:00", last: "20:50" }), mark("2026-12-16", { in: "10:00", out: "14:00", last: "13:50" })] })).toEqual(["Я", 10, ""]);
 });
 it("takes the correction and keeps what was", () => {
  const ix = indexOf(data({ days: [{ executor_id: 1, day: "2026-12-14", code: "Б", hours: 0, comment: "справка", user: "", at: "" }] })), t = timesheetDay(ix, ix.data.people[0], "2026-12-14");
  expect([t.code, t.flag, t.comment, t.auto]).toEqual(["Б", "", "справка", { code: "НН", hours: 0 }]);
 });
 it("is empty before the seller came", () => {
  expect(day("2026-12-03", { people: [man({ created: "2026-12-05" })] })).toEqual(["", 0, ""]);
 });
 it("goes through the states of a store", () => {
  const days = periodDays("2026-12", 1), state = (v: Partial<Schedule>) => { const ix = indexOf(data(v)); return storeSheet(ix, ix.data.stores[0], days); };
  const worked = [mark("2026-12-14"), mark("2026-12-15")];
  expect([state({ now: "2026-12-15T10:00" }).state, state({}).state, state({}).flags]).toEqual(["open", "chk", 2]);
  const ready = state({ marks: worked }), sent = { store_id: "a", from: "2026-12-01", to: "2026-12-15", sig: ready.sig, user: "", at: "2026-12-16T10:00" };
  expect([ready.state, ready.hours, ready.plan, ready.days]).toEqual(["ready", 22, 22, 2]);
  expect([state({ marks: worked, exports: [sent] }).state, state({ marks: worked, exports: [{ ...sent, sig: "x" }] }).state]).toEqual(["sent", "chg"]);
 });
 it("checks the forms", () => {
  expect([editError("Я", 0, ""), editError("НН", 0, " "), editError("НН", 0, "уточняю"), editError("В", 0, "")]).toEqual(["Укажите часы: от 0,5 до 24", "Для кода НН напишите, почему причина не выяснена", "", ""]);
  const v = { name: "Иванова Анна", store_id: "a", post: "", phone: "", rule: "c" as const, rule_from: "2026-12-14", shift_from: "", shift_to: "" };
  expect([staffError(v, true), staffError({ ...v, name: "Анна" }, true), staffError({ ...v, name: "" }, false), staffError({ ...v, rule_from: "" }, true), staffError({ ...v, shift_from: "10:00" }, true), staffError({ ...v, shift_from: "10:00", shift_to: "09:00" }, true)])
   .toEqual(["", "Укажите фамилию и имя", "", "Укажите первую смену", "Укажите начало и конец смены", "Смена должна заканчиваться позже, чем начинается"]);
 });
});

describe("the papers", () => {
 const ix = indexOf(data({ marks: [mark("2026-12-14")], shifts: [shift("2026-12-15", "", "sick")] })), p = ix.data.people[0];
 it("writes the schedule of a seller", () => {
  const text = staffText(ix, p, "2026-12");
  expect(text).toContain("14 пн  Магазин a, 10:00–22:00 — отметка 09:55");
  expect(text).toContain("15 вт  Больничный");
  expect(staffHtml(ix, p, "2026-12")).toContain("График на декабрь 2026");
 });
 it("makes the form and the file", () => {
  const html = t13Html(ix, ix.data.stores[0], "2026-12", 1);
  expect(html).toContain("ООО &lt;Ромашка&gt;");
  expect(html).toContain("<td>01.12.2026</td><td>15.12.2026</td>");
  const days = periodDays("2026-12", 1), rows = exportRows([storeSheet(ix, ix.data.stores[0], days)], days);
  expect(rows[1]).toHaveLength(5 + 15 + 3 + 6 + 1);
  expect(rows[2].slice(18, 23)).toEqual([11, "Б", 1, 11, 11]);
 });
});
