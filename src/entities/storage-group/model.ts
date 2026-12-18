// Storage groups: the conditions a product must be kept in (a temperature range or no cooling). Products
// come from 1C; the groups and the group of a product are stored in RMS (see RMS docs/storage_groups.md).
// default_type_id — the equipment type the products of the group go to in a store (null — not set); type_ids — the
// equipment types allowed for the group, set by hand (the default type is one of them).
export type StorageGroup = { id: number; name: string; note: string; icon: StorageIcon; temp_min: number | null; temp_max: number | null; default_type_id: number | null; type_ids: number[]; products: number; active: number };
// type_ids left out — the allowed types are kept as they are.
export type StorageGroupInput = Pick<StorageGroup, "name" | "note" | "icon" | "temp_min" | "temp_max" | "default_type_id"> & { type_ids?: number[] };
// A group to save as it is, with some changes (its allowed types, its default type).
export const groupAsInput = (g: StorageGroup, patch: Partial<StorageGroupInput> = {}): StorageGroupInput =>
 ({ name: g.name, note: g.note, icon: g.icon, temp_min: g.temp_min, temp_max: g.temp_max, default_type_id: g.default_type_id, type_ids: g.type_ids, ...patch });
// active — the active assortment: stock above zero in at least one store.
// A product with its storage group (null — none): its own one (own — set by hand, a group or none) or else the group of
// the product hierarchy (hierarchy_group_id — of the nearest node above the product with one). hierarchy_id — the node of
// the own product hierarchy, loaded in the administration (null — not in it). An RMS before the hierarchy sends only the own group.
export type StorageProduct = { id: string; code: string; name: string; thermal_mode: boolean; active: boolean; storage_group_id: number | null; own?: boolean; hierarchy_group_id?: number | null; hierarchy_id?: string | null };
// A node of the own product hierarchy (in the order of the tree) with the storage group it gives its products (null —
// the group of the node above); parent_id null — a root; marked — marked for deletion in 1C.
export type HierarchyNode = { id: string; parent_id: string | null; code: string; name: string; level: number; marked: boolean; storage_group_id: number | null };

export const maxGroupNameLength = 60;
export const maxGroupNoteLength = 200;
export const minTemp = -60;
export const maxTemp = 40;

// The icon set of the equipment prototype; RMS accepts only these keys.
export const storageIcons = {
 caviar: ["Икра", "<circle cx=\"8\" cy=\"15.5\" r=\"3.2\"/><circle cx=\"16\" cy=\"15.5\" r=\"3.2\"/><circle cx=\"12\" cy=\"8.5\" r=\"3.2\"/>"],
 can: ["Консервы", "<ellipse cx=\"12\" cy=\"6\" rx=\"7\" ry=\"2.5\"/><path d=\"M5 6v12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5V6\"/><path d=\"M5 12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5\"/>"],
 snow: ["Заморозка", "<path d=\"M12 2v20M3.5 7l17 10M20.5 7l-17 10M9 3.5 12 6l3-2.5M9 20.5l3-2.5 3 2.5M3.3 11.2l3.5 1-1 3.4M20.7 11.2l-3.5 1 1 3.4\"/>"],
 fish: ["Рыба", "<path d=\"M2.5 12c3-5 9.5-6.5 13.5-3l5-3v12l-5-3c-4 3.5-10.5 2-13.5-3z\"/><circle cx=\"7.5\" cy=\"11\" r=\"1\"/>"],
 bag: ["Сухая полка", "<path d=\"M5 8h14l-1.2 12H6.2zM9 8V6.5a3 3 0 0 1 6 0V8\"/>"],
 drop: ["Охлаждение", "<path d=\"M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z\"/>"],
 therm: ["Температура", "<path d=\"M10 14V5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0z\"/><path d=\"M12 9v7\"/>"],
 shrimp: ["Морепродукты", "<path d=\"M18 6c-4-2-10-1-12 4-1.5 4 1 8 5 8 2 0 3-1.5 2-3s-3-1-3.5-2.5C9 10 11 8 14 8.5\"/><path d=\"M18 6l2.5-2M18 6l1 3M5 15l-2.5 2\"/>"],
} as const;
export type StorageIcon = keyof typeof storageIcons;
export const storageIconKeys = Object.keys(storageIcons) as StorageIcon[];

// −6, +4, 0, −1,5: a sign except for zero and a decimal comma.
export function formatTemp(value: number) {
 return `${value > 0 ? "+" : value < 0 ? "−" : ""}${String(Math.abs(value)).replace(".", ",")}`;
}
export function storageConditions(group: Pick<StorageGroup, "temp_min" | "temp_max">) {
 return group.temp_min === null || group.temp_max === null ? "без охлаждения" : `${formatTemp(group.temp_min)}…${formatTemp(group.temp_max)} °C`;
}

