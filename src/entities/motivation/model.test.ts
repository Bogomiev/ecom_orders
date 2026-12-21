import { describe, expect, it } from "vitest";
import { actionErrors, actionSub, copyAction, newAction, normalize, parseResults, payRange, resultKeys, sameSeller, type MotAction } from "./model";

const today = "2026-12-18";
const item = (id: string, pay: Record<string, number>, unit: "pc" | "kg" | "pct" = "pc") => ({ product_id: id, code: id, name: `Товар ${id}`, weight: false, unit, pay });
const draft = (f: (a: MotAction) => void = () => undefined) => { const a = newAction(today); a.name = "Икра"; f(a); return a; };

describe("motivation model", () => {
 it("starts a new action tomorrow for two weeks, the results the week after", () => {
  const a = newAction(today);
  expect([a.from, a.to, a.widget.from, a.widget.to, a.results.from, a.results.to]).toEqual(["2026-12-19", "2027-01-01", "2026-12-19", "2027-01-01", "2027-01-02", "2027-01-08"]);
 });

 it("saves a draft with a name and checks everything to publish", () => {
  expect(actionErrors(draft(), false, today)).toEqual([]);
  expect(actionErrors(draft(a => { a.name = " "; }), false, today).map(e => e[0])).toEqual(["head"]);
  const tabs = actionErrors(draft(a => { a.all = false; a.widget.show = { name: false, pay: false, left: true, my: true }; }), true, today).map(e => e[0]);
  expect(tabs).toEqual(["main", "goods", "wid"]);
  const ok = draft(a => { a.items = [item("1", { _: 40 })]; });
  expect(actionErrors(ok, true, today)).toEqual([]);
  expect(actionErrors(draft(a => { a.items = [item("1", { _: 0 }), item("2", { _: 60 }, "pct")]; }), true, today).map(e => e[1])).toEqual(["Не указана доплата у 1 товара", "Доплата больше 50% от продажи — проверьте"]);
 });

 it("needs the pay of every group and the stores of every group", () => {
  const a = draft(x => { x.all = false; x.groups = [{ id: "g1", name: "Москва", stores: ["s1"] }, { id: "g2", name: "Область", stores: [] }]; x.items = [item("1", { g1: 30 })]; });
  expect(actionErrors(a, true, today).map(e => e[1])).toEqual(["В группе «Область» нет магазинов", "Не указана доплата у 1 товара"]);
  expect(resultKeys(a)).toEqual([["_", "Все магазины"]]);
  a.results.scope = "groups";
  expect(resultKeys(a).map(k => k[0])).toEqual(["g1", "g2"]);
 });

 it("shows the pay in short and the line under the name", () => {
  const a = draft(x => { x.groups = [{ id: "g1", name: "А", stores: [] }, { id: "g2", name: "Б", stores: [] }]; x.items = [item("1", { g1: 30, g2: 70 }), item("2", { g1: 3, g2: 3 }, "pct")]; });
  expect(payRange(a)).toBe("30–70 ₽/шт · 3%");
  expect(actionSub(a)).toBe("Доплата за 2 товара акции");
  expect(actionSub(draft(x => { x.items = [item("1", { _: 40 }), item("2", { _: 60 })]; }))).toBe("+40–60 ₽ за каждую штуку");
 });

 it("copies an action as a draft from tomorrow of the same length without the results", () => {
  const a = draft(x => { x.id = 7; x.status = "finished"; x.published_at = "2026-11-01T10:00:00Z"; x.from = "2026-11-01"; x.to = "2026-11-10"; x.results.data = { _: { file: "f.xlsx", at: "", user: "", rows: [] } }; });
  const c = copyAction(a, today);
  expect([c.id, c.status, c.published_at, c.name, c.from, c.to, c.widget.from, c.results.from]).toEqual([0, "draft", "", "Копия — Икра", "2026-12-19", "2026-12-28", "2026-12-19", "2026-12-29"]);
  expect(c.results.data).toEqual({});
  expect(normalize(draft(x => { x.all = true; x.stores = ["s1"]; x.groups = []; })).stores).toEqual([]);
 });

 it("reads a table of the results", () => {
  const r = parseResults([["Итоги акции"], ["ФИО", "Магазин", "Продажи, ₽", "Доплата"], ["Иванова Анна", "04_Сокол", "12 400,50", 620], ["Петров", "", 900, "1 240 ₽"], ["Итого", "", 13300, 1860]]);
  expect(r).toEqual({ rows: [{ seller: "Иванова Анна", store: "04_Сокол", sum: 12400.5, earn: 620 }, { seller: "Петров", store: "", sum: 900, earn: 1240 }] });
  expect(parseResults([["Имя", "Сумма"]])).toEqual({ error: "Не найден столбец «Продавец»" });
  expect(parseResults([["Продавец", "Магазин"]])).toEqual({ error: "Нет столбцов «Продажи» или «Доплата»" });
 });

 it("matches the seller by name whatever the case, ё and spaces", () => {
  expect(sameSeller("Соколов  Алёна ", "соколов алена")).toBe(true);
  expect(sameSeller("", "")).toBe(false);
 });
});
