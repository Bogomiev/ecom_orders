import { nodeName, subtree, type HierarchyIndex, type HierarchyNode } from "../storage-group/model";

// The filter of products by a classifier (category → group → subgroup), one for every page: a tree with a search where a
// node is chosen with everything below it. A choice is the id of a node, ALL or OUTSIDE.
export const ALL = "";
// The products outside the classifier (no node, or one that is not in it).
export const OUTSIDE = "-";

// The number of products of every node with the nodes below it (ALL — of all of them, OUTSIDE — outside the classifier)
// by the node of each product.
export function classifierCounts(leaves: Iterable<string | null | undefined>, index: HierarchyIndex): Map<string, number> {
 const out = new Map<string, number>(), add = (id: string) => out.set(id, (out.get(id) ?? 0) + 1);
 for (const leaf of leaves) {
  add(ALL);
  let n = leaf ? index.byID.get(leaf) : undefined;
  if (!n) { add(OUTSIDE); continue; }
  for (let depth = 0; n && depth < 50; depth++) { add(n.id); n = n.parent_id === null ? undefined : index.byID.get(n.parent_id); }
 }
 return out;
}

// Whether the node of a product is under the choice.
export function classifierMatch(choice: string, index: HierarchyIndex): (leaf: string | null | undefined) => boolean {
 if (choice === ALL) return () => true;
 if (choice === OUTSIDE) return leaf => !leaf || !index.byID.has(leaf);
 const nodes = subtree(choice, index);
 return leaf => !!leaf && nodes.has(leaf);
}

// The nodes above a node, the root first.
export function classifierPath(id: string, index: HierarchyIndex): HierarchyNode[] {
 const path: HierarchyNode[] = [];
 for (let n = index.byID.get(id); n && path.length < 50; n = n.parent_id === null ? undefined : index.byID.get(n.parent_id)) path.unshift(n);
 return path.slice(0, -1);
}

const fold = (v: string) => v.toLowerCase().replace(/ё/g, "е");
// Where the query is in a name ([start, end]; null — it is not).
export function classifierHit(name: string, query: string): [number, number] | null {
 const q = fold(query.trim()), at = q ? fold(name).indexOf(q) : -1;
 return at < 0 ? null : [at, at + q.length];
}

// The rows of the tree. Without a query a node is closed until it is toggled. With one the nodes found are shown with
// the nodes above them (opened to the found ones) and those below (closed); toggled turns a node the other way.
export type ClassifierRow = { node: HierarchyNode; depth: number; branch: boolean; open: boolean };
export function classifierRows(index: HierarchyIndex, query: string, toggled: Set<string>): ClassifierRow[] {
 const searching = query.trim() !== "";
 const walk = (parent: string | null, depth: number, above: boolean): { rows: ClassifierRow[]; hit: boolean } => {
  const rows: ClassifierRow[] = [];
  let hit = false;
  if (depth < 50) for (const node of index.children.get(parent) ?? []) {
   const own = searching && classifierHit(nodeName(node), query) !== null, below = walk(node.id, depth + 1, above || own);
   if (searching && !above && !own && !below.hit) continue;
   const branch = (index.children.get(node.id) ?? []).length > 0, open = branch && below.hit !== toggled.has(node.id);
   rows.push({ node, depth, branch, open });
   if (open) rows.push(...below.rows);
   hit ||= own || below.hit;
  }
  return { rows, hit };
 };
 return walk(null, 0, false).rows;
}
