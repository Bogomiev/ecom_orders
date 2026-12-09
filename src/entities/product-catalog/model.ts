import { hierarchyIndex, subtree, type HierarchyIndex, type HierarchyNode } from "../storage-group/model";

// The goods of 1C as RMS keeps them: parent_id — the group of the product hierarchy (the zero id — none), marked —
// marked for deletion in 1C. RMS sets inactive (the product lies in the group «НЕИСПОЛЬЗУЕМЫЕ» of the hierarchy of 1C)
// and archived (its name starts with $$$ or has $$$$ in it).
export type CatalogBarcode = { barcode: string; unit: string; ratio: number; isBase: boolean };
export type CatalogProduct = { id: string; code: string; name: string; parent_id: string; marked: boolean; markingType: string; isWeight: boolean; isThermalMode: boolean; barcodes: CatalogBarcode[] | null; inactive?: boolean; archived?: boolean };

// The filter of a flag: all the products, only the flagged ones, only the others.
export type FlagFilter = "all" | "yes" | "no";
export type ProductFlagsFilter = { inactive: FlagFilter; archived: FlagFilter };
export const allFlags: ProductFlagsFilter = { inactive: "all", archived: "all" };
const flagMatch = (value: boolean | undefined, filter: FlagFilter) => filter === "all" || Boolean(value) === (filter === "yes");
// A group of the product hierarchy of 1C (parent_id — the zero id for a root).
export type CatalogGroup = { id: string; code: string; name: string; parent_id: string; level: number; marked: boolean };

const zero = "00000000-0000-0000-0000-000000000000";
// The groups as the nodes of a tree (the tree of the storage groups by the hierarchy).
export const catalogNodes = (groups: CatalogGroup[]): HierarchyNode[] =>
 groups.map(g => ({ id: g.id, parent_id: g.parent_id && g.parent_id !== zero ? g.parent_id : null, code: g.code, name: g.name, level: g.level, marked: g.marked, storage_group_id: null }));
export const catalogIndex = (groups: CatalogGroup[]) => hierarchyIndex(catalogNodes(groups));

// The products outside the hierarchy (no group, or a group 1C has not sent): the node «Без группы».
export const ungroupedNode = "-";
export const inHierarchy = (p: Pick<CatalogProduct, "parent_id">, index: HierarchyIndex) => index.byID.has(p.parent_id);

// The number of the products of every group with the groups below it.
export function groupCounts(products: CatalogProduct[], index: HierarchyIndex): Map<string, number> {
 const out = new Map<string, number>();
 for (const p of products) {
  if (!inHierarchy(p, index)) { out.set(ungroupedNode, (out.get(ungroupedNode) ?? 0) + 1); continue; }
  for (let n = index.byID.get(p.parent_id), depth = 0; n && depth < 50; n = n.parent_id === null ? undefined : index.byID.get(n.parent_id), depth++) out.set(n.id, (out.get(n.id) ?? 0) + 1);
 }
 return out;
}

// The products of the chosen group (with the groups below it; ungroupedNode — outside the hierarchy; "" — all) with the
// flags asked, found by the name, the code or a barcode; by name.
export function catalogProducts(products: CatalogProduct[], index: HierarchyIndex, group: string, query: string, flags = allFlags): CatalogProduct[] {
 const nodes = group && group !== ungroupedNode ? subtree(group, index) : null;
 const q = query.trim().toLowerCase();
 return products.filter(p => (!group || (group === ungroupedNode ? !inHierarchy(p, index) : nodes!.has(p.parent_id)))
  && flagMatch(p.inactive, flags.inactive) && flagMatch(p.archived, flags.archived)
  && (!q || `${p.name} ${p.code}`.toLowerCase().includes(q) || (p.barcodes ?? []).some(b => b.barcode.includes(q))))
  .sort((a, b) => a.name.localeCompare(b.name, "ru") || a.code.localeCompare(b.code, "ru"));
}

// The marking of a product for a chip («» — not marked: no type, none, «БезОсобенностейУчета» of 1C).
export function markingName(v: string) {
 if (!v || /^(none|БезОсобенностейУчета)$/i.test(v)) return "";
 return /^ПодлежитМаркировке$/i.test(v) ? "маркировка" : `маркировка: ${v}`;
}

// A code of the marking (Честный знак: 01 + GTIN + 21 + the serial…) kept in 1C among the barcodes of a product — much
// longer than a barcode (EAN-13, ITF-14, a weight code).
export const isMarkingCode = (b: Pick<CatalogBarcode, "barcode">) => b.barcode.length > 20;
// The barcodes of a product in the order they are shown: the base one first, the codes of the marking last; the first
// one is shown in the table, the others on «ещё N».
export function barcodeOrder(barcodes: CatalogBarcode[] | null): CatalogBarcode[] {
 const rank = (b: CatalogBarcode) => (isMarkingCode(b) ? 2 : 0) + (b.isBase ? 0 : 1);
 return [...(barcodes ?? [])].map((b, i) => ({ b, i })).sort((x, y) => rank(x.b) - rank(y.b) || x.i - y.i).map(v => v.b);
}
