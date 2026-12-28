import { describe, expect, it } from "vitest";
import { actionBlock, changedParts, changedRule, changeWarnings, classOf, classRange, earliestOf, effectiveRule, groupIndex, isLateTask, leftOf, lotErrors, markdownDue, markdownPercent, markdownText, recommend, returnText, ruleWarnings, schemeName, shelfLifeTree, stepsError, taskState, toneOf, unsetParts, writeoffText,
 type ShelfLifeClass, type ShelfLifeGroup, type ShelfLifeProduct, type ShelfLifeRule, type ShelfLifeTaskItem, type ShelfLifeTaskRow } from "./model";

const classes: ShelfLifeClass[] = [{ name: "Ультракороткий", days: 5, on: true }, { name: "Короткий", days: 15, on: true }, { name: "Средний", days: 60, on: false }, { name: "Длительный", days: 180, on: true }, { name: "Сверхдлительный", on: true }];
const item = (patch: Partial<ShelfLifeTaskItem>): ShelfLifeTaskItem => ({
 product_id: "p", code: "1", name: "Икра", is_weight: false, marked: false, barcode: "", storage_group: "Икра", stock: 6, sales_week: 3, price: 1490, shelf_life: 90,
 return: { mode: "approve", days: 10 }, markdown: { mode: "auto", scheme: 1, days: 14 }, steps: [{ percent: 20 }, { days: 5, percent: 40 }], source: "rule", last: null, lots: [], checked_at: "", requests: [], ...patch,
});