// The editor form keeps the temperatures as typed; the input is built only when it is valid.
export type GroupDraft = { name: string; note: string; icon: StorageIcon; dry: boolean; min: string; max: string; defaultType: number | null };
export function groupDraft(group?: StorageGroup): GroupDraft {
 if (!group) return { name: "", note: "", icon: "drop", dry: false, min: "0", max: "6", defaultType: null };
 const dry = group.temp_min === null || group.temp_max === null;
 return { name: group.name, note: group.note, icon: group.icon, dry, min: dry ? "0" : String(group.temp_min), max: dry ? "6" : String(group.temp_max), defaultType: group.default_type_id };
}
// The conditions the editor form describes, or null while the temperatures are not valid.
export function draftConditions(draft: GroupDraft): { temp_min: number | null; temp_max: number | null } | null {
 if (draft.dry) return { temp_min: null, temp_max: null };
 const min = parseTemp(draft.min), max = parseTemp(draft.max);
 return min === null || max === null || min > max ? null : { temp_min: min, temp_max: max };
}
function parseTemp(value: string) {
 const text = value.trim().replace(",", ".").replace("−", "-");
 if (!/^[-+]?\d+(\.\d)?$/.test(text)) return null;
 const number = Number(text);
 return number >= minTemp && number <= maxTemp ? number : null;
}
export function groupInput(draft: GroupDraft, groups: StorageGroup[], id: number | null): { input: StorageGroupInput } | { error: string } {
 const name = draft.name.trim(), note = draft.note.trim();
 if (!name) return { error: "Укажите название группы." };
 if (name.length > maxGroupNameLength) return { error: `Название — не длиннее ${maxGroupNameLength} символов.` };
 if (groups.some(g => g.id !== id && g.name.trim().toLowerCase() === name.toLowerCase())) return { error: "Группа с таким названием уже есть." };
 if (note.length > maxGroupNoteLength) return { error: `Описание — не длиннее ${maxGroupNoteLength} символов.` };
 if (draft.dry) return { input: { name, note, icon: draft.icon, temp_min: null, temp_max: null, default_type_id: draft.defaultType } };
 const min = parseTemp(draft.min), max = parseTemp(draft.max);
 if (min === null || max === null) return { error: `Температура — число от ${formatTemp(minTemp)} до ${formatTemp(maxTemp)} °C, не больше одного знака после запятой.` };
 if (min > max) return { error: "Температура «от» не может быть выше температуры «до»." };
 return { input: { name, note, icon: draft.icon, temp_min: min, temp_max: max, default_type_id: draft.defaultType } };
}

// Group filter of the products tab: any group, one group or products without a group.
export type GroupFilter = "all" | "none" | number;
// nodes — the products of these nodes of the hierarchy only (a node with the nodes below it).
export type ProductFilter = { query: string; group: GroupFilter; activeOnly: boolean; nodes?: Set<string> | null };
export function filterProducts(products: StorageProduct[], filter: ProductFilter) {
 const query = filter.query.trim().toLowerCase();
 return products.filter(p => (filter.group === "all" || (filter.group === "none" ? p.storage_group_id === null : p.storage_group_id === filter.group))
  && (!filter.nodes || (p.hierarchy_id != null && filter.nodes.has(p.hierarchy_id)))
  && (!filter.activeOnly || p.active) && (!query || `${p.name} ${p.code}`.toLowerCase().includes(query)));
}
// Counts of the summary tiles: the active assortment, with and without a group.
export function assortmentCounts(products: StorageProduct[]) {
 const active = products.filter(p => p.active);
 const grouped = active.filter(p => p.storage_group_id !== null).length;
 return { all: products.length, active: active.length, grouped, ungrouped: active.length - grouped };
}
export function plural(n: number, one: string, few: string, many: string) {
 const m = n % 10, h = n % 100;
 return m === 1 && h !== 11 ? one : m >= 2 && m <= 4 && (h < 10 || h >= 20) ? few : many;
}

