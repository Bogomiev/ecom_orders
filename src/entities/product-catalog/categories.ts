import type { Cell } from "../sales-plan/xlsx";
import type { HierarchyNode } from "../storage-group/model";
import type { CatalogProduct } from "./model";

// The own product hierarchy (a file of Excel loaded in the administration, besides the hierarchy of 1C): the code of a
// product of 1C → its category, group and subgroup (the levels of the hierarchy; the group and the subgroup may be empty).
export type CategoryItem = { code: string; category: string; group: string; subgroup: string };
export type CategoryCatalog = { items: CategoryItem[]; loaded_at: string | null; file: string };

const zero = "00000000-0000-0000-0000-000000000000";
const clean = (v: Cell | undefined) => String(v ?? "").replace(/\s+/g, " ").trim();
const header = (v: Cell | undefined) => clean(v).toLowerCase().replace(/ё/g, "е");

// The columns of the catalog by their headers.
const columns = { category: "категория", group: "группа", subgroup: "подгруппа", code: "код" } as const;
type Column = keyof typeof columns;

export type CategorySheet = { sheet: string; items: CategoryItem[]; skipped: number; conflicts: string[] };

// readCategorySheet finds the sheet of the catalog (the first with the columns «Категория», «Группа», «Подгруппа» and
// «Код» in a row of its head) and reads its products: a row without a code or a category is skipped; a code twice with
// the same category, group and subgroup is taken once, with others — a conflict.
export function readCategorySheet(sheets: { name: string; rows: Cell[][] }[]): CategorySheet | null {
 for (const { name, rows } of sheets) {
  for (let h = 0; h < Math.min(rows.length, 20); h++) {
   const at = {} as Record<Column, number>;
   for (const key of Object.keys(columns) as Column[]) at[key] = (rows[h] ?? []).findIndex(c => header(c) === columns[key]);
   if (Object.values(at).some(i => i < 0)) continue;
   const items = new Map<string, CategoryItem>(), conflicts = new Set<string>();
   let skipped = 0;
   for (const row of rows.slice(h + 1)) {
    const item: CategoryItem = { code: clean(row[at.code]), category: clean(row[at.category]), group: clean(row[at.group]), subgroup: clean(row[at.subgroup]) };
    if (!item.code && !item.category && !item.group && !item.subgroup) continue;
    if (!item.code || !item.category) { skipped++; continue; }
    const seen = items.get(item.code);
    if (seen && (seen.category !== item.category || seen.group !== item.group || seen.subgroup !== item.subgroup)) conflicts.add(item.code);
    if (!seen) items.set(item.code, item);
   }
   return { sheet: name, items: [...items.values()], skipped, conflicts: [...conflicts] };
  }
 }
 return null;
}

// The tree of the catalog as the nodes of a hierarchy (by name; level 0 — the categories, 1 — the groups, 2 — the
// subgroups) and the node of every product (the deepest one it has: an empty group or subgroup is left out).
export function categoryTree(items: CategoryItem[]): { nodes: HierarchyNode[]; leafOf: Map<string, string> } {
 const nodes = new Map<string, HierarchyNode>(), leafOf = new Map<string, string>();
 for (const item of items) {
  let parent: string | null = null;
  for (const [level, name] of [item.category, item.group, item.subgroup].filter(Boolean).entries()) {
   const id: string = `${parent ?? ""}\u001f${name}`; // \u001f — a separator no name has
   if (!nodes.has(id)) nodes.set(id, { id, parent_id: parent, code: "", name, level, marked: false, storage_group_id: null });
   parent = id;
  }
  if (parent) leafOf.set(item.code, parent);
 }
 return { nodes: [...nodes.values()].sort((a, b) => a.level - b.level || a.name.localeCompare(b.name, "ru")), leafOf };
}

// The products of 1C placed in the catalog: the node of the catalog instead of the group of 1C (the zero id — not in
// the catalog), so the tree, the counts and the search of the hierarchy of 1C serve the catalog too.
export const inCategories = (products: CatalogProduct[], leafOf: Map<string, string>): CatalogProduct[] =>
 products.map(p => ({ ...p, parent_id: leafOf.get(p.code) ?? zero }));

// The number of the categories, groups and subgroups of the tree.
export function levelCounts(nodes: HierarchyNode[]) {
 const n = (level: number) => nodes.filter(v => v.level === level).length;
 return { categories: n(0), groups: n(1), subgroups: n(2) };
}
