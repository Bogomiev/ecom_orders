import { describe, expect, it } from "vitest";
import { delta, emptyFilter, filterProducts, formatDay, formatDelta, formatRub, hierarchy, historyOf, isOpen, modelName, recent, type ModelPrice, type PricedProduct } from "./model";

const price = (patch: Partial<ModelPrice>): ModelPrice => ({ price: 100, changed_at: "2026-11-01", prev: null, next: null, next_at: "", promo: null, promo_end: "", ...patch });
const product = (patch: Partial<PricedProduct>): PricedProduct => ({ id: "1", code: "00-1", name: "Икра горбуши", is_weight: false, inactive: false, archived: false, category: "Икра", grp: "Икра красная", subgroup: "Горбуша", prices: { a: price({}) }, ...patch });

describe("pricing", () => {
 it("names a model by its own name or by its stores", () => {
  expect(modelName({ price_type: "921ce2aa-913c", name: "Москва", flagship_store_id: "", promo_type: "", stores: 154 })).toBe("Москва");
  expect(modelName({ price_type: "921ce2aa-913c", name: "", flagship_store_id: "", promo_type: "", stores: 3 })).toBe("Тип цен 921ce2aa · 3 точки");
  expect([isOpen({ closed: false, status: "on" }), isOpen({ closed: true, status: "on" }), isOpen({ closed: false, status: "arch" })]).toEqual([true, false, false]);
 });
 it("formats prices and their changes", () => {
  expect(formatRub(1234.5)).toMatch(/^1\s234,50$/);
  expect(formatRub(690, true)).toBe("690,00/кг");
  expect(formatRub(null)).toBe("—");
  expect(formatDelta(delta(price({ price: 120, prev: 100 })))).toBe("+20,0%");
  expect(formatDelta(delta(price({ price: 90, prev: 100 })))).toBe("−10,0%");
  expect(delta(price({ prev: null }))).toBeNull();
  expect(formatDay("2026-12-09")).toBe("09.12.26");
  // A change is recent within 7 days and only when there was a price before.
  expect([recent(price({ changed_at: "2026-12-03", prev: 90 }), "2026-12-10"), recent(price({ changed_at: "2026-12-02", prev: 90 }), "2026-12-10"), recent(price({ changed_at: "2026-12-09" }), "2026-12-10")]).toEqual([true, false, false]);
 });
 it("filters the products by search, hierarchy and the flags of the models", () => {
  const list = [product({}), product({ id: "2", code: "00-2", name: "Краб", category: "", grp: "", subgroup: "", prices: { b: price({ promo: 80 }) } }), product({ id: "3", archived: true }),
   product({ id: "4", name: "Кета", prices: { a: price({ next: 110, next_at: "2026-12-15" }) } })];
  const ids = (f: Partial<typeof emptyFilter>, models = ["a", "b"]) => filterProducts(list, { ...emptyFilter, ...f }, models, "2026-12-10").map(p => p.id);
  expect(ids({})).toEqual(["1", "2", "4"]);
  expect(ids({ hidden: true })).toEqual(["1", "2", "3", "4"]);
  expect(ids({ q: "00-2" })).toEqual(["2"]);
  expect(ids({ category: "(не указана)" })).toEqual(["2"]);
  expect(ids({ flag: "promo" })).toEqual(["2"]);
  expect(ids({ flag: "promo" }, ["a"])).toEqual([]);
  expect(ids({ flag: "next" })).toEqual(["4"]);
  expect(ids({}, ["b"])).toEqual(["2"]);
  const h = hierarchy(list, { category: "Икра", grp: "Икра красная" });
  expect(h.categories).toEqual([["Икра", 3], ["(не указана)", 1]]);
  expect(h.subgroups).toEqual([["Горбуша", 3]]);
 });
 it("splits the history of a model into the regular and the promotional prices", () => {
  const h = historyOf([{ price_type: "a", promo: false, period: "2026-12-01T00:00:00", price: 120 }, { price_type: "a", promo: true, period: "2026-12-05T00:00:00", price: 90 }, { price_type: "b", promo: false, period: "2026-12-01T00:00:00", price: 200 }], "a");
  expect([h.regular.map(r => r.price), h.promo.map(r => r.price)]).toEqual([[120], [90]]);
 });
});
