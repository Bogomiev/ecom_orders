import { describe, expect, it } from "vitest";
import { actionText as unitAction, groupStores, judge, mustTell, nextControl, noData, problemBefore, relativeDay, rowState, scannedUnit, sendsRequest, shiftDay, slotName, sortProblems, storeMatches, typedDraft, typedValue, unitState, type Problem, type Reading, type Slot, type TemperatureStore, type TemperatureUnit } from "./model";
import type { EquipmentRequest } from "../equipment-request/model";

const slot = (patch: Partial<Slot> = {}): Slot => ({ state: "ahead", from: "10:00", due: "11:00", at: "", late_minutes: 0, fixed_at: "", employee: "", room: null, fill: false, fix: false, ...patch });
const store = (patch: Partial<TemperatureStore> = {}): TemperatureStore => ({ id: "a", code: "001", name: "Тверская", address: "Москва", region: "Центр", tu: "Белова", format: "dobro", opens: "10:00", closes: "22:00", na: "", morning: slot(), evening: slot(), off: 0, alarm: 0, last: "", ...patch });
const problem = (patch: Partial<Problem> = {}): Problem => ({ off: false, crit: false, value: 5, at: "2026-12-14T10:20:00", since: "2026-12-14T10:20:00", reported: false, stale: false, restarted: false, failed: false, repaired: false, due: "10:50", late: false, ...patch });
const unit = (patch: Partial<TemperatureUnit> = {}): TemperatureUnit => ({ id: 1, store_id: "a", type_id: 1, no: 1, name: "Шкаф", place: "", mode: { set: 2, lo: 0, hi: 4, alarm_lo: -2, alarm_hi: 6, delay: 30 }, problem: null, request: null, readings: [], ...patch });
const now = "2026-12-14T10:30:00";
const request = (patch: Partial<EquipmentRequest> = {}): EquipmentRequest => ({ status: "new", technician: "", contractor: "", visit: "", due: "", late: false, ...patch } as EquipmentRequest);
const actionText = (p: Problem, morning: Slot["state"], q: EquipmentRequest | null = null) => unitAction({ problem: p, request: q }, morning, now);
const reading = (patch: Partial<Reading> = {}): Reading => ({ at: "2026-12-14T10:20:00", slot: "morning", value: 2, state: "ok", reported: false, employee: "Анна", ...patch });
const typed = (raw: string, patch = {}) => ({ raw, minus: false, off: false, told: false, ...patch });

describe("temperature journals of the office", () => {
 it("tells what is done with a unit out of order", () => {
  expect(actionText(problem(), "done")).toEqual(["w", "Контроль в 10:50"]);
  expect(actionText(problem({ due: "" }), "done")).toEqual(["w", "Контроль утром"]);
  expect(actionText(problem({ late: true }), "done")).toEqual(["c", "Контроль просрочен с 10:50"]);
  expect(actionText(problem({ crit: true, restarted: true }), "done")).toEqual(["w", "Перезапущено, контроль в 10:50"]);
  expect(actionText(problem({ crit: true, restarted: true, failed: true, reported: true }), "done")).toEqual(["c", "Перезапуск не помог, заявки нет, управляющему сообщили, контроль в 10:50"]);
  expect(actionText(problem({ off: true, reported: true, due: "" }), "done")).toEqual(["c", "Заявки нет, управляющему сообщили"]);
  expect(actionText(problem({ stale: true }), "open")).toEqual(["w", "Ждём утренний замер"]);
  expect(actionText(problem({ stale: true }), "missed")).toEqual(["c", "Сегодня не измерили"]);
  expect(actionText(problem({ off: true }), "done", request())).toEqual(["c", "Заявка не взята"]);
  expect(actionText(problem({ crit: true, late: true }), "done", request({ status: "work", technician: "Иванов", visit: "2026-12-14T18:00:00" }))).toEqual(["g", "Иванов, сегодня до 18:00"]);
 });
 it("tells the state of a unit on a day", () => {
  expect(unitState(unit(), true)).toEqual(["", "нет замера"]);
  expect(unitState(unit({ readings: [reading()] }), true)).toEqual(["g", "норма"]);
  expect(unitState(unit({ readings: [reading({ state: "crit", value: 7 }), reading({ at: "2026-12-14T10:50:00" })] }), true)).toEqual(["g", "вернулась к норме в 10:50"]);
  expect(unitState(unit({ problem: problem({ stale: true, off: true, since: "2026-12-12T10:00:00" }) }), true)).toEqual(["c", "не работает с 12.12"]);
  expect(unitState(unit({ problem: problem({ due: "" }) }), false)).toEqual(["w", "не в норме"]);
  expect(unitState(unit({ problem: problem({ crit: true }), request: request() }), true)).toEqual(["c", "заявка в техслужбе, контроль в 10:50"]);
  expect(unitState(unit({ problem: problem({ repaired: true }), request: request({ status: "check" }) }), true)).toEqual(["w", "отремонтировано, контроль в 10:50"]);
 });
 it("puts what does not work first, then where the office must step in, then the oldest", () => {
  const list = [unit({ id: 1, problem: problem() }), unit({ id: 2, problem: problem({ late: true }) }), unit({ id: 3, problem: problem({ off: true }) }), unit({ id: 4, problem: problem({ since: "2026-12-13T10:00:00" }) }), unit({ id: 5 })];
  expect(sortProblems(list, new Map([["a", store()]]), now).map(u => u.id)).toEqual([3, 2, 4, 1]);
 });
 it("names the kind of a reading", () => {
  const list = [reading(), reading({ slot: "control", state: "crit" }), reading({ slot: "control" }), reading({ slot: "control" }), reading({ slot: "evening" })];
  expect(list.map((_, i) => slotName(list, i))).toEqual(["утро", "вне графика", "повторный", "вне графика", "вечер"]);
 });
 it("finds and groups the stores", () => {
  const list = [store(), store({ id: "b", code: "002", tu: "Орлов", format: "ikor" }), store({ id: "c", code: "003", region: "", tu: "", format: "" })];
  expect(list.filter(s => storeMatches(s, "центр орл")).map(s => s.id)).toEqual(["b"]);
  expect(groupStores(list, "admin").map(r => [r.label, r.children.map(t => t.label)])).toEqual([["Центр", ["Белова", "Орлов"]], ["Регион не указан", ["Управляющий не назначен"]]]);
  expect(groupStores(list, "format").map(r => [r.label, r.stores.length])).toEqual([["Доброфлот", 1], ["Икорный", 1], ["Формат не указан", 1]]);
 });
 it("knows when there is no data", () => {
  expect(noData(store({ morning: slot({ state: "missed" }) }))).toBe(true);
  expect(noData(store({ morning: slot({ state: "missed" }), evening: slot({ state: "done", at: "2026-12-14T21:10:00" }) }))).toBe(false);
  expect(noData(store({ na: "day_off", evening: slot({ state: "missed" }) }))).toBe(false);
 });
 it("names the days", () => {
  expect([relativeDay("2026-12-14T10:00:00", "2026-12-14"), relativeDay("2026-12-13", "2026-12-14"), relativeDay("2026-12-01", "2026-12-14"), shiftDay("2026-12-31", 1)]).toEqual(["сегодня", "вчера", "01.12", "2027-01-01"]);
 });
});

