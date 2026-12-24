import { describe, expect, it } from "vitest";
import {
 addMonths, byDue, canEdit, canFill, codeOf, dayRange, deliverText, draftLines, findRequests, isLate, leaving, matches, monthList, mustAct, needOf, needRest,
 numberQuery, pickRows, positions, quantity, refusal, S, stateText, topOf, withMark, type SupplyCatalog, type SupplyItem, type SupplyLine, type SupplyRequest,
} from "./model";

const item = (id: number, more: Partial<SupplyItem> = {}): SupplyItem => ({ id, category_id: 1, name: `Позиция ${id}`, unit: "шт", pack: 1, max: 0, note: "", rest_required: false, active: true, kit: 0, photo: "", used: false, ...more });
const line = (item_id: number, ordered: number, more: Partial<SupplyLine> = {}): SupplyLine => ({ item_id, ordered, to_ship: ordered, shipped: null, received: null, picked: false, needed: null, rest: null, ...more });
const request = (more: Partial<SupplyRequest> = {}): SupplyRequest => ({
 id: 1001, store_id: "s", store: "Калуга, Кирова 1", group_id: 1, group: "Калуга", kind: "", status: S.new, from: "2026-12-14", to: "2026-12-18", deliver: "2026-12-25", extended: "", reason: "", comment: "",
 dates: ["2026-12-14", "", "", "", ""], picked_by: "", picked_at: "", gone: false, positions: 0, fixed: 0, short: 0, pick_total: 0, pick_done: 0, ...more,
});
const catalog: SupplyCatalog = { categories: [{ id: 1, name: "Канцелярия", icon: "pen" }], items: [item(1), item(2, { rest_required: true }), item(3)] };

describe("the dates", () => {
 it("keeps the last day of a shorter month and crosses a year", () => {
  expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
  expect(addMonths("2026-12-15", 1)).toBe("2027-01-15");
  expect(monthList("2026-11", "2027-01-03")).toEqual(["2026-11", "2026-12", "2027-01"]);
  expect(monthList("", "2026-12-23")).toEqual(["2026-12"]);
 });
 it("writes a range briefly", () => {
  expect([dayRange("2026-12-14", "2026-12-18"), dayRange("2026-11-30", "2026-12-04"), dayRange("2026-12-14", "2026-12-14")]).toEqual(["14–18.12", "30.11–04.12", "14.12"]);
  expect(deliverText({ deliver: "" })).toBe("с ближайшей поставкой");
 });
});

describe("the quantity", () => {
 it("rounds up to whole packs within the limit", () => {
  expect(quantity({ pack: 12, max: 30 }, 13)).toBe(24);
  expect(quantity({ pack: 12, max: 30 }, 100)).toBe(24);
  expect(quantity({ pack: 12, max: 30 }, 100, true)).toBe(108);
  expect(quantity({ pack: 1, max: 0 }, Number.NaN)).toBe(0);
  expect(topOf({ pack: 5, max: 0 })).toBe(1_000_000);
 });
});

describe("the term", () => {
 it("lets the store fill and correct till the last day, the extension included", () => {
  expect(canFill(request(), "2026-12-18")).toBe(true);
  expect(canFill(request(), "2026-12-19")).toBe(false);
  expect(canFill(request({ extended: "2026-12-21" }), "2026-12-21")).toBe(true);
  expect(canEdit(request({ status: S.submitted }), "2026-12-18")).toBe(true);
  expect(canEdit(request({ status: S.picking }), "2026-12-18")).toBe(false);
 });
 it("is late after the delivery, never without its date", () => {
  expect(isLate(request({ status: S.picking }), "2026-12-26")).toBe(true);
  expect(isLate(request({ status: S.picking, deliver: "" }), "2027-12-26")).toBe(false);
  expect(isLate(request({ status: S.received }), "2026-12-26")).toBe(false);
  expect(isLate(request({ gone: true }), "2026-12-26")).toBe(false);
 });
 it("puts the soonest first, one without a date by the end of its window", () => {
  const list = [request({ id: 1 }), request({ id: 2, deliver: "" }), request({ id: 3, deliver: "2026-12-20" })];
  expect(list.toSorted(byDue).map(r => r.id)).toEqual([2, 3, 1]);
 });
});

