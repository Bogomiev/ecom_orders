import { describe, expect, it } from "vitest";
import {
 ageLabel, approvalMessage, decisionError, isAuto, isLate, isUnchecked, matchesFilter, returnMatchesFilter, returnFailed, matchesReturnSearch, matchesSearch, minutesSince, queueTone, requestSum,
 revokeWarning, sortRequests, whenLabel, isActionable, isFinished, checkLabel, isHeld, isRevoked, shortWhen, withFound, statusRank, withinDepth, requestDocument, inScope, returnWithinDepth,
 type GoodsRequest, type StoreReturn,
} from "./model";

const row = (patch: Partial<GoodsRequest>): GoodsRequest => ({
 id: 1, store_id: "s", store_code: "001", store_name: "Тверская", product_id: "p1", code: "ЦБ-1", name: "Форель х/к", barcode: "4607001000011", is_weight: false, price: "549.00",
 quantity: 6, produced: "2026-11-10", expires: "2026-12-12", shelf_life: "", comment: "", status: "pending", discount: null,
 created_by: "Соколов", created_at: "2026-12-09T10:00:00", status_by: "Соколов", status_at: "2026-12-09T10:00:00", photos: [],
 kind: "markdown", reason: "Истекает срок", decision: "", checked_by: "", checked_at: "", ...patch,
});
const now = new Date(2026, 11, 9, 14, 30);

describe("goods requests", () => {
 it("tells the markdowns approved automatically and not checked yet", () => {
  // Approved without a rule: simply among the approved ones.
  const plain = row({ status: "approved", status_by: "", discount: 30 });
  expect([isAuto(plain), isUnchecked(plain), matchesFilter(plain, "unchecked"), matchesFilter(plain, "approved"), checkLabel(plain)]).toEqual([true, false, false, true, "без проверки"]);
  const auto = { ...plain, rule: "У-1", review: true };
  expect(isUnchecked(auto) && checkLabel(auto) === "не проверено").toBe(true);
  expect(isUnchecked({ ...auto, review: false })).toBe(false);
  expect(checkLabel({ ...auto, checked_at: "2026-12-09T12:00:00" })).toBe("проверено");
  expect(isUnchecked({ ...auto, checked_at: "2026-12-09T12:00:00" })).toBe(false);
  expect(isAuto(row({ status: "approved", status_by: "Ковалёва" }))).toBe(false);
  expect(isAuto(row({ status: "done", status_by: "" }))).toBe(true);
  expect(matchesFilter(auto, "unchecked") && matchesFilter(auto, "approved") && matchesFilter(auto, "all")).toBe(true);
  expect(matchesFilter(row({}), "approved")).toBe(false);
 });
 it("marks a pending request overdue after 4 hours", () => {
  expect(minutesSince("2026-12-09T10:00:00", now)).toBe(270);
  expect(isLate(row({}), now)).toBe(true);
  expect(isLate(row({ created_at: "2026-12-09T11:00:00" }), now)).toBe(false);
  expect(isLate(row({ status: "approved" }), now)).toBe(false);
 });
 it("formats the waiting time and the moment", () => {
  expect([ageLabel(0), ageLabel(45), ageLabel(60), ageLabel(190), ageLabel(1440 * 2 + 5)]).toEqual(["1 мин", "45 мин", "1 ч", "3 ч 10 мин", "2 дня"]);
  expect(whenLabel("2026-12-09T09:05:00", now)).toBe("сегодня, 09:05");
  expect(whenLabel("2026-12-08T18:00:00", now)).toBe("вчера, 18:00");
  expect(whenLabel("2026-12-01T08:30:00", now)).toBe("01.12, 08:30");
  expect(whenLabel("", now)).toBe("");
 });
 it("sums at the regular price", () => {
  expect(requestSum(row({}))).toBe(3294);
  expect(requestSum(row({ price: "1290.00", quantity: 0.455, is_weight: true }))).toBe(586.95);
  expect(requestSum(row({ price: null }))).toBeNull();
 });
 it("searches and sorts", () => {
  expect(matchesSearch(row({}), "тверск")).toBe(true);
  expect(matchesSearch(row({ id: 4107 }), "4107")).toBe(true);
  expect(matchesSearch(row({}), "икра")).toBe(false);
  const a = row({ id: 1, created_at: "2026-12-09T11:00:00", status_at: "2026-12-09T13:00:00" }), b = row({ id: 2, created_at: "2026-12-09T09:00:00", status_at: "2026-12-09T12:00:00" });
  expect(sortRequests([a, b], "pending").map(v => v.id)).toEqual([2, 1]);
  expect(sortRequests([b, a], "all").map(v => v.id)).toEqual([1, 2]);
 });
 it("checks a decision as RMS does", () => {
  expect(decisionError("markdown", true, 30, "")).toBe("");
  expect(decisionError("markdown", true, null, "")).toBe("Выберите скидку");
  expect(decisionError("return", true, null, "")).toBe("");
  expect(decisionError("writeoff", false, null, " ")).toMatch(/причину/);
  expect(decisionError("writeoff", false, null, "Нет фото")).toBe("");
  expect(decisionError("return", false, null, "x".repeat(1001))).toMatch(/1000/);
  expect(approvalMessage("return", " ")).toMatch(/^Возврат согласован/);
  expect(approvalMessage("markdown", "")).toBe("");
  expect(approvalMessage("writeoff", "Ок")).toBe("Ок");
 });
 it("tells what cancelling the approval does", () => {
  expect(revokeWarning({ kind: "markdown", status_by: "" })).toMatch(/^Отменить автосогласование?.*Скидка снимется.*больше не согласуется/);
  expect(revokeWarning({ kind: "return", status_by: "Ковалёва" })).toBe("Отменить согласование? Заявка вернётся в «На согласовании». Магазин увидит, что заявка снова ждёт решения. Автоматически она больше не согласуется — решите её вручную.");
 });
});

