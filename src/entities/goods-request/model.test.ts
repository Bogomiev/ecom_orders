import { describe, expect, it } from "vitest";
import {
 ageLabel, approvalMessage, decisionError, isAuto, isLate, isUnchecked, matchesFilter, matchesSearch, minutesSince, requestSum, revokeWarning, sortRequests, whenLabel,
 type GoodsRequest,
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
  const auto = row({ status: "approved", status_by: "", discount: 30 });
  expect(isAuto(auto) && isUnchecked(auto)).toBe(true);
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
  expect(revokeWarning({ kind: "return", status_by: "Ковалёва" })).toBe("Отменить согласование? Заявка вернётся в «На согласовании». Магазин увидит, что заявка снова ждёт решения.");
 });
});
