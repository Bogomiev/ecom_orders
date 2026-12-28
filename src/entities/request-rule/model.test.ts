import { describe, expect, it } from "vitest";
import { blockedTexts, checkText, defaultDiscountOf, discountsError, emptyDiscounts, lifeText, newRule, offeredDiscounts, ruleConditions, ruleDecision, ruleError, ruleInForce, ruleInput, type RequestReason, type RequestRule } from "./model";

const reasons: RequestReason[] = [{ id: 1, kind: "markdown", name: "Истекает срок", enabled: true, other: false, requests: 0 }, { id: 2, kind: "markdown", name: "Повреждена упаковка", enabled: true, other: false, requests: 0 }];
const rule = (patch: Partial<RequestRule>): RequestRule => ({ ...newRule("markdown", emptyDiscounts, [1]), id: 1, code: "У-1", hits: 0, undone: 0, used: false, ...patch });

describe("request rules", () => {
 it("tells the conditions and the decision", () => {
  expect(ruleConditions(rule({ life: "item", max_sum: 5000 }))).toEqual(["Уценка уже разрешена правилом товара", "Есть фото", `Сумма не больше ${(5000).toLocaleString("ru-RU")} ₽`]);
  expect([lifeText({ kind: "markdown", life: "days", days: 5 }), lifeText({ kind: "return", life: "days", days: 1 }), lifeText({ kind: "writeoff", life: "item", days: null }), lifeText({ kind: "markdown", life: "", days: null })])
   .toEqual(["До конца срока не больше 5 дней", "До конца срока не меньше 1 дня", "Срок годности истёк", ""]);
  expect([ruleDecision(rule({ discount: 50 })), ruleDecision({ kind: "return", discount: null })]).toEqual(["Уценка −50%", "Возврат, ждёт документа"]);
  expect(checkText({ kind: "reason", ok: true }, rule({ reasons: [1, 2] }), reasons)).toBe("Причина — «Истекает срок» или «Повреждена упаковка»");
  expect(checkText({ kind: "reason", ok: false }, rule({ reasons: [9] }), reasons)).toMatch(/удалена/);
  expect(Object.values(blockedTexts).filter(Boolean)).toHaveLength(6);
 });
 it("takes the rule chosen or the default one of the kind", () => {
  const list = [rule({ id: 1, default: true }), rule({ id: 2, code: "У-2" }), rule({ id: 3, kind: "return", code: "В-1", default: true })];
  expect([ruleInForce("markdown", undefined, list)?.id, ruleInForce("markdown", 2, list)?.id, ruleInForce("markdown", 3, list)?.id, ruleInForce("writeoff", undefined, list)]).toEqual([1, 2, 1, null]);
 });
 it("sends a rule without what its kind has not, the first one as the default", () => {
  const v = ruleInput({ ...rule({ life: "item", days: 7 }) }, []);
  expect(v).toEqual({ kind: "markdown", enabled: true, default: true, reasons: [1], life: "item", days: null, photo: true, max_sum: null, discount: 30, review: true, delay: 15 });
  expect(ruleInput(rule({ kind: "return" }), [rule({ id: 5, kind: "return", default: true })])).toMatchObject({ discount: null, default: false });
  expect([ruleError(rule({ reasons: [] })), ruleError(rule({ life: "days", days: null })), ruleError(rule({ max_sum: 0 })), ruleError(rule({ discount: null }))].every(Boolean)).toBe(true);
  expect(ruleError(rule({}))).toBe("");
 });
 it("offers the discounts in use and checks them", () => {
  expect(offeredDiscounts(emptyDiscounts).map(v => v.percent)).toEqual([20, 30, 50, 70]);
  expect(offeredDiscounts(emptyDiscounts, 80).map(v => v.percent)).toEqual([20, 30, 50, 70, 80]);
  expect(defaultDiscountOf(emptyDiscounts)).toBe(30);
  const change = (i: number, patch: object) => ({ ...emptyDiscounts, list: emptyDiscounts.list.map((v, k) => k === i ? { ...v, ...patch } : v) });
  expect(discountsError(emptyDiscounts)).toBe("");
  expect([change(0, { percent: 30 }), change(0, { name: " " }), change(1, { on: false }), change(2, { percent: 0 })].map(d => discountsError(d) !== "")).toEqual([true, true, true, true]);
 });
});