describe("temperature check of the store", () => {
 it("reads a typed temperature", () => {
  expect([typedValue(typed("2,5")), typedValue(typed("20", { minus: true })), typedValue(typed("-3")), typedValue(typed("−3", { minus: true })), typedValue(typed("")), typedValue(typed("0", { minus: true }))]).toEqual([2.5, -20, -3, -3, null, 0]);
  expect([typedValue(typed("2,55")), typedValue(typed("abc")), typedValue(typed("46")), typedValue(typed("61", { minus: true }))]).toEqual(["bad", "bad", "bad", "bad"]);
 });
 it("judges it by the mode as RMS does", () => {
  const mode = unit().mode;
  expect([-2.1, -2, 0, 4, 4.1, 6].map(v => judge(mode, v))).toEqual(["crit", "warn", "ok", "ok", "warn", "crit"]);
  expect(judge({ ...mode, alarm_lo: null, alarm_hi: null }, 30)).toBe("warn");
 });
 it("asks to tell the manager once", () => {
  expect([mustTell(null, "crit"), mustTell(null, "off"), mustTell(problem({ restarted: true }), "crit"), mustTell(problem({ restarted: true, reported: true }), "crit"), mustTell(problem({ restarted: true }), "crit", true)]).toEqual([false, false, true, false, false]);
  expect([sendsRequest(null, "off", false), sendsRequest(null, "crit", false), sendsRequest(problem({ restarted: true }), "crit", false), sendsRequest(null, "off", true)]).toEqual([true, false, true, false]);
  const u = unit({ problem: problem({ crit: true, restarted: true }) });
  expect(rowState(u, typed("7"))).toMatchObject({ state: "crit", tell: true, ready: false });
  expect(rowState(u, typed("7", { told: true })).ready).toBe(true);
  expect(rowState(u, typed("5"))).toMatchObject({ text: "выше нормы", tone: "w", ready: true });
  expect(rowState(u, typed(""))).toMatchObject({ state: null, ready: false, bad: false });
 });
 it("does not take a correction for a second measurement", () => {
  const u = unit({ problem: problem({ crit: true, restarted: true }), readings: [reading({ state: "crit", value: 7 })] });
  expect(problemBefore(u, "morning", "2026-12-14")).toBeNull();
  expect(problemBefore({ ...u, problem: problem({ since: "2026-12-13T10:00:00", reported: true }) }, "morning", "2026-12-14")).toMatchObject({ reported: true, restarted: false });
  expect(problemBefore({ ...u, readings: [...u.readings, reading({ slot: "evening", state: "crit", value: 8 })] }, "evening", "2026-12-14")).toMatchObject({ restarted: true });
 });
 it("begins the form with the sign of the mode and what was handed in", () => {
  expect(typedDraft(unit({ mode: { set: -20, lo: -22, hi: -18, alarm_lo: null, alarm_hi: -15, delay: 20 } })).minus).toBe(true);
  expect(typedDraft(unit({ problem: problem({ off: true }) })).off).toBe(true);
  expect(typedDraft(unit({ problem: problem({ off: true, repaired: true }) })).off).toBe(false);
  expect(typedDraft(unit(), reading({ value: -1.5, state: "warn", reported: true }))).toEqual({ raw: "1,5", minus: true, off: false, told: true });
 });
 it("reads the label of a unit in either layout", () => {
  expect(["EQ-42", " eq42 ", "УЙ-42", "4601234567890"].map(scannedUnit)).toEqual([42, 42, 42, null]);
 });
 it("tells the next control", () => {
  expect([nextControl("2026-12-14T21:30", "22:00"), nextControl("2026-12-14T21:31", "22:00")]).toEqual(["через 30 минут", "завтра утром"]);
 });
});
