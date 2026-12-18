import { describe, expect, it } from "vitest";
import type { ShelfLifeTaskItem } from "../../../entities/shelf-life/model";
import { countedText, draftLots, groupItems, itemView, lotAdvice, lotInputs, taskCounts } from "./shelf-life-task";

const item = (patch: Partial<ShelfLifeTaskItem>): ShelfLifeTaskItem => ({
 product_id: "p", code: "ЦБ-1", name: "Товар", is_weight: false, marked: false, barcode: "4600000000001", storage_group: "Охлаждённые", stock: 5, sales_week: 7, price: 100,
 shelf_life: 10, return: null, markdown: null, steps: [], source: "rule", last: null, lots: [], checked_at: "", requests: [], ...patch,
});
const today = "2026-12-16";

describe("shelf life task", () => {
 it("takes the earliest date on sale, else the last control", () => {
  const checked = item({ checked_at: "2026-12-16T10:00", lots: [{ produced: "2026-12-10", quantity: 2 }, { produced: "2026-12-01", quantity: 1, action: "writeoff" }, { produced: "2026-12-05", quantity: 0 }] });
  expect(itemView(checked, today)).toMatchObject({ produced: "2026-12-10", quantity: 2, left: 4, tone: "warn", checked: true, expired: false });
  const last = item({ last: { date: "2026-12-14", produced: "2026-12-04", quantity: 3 } });
  expect(itemView(last, today)).toMatchObject({ produced: "2026-12-04", left: -2, tone: "exp", expired: true, checked: false });
  expect(itemView(item({}), today)).toMatchObject({ produced: "", left: null, tone: "none" });
 });
 it("groups by the storage group, the nearest expiry first", () => {
  const views = [
   item({ product_id: "a", name: "Йогурт", last: { date: "", produced: "2026-12-12", quantity: 1 } }),
   item({ product_id: "b", name: "Кефир", last: { date: "", produced: "2026-12-07", quantity: 1 } }),
   item({ product_id: "c", name: "Чай", storage_group: "Сухие", shelf_life: 300, last: { date: "", produced: "2026-06-01", quantity: 1 } }),
   item({ product_id: "d", name: "Сыр", storage_group: "Сухие", checked_at: "2026-12-16T09:00", requests: [{ id: 1, kind: "markdown", status: "pending", quantity: 1, produced: "2026-12-01", created: today, discount: 20 }] }),
  ].map(v => itemView(v, today));
  expect(groupItems(views, { query: "", filter: "all" }).map(g => [g.name, g.items.map(v => v.item.product_id)])).toEqual([["Сухие", ["d", "c"]], ["Охлаждённые", ["b", "a"]]]);
  expect(groupItems(views, { query: "кеф", filter: "all" }).flatMap(g => g.items.map(v => v.item.product_id))).toEqual(["b"]);
  expect(groupItems(views, { query: "", filter: "todo" }).flatMap(g => g.items.map(v => v.item.product_id))).toEqual(["b", "a", "c"]);
  expect(groupItems(views, { query: "", filter: "requests" }).flatMap(g => g.items.map(v => v.item.product_id))).toEqual(["d"]);
  expect(taskCounts(views)).toEqual({ total: 4, checked: 1, expired: 0, requests: 1 });
 });
 it("drafts the dates and turns them into the input", () => {
  expect(draftLots(item({}))).toEqual([{ produced: "", quantity: "" }]);
  expect(draftLots(item({ last: { date: "", produced: "2026-12-10", quantity: 4 } }))).toEqual([{ produced: "2026-12-10", quantity: "", dated: true }]);
  const saved = draftLots(item({ is_weight: true, checked_at: "x", lots: [{ produced: "2026-12-10", quantity: 1.5, action: "markdown", markdown_id: 7 }, { produced: "2026-12-12", quantity: 2 }] }));
  expect(saved).toEqual([{ produced: "2026-12-10", quantity: "1,500", action: "markdown", markdown_id: 7, fixed: true, dated: true }, { produced: "2026-12-12", quantity: "2,000", action: undefined, markdown_id: undefined, fixed: false, dated: true }]);
  expect(lotInputs(saved, true)).toEqual([{ produced: "2026-12-10", quantity: 1.5, action: "markdown", markdown_id: 7 }, { produced: "2026-12-12", quantity: 2 }]);
 });
 it("advises a date: the reason above and the action to light", () => {
  const md = item({ shelf_life: 8, sales_week: 2, markdown: { mode: "approve", scheme: 1, days: 7 }, steps: [{ percent: 20 }], return: { mode: "approve", days: 10 } });
  expect(lotAdvice(md, today, "2026-12-01", 3)).toEqual({ tone: "exp", action: "writeoff", text: "Срок годности истёк 09.12.2026 — товар нужно убрать с продажи и оформить заявку." });
  expect(lotAdvice(md, today, "2026-12-08", 3)?.action).toBe("writeoff");
  expect(lotAdvice(md, today, "2026-12-11", 2)).toEqual({ tone: "warn", action: "markdown", text: "До конца срока 3 дня — по правилу уценка −20%. Прогноз: при продажах 2 шт в неделю до 19.12.2026 продастся ≈ 1,1 шт из 2 шт, останется ≈ 0,9 шт." });
  expect(lotAdvice(md, today, "2026-12-11", null)).toBeNull();
  expect(lotAdvice({ ...md, sales_week: 0 }, today, "2026-12-11", 1)?.text).toBe("До конца срока 3 дня — по правилу уценка −20%. Прогноз: продаж за неделю не было — до 19.12.2026 товар, скорее всего, не продастся.");
  expect(lotAdvice(md, today, "", 2)).toBeNull();
  const long = item({ shelf_life: 120, sales_week: 1, return: { mode: "approve", days: 30 } });
  expect(lotAdvice(long, today, "2026-12-01", 10)).toEqual({ tone: "info", action: "return", text: "На полке 10 шт — больше, чем продаётся за 4 недели (≈ 4 шт). Верните поставщику: возврат принимается до 01.03.2027." });
  expect(lotAdvice(long, today, "2026-12-01", 2)).toMatchObject({ tone: "ok", action: null });
 });
 it("counts the dates against the stock", () => {
  expect(countedText(4, 2, false)).toEqual({ ok: false, total: "4 шт", text: "из 2 шт по учёту · больше учёта на 2 шт" });
  expect(countedText(1, 3, false).text).toBe("из 3 шт по учёту · не указано 2 шт");
  expect(countedText(2, 2, false)).toMatchObject({ ok: true, text: "совпадает с остатком" });
 });
});
