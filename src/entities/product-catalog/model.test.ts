import { describe, expect, it } from "vitest";
import { allFlags, barcodeOrder, catalogIndex, catalogProducts, groupCounts, isMarkingCode, markingName, ungroupedNode, type CatalogGroup, type CatalogProduct, type ProductFlagsFilter } from "./model";

const zero = "00000000-0000-0000-0000-000000000000";
const group = (id: string, parent: string, name: string): CatalogGroup => ({ id, code: id, name, parent_id: parent, level: 0, marked: false });
const product = (id: string, parent: string, name: string, barcode = ""): CatalogProduct => ({ id, code: `ЦБ-${id}`, name, parent_id: parent, marked: false, markingType: "none", isWeight: false, isThermalMode: false, barcodes: barcode ? [{ barcode, unit: "шт", ratio: 1, isBase: true }] : null });

describe("the goods directory", () => {
 const index = catalogIndex([group("c", zero, "Икра"), group("r", "c", "Икра красная"), group("b", zero, "Бакалея")]);
 const products = [product("1", "r", "Кета", "4601"), product("2", "c", "Осетр"), product("3", "b", "Рис"), product("4", zero, "Без группы"), product("5", "gone", "Группы нет")];
 it("counts the products of a group with the groups below it", () => {
  const counts = groupCounts(products, index);
  expect([counts.get("c"), counts.get("r"), counts.get("b"), counts.get(ungroupedNode)]).toEqual([2, 1, 1, 2]);
  expect(index.children.get(null)?.map(n => n.id)).toEqual(["c", "b"]);
 });
 it("finds the products of a group, outside the hierarchy, by name, code or barcode", () => {
  const ids = (g: string, q = "") => catalogProducts(products, index, g, q).map(p => p.id);
  expect(ids("c")).toEqual(["1", "2"]);
  expect(ids(ungroupedNode)).toEqual(["4", "5"]);
  expect(ids("")).toHaveLength(5);
  expect(ids("", "4601")).toEqual(["1"]);
  expect(ids("", "цб-3")).toEqual(["3"]);
  expect(ids("b", "кета")).toEqual([]);
 });
 it("names the marking", () => {
  expect(markingName("none")).toBe("");
  expect(markingName("")).toBe("");
  expect(markingName("Молочная продукция")).toBe("маркировка: Молочная продукция");
  expect(markingName("БезОсобенностейУчета")).toBe("");
  expect(markingName("ПодлежитМаркировке")).toBe("маркировка");
 });
});

it("shows the base barcode first and the codes of the marking last", () => {
 const b = (barcode: string, isBase = false) => ({ barcode, unit: "шт", ratio: 1, isBase });
 const mark = "0104650257360509215ЖКИ_В91УУ11926ЙТ9Г75НРЩВА9ЯЙЫЩЕСО0ЛИИЧЛОМЕЙПЩДЙСЦЕЙФЙВОЬ=";
 expect(isMarkingCode(b(mark))).toBe(true);
 expect(isMarkingCode(b("4650257360509"))).toBe(false);
 expect(barcodeOrder([b(mark, true), b("2"), b("1", true), b("3")]).map(v => v.barcode)).toEqual(["1", "2", "3", mark]);
 expect(barcodeOrder(null)).toEqual([]);
});

describe("the flags of the goods", () => {
 it("filters by «Не активный» and «Архив»", () => {
  const index = catalogIndex([]);
  const list = [
   { ...product("1", zero, "$$$ Кета"), archived: true },
   { ...product("2", zero, "Икра"), inactive: true },
   { ...product("3", zero, "$$$ Анчоус"), archived: true, inactive: true },
   product("4", zero, "Рис"),
  ];
  const ids = (flags: ProductFlagsFilter) => catalogProducts(list, index, "", "", flags).map(p => p.id);
  expect(ids(allFlags)).toEqual(["3", "1", "2", "4"]);
  expect(ids({ inactive: "yes", archived: "all" })).toEqual(["3", "2"]);
  expect(ids({ inactive: "no", archived: "all" })).toEqual(["1", "4"]);
  expect(ids({ inactive: "no", archived: "no" })).toEqual(["4"]);
  expect(ids({ inactive: "all", archived: "yes" })).toEqual(["3", "1"]);
 });
});