describe("store returns", () => {
 const ret = (patch: Partial<StoreReturn>): StoreReturn => ({ id: "r1", date: "2026-12-10T10:00:00", number: "", status: "NEW", store_id: "s", store_code: "001", store_name: "Первая",
  manager: "Соколов", seller: "Иванова", lines: 1, units: 1, marks: 0, product: "Икра", queue: "pending", attempts: 0, max_attempts: 10, error: "", queued_at: "2026-12-10T10:00:00", ...patch });
 it("puts the returns into the lists of the requests and finds the failed sendings", () => {
  expect(returnMatchesFilter(ret({}), "pending")).toBe(true);
  expect(returnMatchesFilter(ret({ status: "SENT" }), "pending")).toBe(true);
  expect(returnMatchesFilter(ret({ status: "COMPLETED" }), "pending")).toBe(false);
  expect(returnMatchesFilter(ret({ status: "COMPLETED" }), "done")).toBe(true);
  expect(returnMatchesFilter(ret({ status: "PROCESSED" }), "done")).toBe(true);
  expect(returnMatchesFilter(ret({ status: "PROCESSED" }), "pending")).toBe(false);
  expect(returnMatchesFilter(ret({ status: "CANCELLED" }), "done")).toBe(false);
  expect(returnMatchesFilter(ret({}), "approved")).toBe(false);
  expect(returnMatchesFilter(ret({}), "unchecked")).toBe(false);
  expect(returnMatchesFilter(ret({ status: "CANCELLED" }), "all")).toBe(true);
  expect(returnFailed(ret({ queue: "failed", error: "1С недоступна" }))).toBe(true);
  expect(returnFailed(ret({ error: "таймаут" }))).toBe(true);
  expect(returnFailed(ret({ queue: "done", error: "таймаут" }))).toBe(false);
  expect(queueTone(ret({ queue: "failed" }))).toBe("c");
  expect(queueTone(ret({ error: "таймаут" }))).toBe("w");
 });
 it("finds a return by the number of 1C or the store", () => {
  expect(matchesReturnSearch(ret({ number: "00042" }), "0004")).toBe(true);
  expect(matchesReturnSearch(ret({}), "перв")).toBe(true);
  expect(matchesReturnSearch(ret({}), "икра")).toBe(true);
  expect(matchesReturnSearch(ret({}), "вторая")).toBe(false);
 });
});