describe("the store", () => {
 it("tells what is with the request", () => {
  expect(stateText(request(), "2026-12-15")).toBe("Заполните заявку до 18.12");
  expect(stateText(request({ reason: "много" }), "2026-12-15")).toBe("Исправьте заявку до 18.12");
  expect(stateText(request(), "2026-12-19")).toBe("Не оформлена, приём закрыт 18.12");
  expect(stateText(request({ status: S.submitted, deliver: "" }), "2026-12-15")).toBe("Оформлена, привезут с ближайшей поставкой");
  expect(stateText(request({ status: S.received, short: 2, dates: ["", "", "", "", "2026-12-24"] }), "2026-12-25")).toBe("Получена 24.12, недостача: 2 позиции");
  expect([mustAct(request(), "2026-12-15"), mustAct(request({ status: S.shipped }), "2026-12-25"), mustAct(request({ status: S.picking }), "2026-12-15")]).toEqual([true, true, false]);
 });
 it("asks for the required rests, not of a new store", () => {
  const draft = { 1: { ordered: 2, rest: null }, 2: { ordered: 1, rest: null }, 3: { ordered: 0, rest: null } };
  expect(needRest(draft, catalog, "").map(i => i.id)).toEqual([2]);
  expect(needRest({ 2: { ordered: 1, rest: 0 } }, catalog, "")).toEqual([]);
  expect(needRest(draft, catalog, "new")).toEqual([]);
  expect(draftLines(draft).map(l => l.item_id)).toEqual([1, 2]);
 });
});

describe("the picking", () => {
 const r = request({ status: S.submitted, lines: [line(1, 10), line(2, 4, { to_ship: 0 }), line(3, 2)] });
 it("leaves out what the office put to zero, keeps what the picker did not find", () => {
  expect(pickRows(r, catalog).map(v => v.item.id)).toEqual([1, 3]);
  expect(pickRows(withMark(r, 1, true, 0), catalog).map(v => v.item.id)).toEqual([1, 3]);
 });
 it("marks and takes the mark off with the needed quantity back", () => {
  const less = withMark(r, 1, true, 7), again = withMark(less, 1, true, 8), off = withMark(again, 1, false, 0);
  expect(less.status).toBe(S.picking);
  expect([leaving(less.lines![0]), needOf(less.lines![0])]).toEqual([7, 10]);
  expect([leaving(again.lines![0]), needOf(again.lines![0])]).toEqual([8, 10]);
  expect(off.lines![0]).toMatchObject({ picked: false, shipped: 10, needed: null });
  expect(needOf(off.lines![0])).toBe(10);
  expect(r.lines![0].picked).toBe(false);
 });
 it("finds by a scan, a number and a store", () => {
  expect(codeOf(r)).toBe("00001001");
  expect([numberQuery("00001001"), numberQuery("К-1001"), numberQuery("1001"), numberQuery("Кирова 1a"), numberQuery("")]).toEqual(["1001", "1001", "1001", "", ""]);
  const list = [r, request({ id: 1002, store: "Тула, Мира 5" })];
  expect(findRequests(list, "мира").map(v => v.id)).toEqual([1002]);
  expect(findRequests(list, "00001001").map(v => v.id)).toEqual([1001]);
  expect(findRequests(list, " ")).toHaveLength(2);
  expect([matches(r, "k-1001"), matches(r, "калуга"), matches(r, "тула")]).toEqual([true, true, false]);
 });
 it("tells why a scanned request does not open", () => {
  expect(refusal(7, null)).toBe("Заявка с номером 7 не найдена");
  expect(refusal(7, S.new)).toBe("К-7: магазин ещё не оформил заявку");
  expect(refusal(7, S.received)).toBe("К-7 уже получена магазином");
 });
});

it("declines the positions", () => expect([1, 2, 5, 11, 21].map(positions)).toEqual(["1 позиция", "2 позиции", "5 позиций", "11 позиций", "21 позиция"]));
