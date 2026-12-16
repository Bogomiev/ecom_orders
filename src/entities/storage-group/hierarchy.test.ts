import { describe, expect, it } from "vitest";
import { branchIDs, filterProducts, groupAbove, hierarchyFilter, hierarchyIndex, hierarchyStats, levelName, nodeGroup, nodeName, nodePath, productChoice, subtree, treeRows, type HierarchyNode, type StorageProduct } from "./model";

const node = (id: string, parent: string | null, name: string, group: number | null = null, level = 0): HierarchyNode => ({ id, parent_id: parent, code: `ЦБ-${id}`, name, level, marked: false, storage_group_id: group });
// Икра (1) → Икра красная → Икра кеты (2); Бакалея.
const nodes = [node("b", null, "Бакалея"), node("c", null, "Икра ", 1), node("r", "c", "Икра красная", null, 1), node("k", "r", "Икра кеты", 2, 2)];
const product = (patch: Partial<StorageProduct>): StorageProduct => ({ id: "p", code: "1", name: "Товар", thermal_mode: false, active: true, storage_group_id: null, ...patch });

describe("the product hierarchy", () => {
 const index = hierarchyIndex(nodes);
 it("gives a node its group or the group of the nearest node above", () => {
  expect(groupAbove(index.byID.get("k")!, index)).toBe(1);
  expect(nodeGroup(index.byID.get("k")!, index)).toBe(2);
  expect(nodeGroup(index.byID.get("r")!, index)).toBe(1);
  expect(nodeGroup(index.byID.get("b")!, index)).toBeNull();
  expect(groupAbove(index.byID.get("c")!, index)).toBeNull();
 });
 it("knows the nodes below a node, its path and its name", () => {
  expect([...subtree("c", index)].sort()).toEqual(["c", "k", "r"]);
  expect(nodePath("k", index)).toBe("Икра › Икра красная › Икра кеты");
  expect(nodeName(index.byID.get("c")!)).toBe("Икра");
  expect(branchIDs(index).sort()).toEqual(["c", "r"]);
 });
 it("shows the children of the open nodes only", () => {
  expect(treeRows(index, new Set()).map(r => r.node.id)).toEqual(["b", "c"]);
  expect(treeRows(index, new Set(["c", "r"])).map(r => [r.node.id, r.depth, r.leaf])).toEqual([["b", 0, true], ["c", 0, false], ["r", 1, false], ["k", 2, true]]);
  // A node whose parent is unknown is a root.
  expect(treeRows(hierarchyIndex([node("x", "gone", "Сирота")]), new Set()).map(r => r.node.id)).toEqual(["x"]);
 });
 it("counts the products of a node with the nodes below it", () => {
  const items = [
   product({ id: "1", hierarchy_id: "k", storage_group_id: 2, hierarchy_group_id: 2 }),
   product({ id: "2", hierarchy_id: "k", storage_group_id: 3, own: true, hierarchy_group_id: 2 }),
   product({ id: "3", hierarchy_id: "r", storage_group_id: null, own: true, hierarchy_group_id: 1 }),
   product({ id: "4", hierarchy_id: "r", active: false, storage_group_id: 1, hierarchy_group_id: 1 }),
   product({ id: "5" }),
  ];
  const stats = hierarchyStats(items, index);
  expect(stats.get("c")).toEqual({ active: 3, manual: 2, ungrouped: 1 });
  expect(stats.get("k")).toEqual({ active: 2, manual: 1, ungrouped: 0 });
  expect(stats.get("b")).toBeUndefined();
  expect(filterProducts(items, { query: "", group: "all", activeOnly: false, nodes: subtree("r", index) }).map(p => p.id)).toEqual(["1", "2", "3", "4"]);
  expect(filterProducts(items, { query: "", group: "all", activeOnly: false, nodes: subtree("k", index) }).map(p => p.id)).toEqual(["1", "2"]);
 });
 it("sorts the siblings by name with the numbers of 1C and names the levels", () => {
  const list = [node("2", null, "10. Рыба"), node("1", null, "2. Икра"), node("3", null, "01. Бакалея")];
  expect(hierarchyIndex(list, true).children.get(null)!.map(n => n.id)).toEqual(["3", "1", "2"]);
  expect(hierarchyIndex(list).children.get(null)!.map(n => n.id)).toEqual(["2", "1", "3"]);
  expect([0, 1, 2, 3].map(levelName)).toEqual(["категория", "товарная группа", "подгруппа", "подгруппа"]);
 });
 it("gives the three selects of the filter by the node chosen", () => {
  // Икра → Икра красная → Икра кеты → Икра кеты ястычная; Бакалея → Крупы.
  const tree = hierarchyIndex([...nodes, node("y", "k", "Икра кеты ястычная"), node("g", "b", "Крупы")], true);
  const none = hierarchyFilter("", tree);
  expect([none.category, none.group, none.subgroup]).toEqual(["", "", ""]);
  expect(none.categories.map(n => n.id)).toEqual(["b", "c"]);
  expect(none.groups.map(n => n.id)).toEqual(["g", "r"]);
  expect(none.subgroups.map(r => [r.node.id, r.depth])).toEqual([["k", 2], ["y", 3]]);
  const category = hierarchyFilter("b", tree);
  expect([category.category, category.group, category.subgroup, category.groups.map(n => n.id), category.subgroups.length]).toEqual(["b", "", "", ["g"], 0]);
  const deep = hierarchyFilter("y", tree);
  expect([deep.category, deep.group, deep.subgroup]).toEqual(["c", "r", "y"]);
  expect(deep.subgroups.map(r => r.node.id)).toEqual(["k", "y"]);
 });
 it("tells the choice of a product", () => {
  expect(productChoice(product({ storage_group_id: 2 }))).toBe("inherit");
  expect(productChoice(product({ own: true, storage_group_id: 3 }))).toBe(3);
  expect(productChoice(product({ own: true, storage_group_id: null }))).toBe("none");
 });
});
