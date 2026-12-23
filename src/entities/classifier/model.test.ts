import { expect, it } from "vitest";
import { hierarchyIndex, type HierarchyNode } from "../storage-group/model";
import { ALL, OUTSIDE, classifierCounts, classifierHit, classifierMatch, classifierPath, classifierRows } from "./model";

const node = (id: string, parent_id: string | null, name: string): HierarchyNode => ({ id, parent_id, name, code: "", level: 0, marked: false, storage_group_id: null });
const tree = hierarchyIndex([node("f", null, "Рыба"), node("s", "f", "Солёная рыба"), node("t", "s", "Сёмга"), node("k", "s", "Кета"), node("c", null, "Икра"), node("r", "c", "Красная")]);
const rows = (q: string, ...toggled: string[]) => classifierRows(tree, q, new Set(toggled)).map(r => `${"-".repeat(r.depth)}${r.node.id}${r.open ? "+" : ""}`);

it("counts the products of a node with the nodes below, all and outside the classifier", () => {
 const n = classifierCounts(["t", "t", "k", "f", "r", null, "gone"], tree);
 expect([ALL, "f", "s", "t", "c", OUTSIDE].map(id => n.get(id))).toEqual([7, 4, 3, 2, 1, 2]);
});
it("chooses a node with everything below, all or those outside", () => {
 const pick = (choice: string) => ["t", "f", "r", null, "gone"].filter(classifierMatch(choice, tree));
 expect(pick(ALL)).toEqual(["t", "f", "r", null, "gone"]);
 expect(pick("f")).toEqual(["t", "f"]);
 expect(pick("s")).toEqual(["t"]);
 expect(pick(OUTSIDE)).toEqual([null, "gone"]);
});
it("opens the levels by hand", () => {
 expect(rows("")).toEqual(["f", "c"]);
 expect(rows("", "f")).toEqual(["f+", "-s", "c"]);
 expect(rows("", "f", "s")).toEqual(["f+", "-s+", "--t", "--k", "c"]);
 expect(classifierPath("t", tree).map(n => n.id)).toEqual(["f", "s"]);
});
it("finds the levels with those above opened and those below closed", () => {
 expect(rows("семга")).toEqual(["f+", "-s+", "--t"]);
 expect(rows("солен")).toEqual(["f+", "-s"]);
 // A found level opens to show what is in it, an opened one closes.
 expect(rows("солен", "s")).toEqual(["f+", "-s+", "--t", "--k"]);
 expect(rows("семга", "f")).toEqual(["f"]);
 expect(rows("краб")).toEqual([]);
 expect(classifierHit("Солёная рыба", " ЕНАЯ ")).toEqual([3, 7]);
});
