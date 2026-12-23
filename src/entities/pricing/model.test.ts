import { describe, expect, it } from "vitest";
import { delta, emptyFilter, filterProducts, formatDay, formatDelta, formatRub, historyOf, isOpen, modelName, priceTree, recent, searchStores, storeColumns, storePrice, type ModelPrice, type PricedProduct, type PricingStore } from "./model";

const price = (patch: Partial<ModelPrice>): ModelPrice => ({ price: 100, changed_at: "2026-11-01", prev: null, next: null, next_at: "", promo: null, promo_end: "", ...patch });
const product = (patch: Partial<PricedProduct>): PricedProduct => ({ id: "1", code: "00-1", name: "Икра горбуши", is_weight: false, inactive: false, archived: false, category: "Икра", grp: "Икра красная", subgroup: "Горбуша", prices: { a: price({}) }, promos: {}, ...patch });
const store = (patch: Partial<PricingStore>): PricingStore => ({ id: "s1", code: "1", name: "01_Первый", address: "", status: "on", closed: false, format: "", region: "", price_type: "a", promo_type: "pa", ...patch });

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
  const node = (name: string) => [...priceTree(list).index.byID.values()].find(n => n.name === name)!.id;
  expect(ids({ node: node("Икра") })).toEqual(["1", "4"]);
  expect(ids({ node: node("Горбуша"), q: "кета" })).toEqual(["4"]);
  // Outside the hierarchy.
  expect(ids({ node: "-" })).toEqual(["2"]);
  expect(ids({ flag: "promo" })).toEqual(["2"]);
  expect(ids({ flag: "promo" }, ["a"])).toEqual([]);
  expect(ids({ flag: "next" })).toEqual(["4"]);
  expect(ids({}, ["b"])).toEqual(["2"]);
 });
 it("prices a store column by its model and its own promotional price type", () => {
  const p = product({ prices: { a: price({ promo: 90, promo_end: "2026-12-12" }) }, promos: { pa: { price: 90, end: "2026-12-12" }, pc: { price: 80, end: "" } } });
  expect(storePrice(p, store({}))).toMatchObject({ price: 100, promo: 90, promo_end: "2026-12-12" });
  expect(storePrice(p, store({ promo_type: "pc" }))).toMatchObject({ price: 100, promo: 80, promo_end: "" });
  expect(storePrice(p, store({ promo_type: "" }))).toMatchObject({ price: 100, promo: null });
  expect(storePrice(p, store({ price_type: "b" }))).toBeUndefined();
  // The promotion of a store's own promotional price type counts for the flags of the matrix.
  const list = [product({ promos: { pc: { price: 80, end: "" } } })];
  expect(filterProducts(list, { ...emptyFilter, flag: "promo" }, ["a"], "2026-12-10").length).toBe(0);
  expect(filterProducts(list, { ...emptyFilter, flag: "promo" }, ["a"], "2026-12-10", [store({ promo_type: "pc" })]).length).toBe(1);
  // The columns: open stores of the models but the flagships, in the order added.
  const models = [{ price_type: "a", name: "Москва", flagship_store_id: "s1", promo_type: "pa", stores: 3 }];
  const stores = [store({}), store({ id: "s2" }), store({ id: "s3", closed: true }), store({ id: "s4", price_type: "x" }), store({ id: "s5" })];
  expect(storeColumns(["s5", "s1", "s2", "s3", "s4", "gone"], stores, models).map(s => s.id)).toEqual(["s5", "s2"]);
 });
 it("finds the stores to add by every word in the code, the name or the address", () => {
  const groups = [{ m: "a", list: [store({ id: "s1", code: "10001", name: "01_Рогожский рынок", address: "Москва, Рогожский вал" }), store({ id: "s2", code: "8271", name: "8271_Уфа", address: "г Уфа, ул Крупской" })] },
   { m: "b", list: [store({ id: "s3", code: "1101", name: "1101_Яна Фабрициуса", address: "г Сочи" })] }];
  const ids = (q: string, limit?: number) => searchStores(groups, q, limit).map(v => `${v.group.m}:${v.store.id}`);
  expect(ids("")).toEqual([]);
  expect(ids("уфа")).toEqual(["a:s2"]);
  expect(ids("10001")).toEqual(["a:s1"]);
  expect(ids("сочи фабр")).toEqual(["b:s3"]);
  expect(ids("рогожский вал")).toEqual(["a:s1"]);
  expect(ids("1", 2)).toEqual(["a:s1", "a:s2"]);
 });
 it("splits the history of a model into the regular and the promotional prices", () => {
  const h = historyOf([{ price_type: "a", promo: false, period: "2026-12-01T00:00:00", price: 120 }, { price_type: "a", promo: true, period: "2026-12-05T00:00:00", price: 90 }, { price_type: "b", promo: false, period: "2026-12-01T00:00:00", price: 200 }], "a");
  expect([h.regular.map(r => r.price), h.promo.map(r => r.price)]).toEqual([[120], [90]]);
 });
});