describe("shelf life", () => {
 it("takes every part of the rules from the nearest place it is set", () => {
  const groups: ShelfLifeGroup[] = [
   { id: "root", parent_id: null, code: "", name: "Рыба", level: 0, rule: { task: { mode: "always" }, return: { mode: "none" } } },
   { id: "sub", parent_id: "root", code: "", name: "Икра", level: 1, rule: { return: { mode: "approve", days: 10 } } },
  ];
  const r = effectiveRule({ task: { mode: "left", days: 7 } }, "sub", groupIndex(groups));
  expect(r.rule).toEqual({ task: { mode: "left", days: 7 }, return: { mode: "approve", days: 10 } });
  expect(r.from).toEqual({ task: "own", return: "Икра" });
  expect(effectiveRule({}, null, groupIndex(groups)).rule).toEqual({});
  // The parts set nowhere: neither by the product nor by the groups above it.
  expect(unsetParts({ rule: { accept: { mode: "pct", value: 70 } }, parent_id: "sub" }, groupIndex(groups))).toEqual(["markdown", "writeoff"]);
  expect(unsetParts({ rule: {}, parent_id: null }, groupIndex(groups)).length).toBe(5);
  expect(shelfLifeTree(groups).children.get("root")?.map(g => g.id)).toEqual(["sub"]);
 });
 it("classifies a shelf life, a class not on giving its range to the next", () => {
  expect([3, 10, 40, 100, 400].map(d => classOf(d, classes))).toEqual([0, 1, 3, 3, 4]);
  expect([0, 1, 2, 3, 4].map(i => classRange(i, classes))).toEqual(["до 5 дн.", "6–15 дн.", "не используется", "16–180 дн.", "больше 180 дн."]);
 });
 it("tells the approval with the rule chosen here", () => {
  const codes = new Map([[2, "У-2"]]);
  expect(markdownText({ mode: "auto", days: 5, rule: 2 }, [], codes)).toBe("согл. автоматически, за 5 дн. · правило У-2");
  expect(markdownText({ mode: "auto", days: 5 }, [], codes)).toBe("согл. автоматически, за 5 дн.");
  expect(returnText({ mode: "approve", days: 30, rule: 2 }, codes)).toBe("по согласованию, за 30 дн.");
  // A write-off saved before the mode was asked is approved by the office.
  expect(writeoffText({ utilization: "store", result: "store", compensation: 0 })).toBe("по согласованию · утилизирует магазин · финрез магазина");
 });
 it("names and checks the schemes", () => {
  expect(schemeName({ steps: [{ percent: 15 }, { days: 14, percent: 25 }] })).toBe("15% → 25%");
  expect(stepsError([{ percent: 20 }, { days: 10, percent: 30 }])).toBe("");
  expect(stepsError([{ percent: 30 }, { days: 10, percent: 20 }])).not.toBe("");
  expect(stepsError([{ percent: 10 }, { days: 5, percent: 20 }, { days: 7, percent: 30 }])).not.toBe("");
 });
 it("gives the markdown of the rule by the days left", () => {
  const it0 = item({});
  expect([20, 14, 6, 5, 0, -1].map(d => markdownPercent(it0.markdown, it0.steps, d))).toEqual([null, 20, 20, 40, 40, null]);
  expect(markdownPercent({ mode: "none" }, it0.steps, 3)).toBeNull();
 });
 it("recommends and blocks the actions by the rules", () => {
  const it0 = item({});
  expect(recommend(it0, 0, 2).action).toBe("writeoff");
  expect(recommend(it0, 6, 2)).toEqual({ action: "markdown", text: "уценка 20%" });
  expect(recommend(it0, 40, 20).action).toBe("return");
  // A rule without a scheme: the markdown is recommended, its discount is given by the approval.
  expect(recommend(item({ markdown: { mode: "auto", days: 14 }, steps: [] }), 6, 2)).toEqual({ action: "markdown", text: "уценка" });
  expect([15, 14, 0, -1].map(left => markdownDue({ mode: "auto", days: 14 }, left))).toEqual([false, true, true, false]);
  expect(markdownDue({ mode: "none" }, 0)).toBe(false);
  expect(recommend(it0, 40, 5).action).toBeNull();
  expect(actionBlock(it0, "markdown", -1)).toMatch(/просрочен/);
  expect(actionBlock(it0, "return", 5)).toMatch(/не позднее/);
  expect(actionBlock(item({ return: null }), "return", 50)).toMatch(/не принимает/);
  expect(actionBlock(it0, "writeoff", 50)).toBe("");
 });
 it("counts the days left and the tone", () => {
  expect(leftOf("2026-11-12", "2026-11-01", 15)).toBe(4);
  expect([-2, 0, 3, 10, 30].map(toneOf)).toEqual(["exp", "exp", "crit", "warn", "ok"]);
 });
 it("finds the earliest date on sale", () => {
  expect(earliestOf(item({ last: { date: "2026-11-05", produced: "2026-08-15", quantity: 2 } }))).toEqual({ produced: "2026-08-15", quantity: 2 });
  expect(earliestOf(item({ checked_at: "2026-11-12T09:00", lots: [{ produced: "2026-08-15", quantity: 2, action: "writeoff" }, { produced: "2026-09-01", quantity: 3, action: "markdown" }, { produced: "2026-10-01", quantity: 4 }] })))
   .toEqual({ produced: "2026-09-01", quantity: 3 });
  expect(earliestOf(item({ checked_at: "2026-11-12T09:00", lots: [{ produced: "2026-08-15", quantity: 0 }] }))).toBeNull();
 });
 it("checks the dates before saving", () => {
  expect(lotErrors([{ produced: "2026-11-01", quantity: "2" }], "2026-11-12", false)).toBe("");
  expect(lotErrors([{ produced: "", quantity: "2" }], "2026-11-12", false)).toMatch(/дату/);
  expect(lotErrors([{ produced: "2026-11-13", quantity: "2" }], "2026-11-12", false)).toMatch(/позже/);
  expect(lotErrors([{ produced: "2026-11-01", quantity: "2" }, { produced: "2026-11-01", quantity: "1" }], "2026-11-12", false)).toMatch(/повторяться/);
  expect(lotErrors([{ produced: "2026-11-01", quantity: "1,5" }], "2026-11-12", false)).toMatch(/целое/);
  expect(lotErrors([{ produced: "2026-11-01", quantity: "1,5" }], "2026-11-12", true)).toBe("");
 });
 it("tells the state of a store task", () => {
  const row = (patch: Partial<ShelfLifeTaskRow>): ShelfLifeTaskRow => ({ task_id: 1, store_id: "s", store_code: "1", store_name: "А", date: "2026-11-12", manual: false, status: "new", started: "", finished: "", items: 3, checked: 0, expired: 0, return: 0, markdown: 0, writeoff: 0, ...patch });
  expect(taskState(row({}), "2026-11-12")).toBe("assigned");
  expect(taskState(row({ status: "in_progress" }), "2026-11-12")).toBe("running");
  expect(taskState(row({ status: "in_progress", date: "2026-11-11" }), "2026-11-12")).toBe("part");
  expect(taskState(row({ status: "completed" }), "2026-11-12")).toBe("done");
  expect(isLateTask(row({ status: "completed", finished: "2026-11-12T12:30" }), "12:00")).toBe(true);
  expect(isLateTask(row({ status: "completed", finished: "2026-11-12T11:30" }), "12:00")).toBe(false);
 });
 it("changes some parts of the rules of many products", () => {
  const change = { set: { markdown: { mode: "approve" as const, days: 14 } }, clear: ["return" as const] };
  expect(changedParts(change)).toEqual(["return", "markdown"]);
  expect(changedRule({ task: { mode: "always" }, return: { mode: "none" }, markdown: { mode: "none" } }, change)).toEqual({ task: { mode: "always" }, markdown: { mode: "approve", days: 14 } });
  const product = (id: string, shelf_life: number, rule: ShelfLifeRule): ShelfLifeProduct => ({ id, parent_id: "g", code: id, name: id, is_weight: false, storage_group: "", shelf_life, rule });
  const groups = groupIndex([{ id: "g", parent_id: null, code: "", name: "Рыба", level: 0, rule: { return: { mode: "approve", days: 30 } } }]);
  // The warnings the product had before are not told again.
  const found = changeWarnings([product("a", 90, {}), product("b", 10, {}), product("c", 10, { markdown: { mode: "auto", days: 20 }, task: { mode: "left", days: 5 } })], change, groups);
  expect(found.map(v => [v.product.id, v.texts.length])).toEqual([["b", 1], ["c", 1]]);
  expect(changeWarnings([product("b", 10, {})], { set: {}, clear: [] }, groups)).toEqual([]);
 });
 it("warns about rules that contradict", () => {
  expect(ruleWarnings({ markdown: { mode: "auto", scheme: 1, days: 14 }, return: { mode: "approve", days: 10 }, task: { mode: "left", days: 7 } }, 10)).toHaveLength(3);
  expect(ruleWarnings({ markdown: { mode: "none" } }, 10)).toEqual([]);
 });
});
