import { describe, expect, it } from "vitest";
import { categoryTree, inCategories, levelCounts, readCategorySheet } from "./categories";
import { catalogIndex, catalogProducts, groupCounts, ungroupedNode, type CatalogProduct } from "./model";
import { hierarchyIndex, nodePath } from "../storage-group/model";

const head = ["Группа в 1С факт", "Активность", "Режим хранения", "Категория", "Группа", "Подгруппа", "Код", "Наименование факт"];
const row = (category: string, group: string, subgroup: string, code: string, name = "") => ["", "", "Сухая полка", category, group, subgroup, code, name];
const product = (code: string, name: string): CatalogProduct => ({ id: code, code, name, parent_id: "", marked: false, markingType: "", isWeight: false, isThermalMode: false, barcodes: null });

describe("catalog of the categories", () => {
 it("finds the sheet with the columns of the catalog and reads its products", () => {
  const sheets = [
   { name: "Лист1", rows: [["Икра", "ЦБ-1"]] },
   { name: "С СКЮ", rows: [["Отчёт категорийного отдела"], head,
    row("Икра", "Икра красная", "Икра Кеты", " ЦБ-1 "), row(" Бады ", "Омега", "", "ЦБ-2"), row("Бады", "", "", "ЦБ-3"),
    row("", "Омега", "", "ЦБ-4"), row("Бады", "Омега", "", ""), [], row("Икра", "Икра красная", "Икра Кеты", "ЦБ-1"),
    row("Напитки", "Вода", "Вода", "ЦБ-2")] },
   { name: "Сводная", rows: [["Категория", "Группа", "Подгруппа", "Код"], ["Бады", "Бады", "Омега", "ЦБ-9"]] }
  ];
  const read = readCategorySheet(sheets)!;
  expect(read.sheet).toBe("С СКЮ");
  expect(read.items).toEqual([
   { code: "ЦБ-1", category: "Икра", group: "Икра красная", subgroup: "Икра Кеты" },
   { code: "ЦБ-2", category: "Бады", group: "Омега", subgroup: "" },
   { code: "ЦБ-3", category: "Бады", group: "", subgroup: "" }
  ]);
  expect([read.skipped, read.conflicts]).toEqual([2, ["ЦБ-2"]]);
  expect(readCategorySheet([{ name: "Лист1", rows: [["Код", "Название"]] }])).toBeNull();
 });

 it("builds the tree by name and places the products of 1C in it by the code", () => {
  const { nodes, leafOf } = categoryTree([
   { code: "ЦБ-1", category: "Икра", group: "Икра красная", subgroup: "Икра Кеты" },
   { code: "ЦБ-2", category: "Бады", group: "Омега", subgroup: "" },
   { code: "ЦБ-3", category: "Бады", group: "", subgroup: "" },
   { code: "ЦБ-4", category: "Бады", group: "Витамины", subgroup: "Витамин D" }
  ]);
  expect(nodes.map(n => n.name)).toEqual(["Бады", "Икра", "Витамины", "Икра красная", "Омега", "Витамин D", "Икра Кеты"]);
  expect(levelCounts(nodes)).toEqual({ categories: 2, groups: 3, subgroups: 2 });
  const index = hierarchyIndex(nodes);
  expect(nodePath(leafOf.get("ЦБ-1"), index)).toBe("Икра › Икра красная › Икра Кеты");
  expect(nodePath(leafOf.get("ЦБ-3"), index)).toBe("Бады");

  const products = inCategories([product("ЦБ-1", "Кета"), product("ЦБ-2", "Омега-3"), product("ЦБ-3", "Тюлений жир"), product("ЦБ-7", "Нет в каталоге")], leafOf);
  const id = (name: string) => nodes.find(n => n.name === name)!.id;
  const counts = groupCounts(products, index);
  expect([counts.get(id("Бады")), counts.get(id("Икра")), counts.get(ungroupedNode)]).toEqual([2, 1, 1]);
  expect(catalogProducts(products, index, id("Бады"), "").map(p => p.code)).toEqual(["ЦБ-2", "ЦБ-3"]);
  expect(catalogProducts(products, index, ungroupedNode, "").map(p => p.code)).toEqual(["ЦБ-7"]);
  // The nodes of the catalog are not the groups of 1C: a product of 1C keeps its group there.
  expect(catalogIndex([]).byID.size).toBe(0);
 });
});