// The product hierarchy: the nodes by id and the children of every node (null — the roots), in the order of the tree.
export function hierarchyIndex(nodes: HierarchyNode[], byName = false) {
 const byID = new Map(nodes.map(n => [n.id, n]));
 const children = new Map<string | null, HierarchyNode[]>();
 for (const n of nodes) { const key = n.parent_id !== null && byID.has(n.parent_id) ? n.parent_id : null; children.set(key, [...(children.get(key) ?? []), n]); }
 // byName: the siblings by name, as in the prototype («01. …», «02. …», «10. …» of 1C — by number); else in the order of 1C.
 if (byName) for (const list of children.values()) list.sort((a, b) => nodeName(a).localeCompare(nodeName(b), "ru", { numeric: true }));
 return { byID, children };
}
// The levels of the prototype by the depth in the tree: a category, a product group, a subgroup (deeper — subgroups too).
export const levelName = (depth: number) => depth <= 0 ? "категория" : depth === 1 ? "товарная группа" : "подгруппа";
// The three selects of the filter of the products (a category → a product group → a subgroup) by the node chosen: the
// node of each level on its path (a subgroup — the node itself when it is deeper than a product group) and the options:
// the product groups of the category chosen (all of them without one), the subgroups under the group or the category
// chosen (all of them without one); depth — for the indent of the deeper subgroups.
export function hierarchyFilter(id: string, index: HierarchyIndex) {
 const path: HierarchyNode[] = [];
 for (let n = id ? index.byID.get(id) : undefined; n && path.length < 50; n = parentOf(n, index)) path.unshift(n);
 const chain = { category: path[0]?.id ?? "", group: path[1]?.id ?? "", subgroup: path.length > 2 ? path[path.length - 1].id : "" };
 const all = treeRows(index, new Set(index.byID.keys()));
 const under = (root: string) => { const set = subtree(root, index); return (r: TreeRow) => set.has(r.node.id); };
 const inCategory = chain.category ? under(chain.category) : () => true, inBase = chain.group || chain.category ? under(chain.group || chain.category) : () => true;
 return { ...chain, categories: index.children.get(null) ?? [], groups: all.filter(r => r.depth === 1 && inCategory(r)).map(r => r.node),
  subgroups: all.filter(r => r.depth >= 2 && inBase(r)) };
}
export type HierarchyIndex = ReturnType<typeof hierarchyIndex>;
const parentOf = (n: HierarchyNode, index: HierarchyIndex) => n.parent_id === null ? undefined : index.byID.get(n.parent_id);
// The name of a node of 1C («001. ГОТОВАЯ ПРОДУКЦИЯ » — without the spaces around).
export const nodeName = (n: Pick<HierarchyNode, "name" | "code">) => n.name.trim() || n.code;
// The group a node takes from above (the nearest node above with a group; null — none).
export function groupAbove(node: HierarchyNode, index: HierarchyIndex): number | null {
 for (let p = parentOf(node, index), depth = 0; p && depth < 50; p = parentOf(p, index), depth++) if (p.storage_group_id !== null) return p.storage_group_id;
 return null;
}
// The group a node gives its products: its own or the one from above.
export const nodeGroup = (node: HierarchyNode, index: HierarchyIndex) => node.storage_group_id ?? groupAbove(node, index);
// The node with the nodes below it.
export function subtree(id: string, index: HierarchyIndex): Set<string> {
 const out = new Set<string>(), stack = [id];
 while (stack.length) { const v = stack.pop()!; if (out.has(v)) continue; out.add(v); for (const c of index.children.get(v) ?? []) stack.push(c.id); }
 return out;
}
// The path of a node from the root: «Икра › Икра красная».
export function nodePath(id: string | null | undefined, index: HierarchyIndex): string {
 const names: string[] = [];
 for (let n = id ? index.byID.get(id) : undefined; n && names.length < 50; n = parentOf(n, index)) names.unshift(nodeName(n));
 return names.join(" › ");
}
// The figures of every node with the nodes below it: active — the products of the active assortment, manual — the
// products whose group is set by hand and differs from the hierarchy, ungrouped — the active ones without a group.
export type NodeStats = { active: number; manual: number; ungrouped: number };
export function hierarchyStats(products: StorageProduct[], index: HierarchyIndex): Map<string, NodeStats> {
 const out = new Map<string, NodeStats>();
 for (const p of products) {
  if (!p.hierarchy_id) continue;
  const manual = !!p.own && p.storage_group_id !== (p.hierarchy_group_id ?? null);
  for (let n = index.byID.get(p.hierarchy_id), depth = 0; n && depth < 50; n = parentOf(n, index), depth++) {
   const v = out.get(n.id) ?? { active: 0, manual: 0, ungrouped: 0 };
   if (p.active) v.active++;
   if (manual) v.manual++;
   if (p.active && p.storage_group_id === null) v.ungrouped++;
   out.set(n.id, v);
  }
 }
 return out;
}
// The rows of the tree: the roots and the children of the open nodes, with their depth.
export type TreeRow = { node: HierarchyNode; depth: number; leaf: boolean };
export function treeRows(index: HierarchyIndex, open: Set<string>): TreeRow[] {
 const rows: TreeRow[] = [];
 const walk = (parent: string | null, depth: number) => {
  for (const n of index.children.get(parent) ?? []) {
   const kids = index.children.get(n.id) ?? [];
   rows.push({ node: n, depth, leaf: !kids.length });
   if (kids.length && open.has(n.id) && depth < 50) walk(n.id, depth + 1);
  }
 };
 walk(null, 0);
 return rows;
}
// The nodes with nodes below them (for «Раскрыть все»).
export const branchIDs = (index: HierarchyIndex) => [...index.children.keys()].filter((k): k is string => k !== null);
// The choice of the group of a product: by the hierarchy, a group set by hand or none set by hand.
export type ProductChoice = "inherit" | "none" | number;
export const productChoice = (p: StorageProduct): ProductChoice => !p.own ? "inherit" : p.storage_group_id ?? "none";
