import { describe, expect, it } from "vitest";
import { assortmentCounts, filterProducts, formatTemp, groupDraft, groupInput, storageConditions, type StorageGroup, type StorageProduct } from "./model";

const group = (patch: Partial<StorageGroup> = {}): StorageGroup => ({ id: 1, name: "Икра", note: "", icon: "caviar", temp_min: -6, temp_max: 0, default_type_id: 5, type_ids: [5], products: 0, active: 0, ...patch });
const product = (patch: Partial<StorageProduct>): StorageProduct => ({ id: "p", code: "ЦБ-1", name: "Товар", thermal_mode: false, active: true, storage_group_id: null, ...patch });

describe("storage groups", () => {
 it("formats temperatures and conditions", () => {
  expect([formatTemp(-6), formatTemp(0), formatTemp(4), formatTemp(-1.5)]).toEqual(["−6", "0", "+4", "−1,5"]);
  expect(storageConditions(group())).toBe("−6…0 °C");
  expect(storageConditions(group({ temp_min: null, temp_max: null }))).toBe("без охлаждения");
 });
 it("validates the editor form", () => {
  const draft = groupDraft(group({ temp_min: -1.5, temp_max: 2 }));
  expect(draft).toMatchObject({ dry: false, min: "-1.5", max: "2" });
  expect(groupInput({ ...draft, name: " Новая ", min: "−2,5", max: "+3" }, [group()], null)).toEqual({ input: { name: "Новая", note: "", icon: "caviar", temp_min: -2.5, temp_max: 3, default_type_id: 5 } });
  expect(groupInput({ ...draft, dry: true, min: "x" }, [], 1)).toEqual({ input: { name: "Икра", note: "", icon: "caviar", temp_min: null, temp_max: null, default_type_id: 5 } });
  expect(groupInput({ ...draft, name: "икра" }, [group()], null)).toEqual({ error: "Группа с таким названием уже есть." });
  expect(groupInput({ ...draft, name: "Икра" }, [group()], 1)).toHaveProperty("input");
  expect(groupInput({ ...draft, name: " " }, [], null)).toHaveProperty("error");
  expect(groupInput({ ...draft, min: "5", max: "1" }, [], null)).toHaveProperty("error");
  expect(groupInput({ ...draft, min: "-1.25" }, [], null)).toHaveProperty("error");
  expect(groupInput({ ...draft, min: "-70" }, [], null)).toHaveProperty("error");
 });
 it("filters products and counts the assortment", () => {
  const items = [product({ id: "a", name: "Икра", storage_group_id: 1 }), product({ id: "b", code: "ЦБ-77", active: false }), product({ id: "c", name: "Чай" })];
  expect(filterProducts(items, { query: "", group: "none", activeOnly: true }).map(p => p.id)).toEqual(["c"]);
  expect(filterProducts(items, { query: "цб-77", group: "all", activeOnly: false }).map(p => p.id)).toEqual(["b"]);
  expect(filterProducts(items, { query: "", group: 1, activeOnly: true }).map(p => p.id)).toEqual(["a"]);
  expect(assortmentCounts(items)).toEqual({ all: 3, active: 2, grouped: 1, ungrouped: 1 });
 });
});