describe("the list of «Заявки»", () => {
 it("tells what may be acted on and the order of the statuses", () => {
  const auto = row({ status: "approved", status_by: "", rule: "У-1", review: true });
  expect([row({}), auto, row({ status: "rejected" }), row({ status: "done" })].map(isActionable)).toEqual([true, true, false, false]);
  expect([row({ status: "done" }), row({ status: "cancelled" }), row({})].map(isFinished)).toEqual([true, true, false]);
  expect([row({}), auto, { ...auto, checked_at: "2026-12-09T12:00:00" }, row({ status: "rejected" }), row({ status: "done" }), row({ status: "cancelled" })].map(statusRank)).toEqual([0, 1, 2, 3, 4, 5]);
 });
 it("tells a cancelled approval from a stopped automatic one", () => {
  const revoked = row({ manual: true, status_at: "2026-12-09T12:00:00" }), held = row({ manual: true });
  expect([revoked, held, row({}), row({ manual: true, status: "approved" })].map(r => [isRevoked(r), isHeld(r)])).toEqual([[true, false], [false, true], [false, false], [false, false]]);
 });
 it("finds a document by its number with hyphens and without, adds the old ones found to the list", () => {
  const r = row({ kind: "return", status: "done", code: "1", document: "ВП-000918" });
  expect(["вп-000918", "вп000918", "000918", "-", "919"].map(q => matchesSearch(r, q))).toEqual([true, true, true, false, false]);
  const fresh = row({ id: 1, status: "done" }), stale = row({ id: 1 }), old = row({ id: 2 });
  expect(withFound([fresh], [stale, old])).toEqual([fresh, old]);
  const list = [fresh];
  expect(withFound(list, [stale])).toBe(list);
 });
 it("shortens the moments in the tables", () => {
  expect(["2026-12-09T09:05:00", "2026-12-08T18:00:00", "2026-12-01T08:30:00"].map(v => shortWhen(v, now))).toEqual(["09:05", "вчера 18:00", "01.12 08:30"]);
 });
 it("shows the finished requests for the days chosen", () => {
  const done = row({ status: "done", status_at: "2026-12-07T15:00:00" });
  expect(withinDepth(done, 3, now)).toBe(true);
  expect(withinDepth(done, 1, now)).toBe(false);
  expect(withinDepth(row({ status_at: "2026-01-01T00:00:00" }), 1, now)).toBe(true);
  expect(returnWithinDepth({ status: "COMPLETED", date: "2026-12-01T10:00:00" }, 7, now)).toBe(false);
  expect(returnWithinDepth({ status: "PROCESSED", date: "2026-12-01T10:00:00" }, 7, now)).toBe(false);
  expect(returnWithinDepth({ status: "SENT", date: "2026-12-01T10:00:00" }, 1, now)).toBe(true);
 });
 it("groups the returns and the write-offs by their documents", () => {
  expect(requestDocument(row({ kind: "return", status: "done", return_request_id: "rr1", document: "ВП-1" }))).toEqual({ key: "rr:rr1", kind: "return", number: "ВП-1", returnID: "rr1" });
  expect(requestDocument(row({ kind: "writeoff", status: "done", document: "АС-7" }))).toEqual({ key: "wo:s:АС-7", kind: "writeoff", number: "АС-7", returnID: "" });
  expect(requestDocument(row({ kind: "writeoff", status: "done", document: "" }))).toBeNull();
  expect(requestDocument(row({ kind: "return", status: "approved", return_request_id: "rr1" }))).toBeNull();
  expect(requestDocument(row({ kind: "markdown", status: "done" }))).toBeNull();
 });
 it("filters the stores: mine, favourite, of a manager, not assigned", () => {
  const c = { assigned: new Map<string, number | null>([["a", 5], ["b", 6], ["c", null]]), me: 5, favorites: new Set(["b"]) };
  const of = (scope: Parameters<typeof inScope>[1]) => ["a", "b", "c", "d"].filter(s => inScope(s, scope, c));
  expect(of("my")).toEqual(["a", "b"]);
  expect(of("fav")).toEqual(["b"]);
  expect(of("m6")).toEqual(["b"]);
  expect(of("none")).toEqual(["c", "d"]);
  expect(of("all")).toEqual(["a", "b", "c", "d"]);
 });
});
