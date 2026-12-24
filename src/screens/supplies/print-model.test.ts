import { expect, it } from "vitest";
import { S, type SupplyCatalog, type SupplyRequest } from "../../entities/supply/model";
import { chunks, invoicePages } from "./print-model";

const catalog: SupplyCatalog = {
 categories: [{ id: 1, name: "Канцелярия", icon: "pen" }, { id: 2, name: "Химия", icon: "spray" }],
 items: Array.from({ length: 60 }, (_, i) => ({ id: i + 1, category_id: i < 24 ? 1 : 2, name: i === 0 ? "Очень длинное название позиции в две строки" : `Позиция ${i + 1}`, unit: "шт", pack: 1, max: 0, note: "", rest_required: false, active: true, kit: 0, photo: "", used: true })),
};
const request = (count: number, more: Partial<SupplyRequest> = {}) => ({
 id: 1001, status: S.submitted, comment: "", lines: Array.from({ length: count }, (_, i) => ({ item_id: i + 1, ordered: 2, to_ship: 2, shipped: null, received: null, picked: false, needed: null, rest: null })), ...more,
}) as SupplyRequest;

it("keeps a short request on one page", () => {
 const { pages, count } = invoicePages(request(5), catalog);
 expect([pages.length, count]).toEqual([1, 5]);
 expect(pages[0][0]).toMatchObject({ kind: "category", name: "Канцелярия", count: 5 });
});
it("carries a long one over with nothing lost and no heading at the foot", () => {
 const { pages, count } = invoicePages(request(60), catalog);
 expect(count).toBe(60);
 expect(pages.length).toBeGreaterThan(2);
 expect(pages.flat().flatMap(r => r.kind === "item" ? [r.no] : [])).toEqual(Array.from({ length: 60 }, (_, i) => i + 1));
 for (const page of pages.slice(0, -1)) {
  expect(page.at(-1)!.kind).toBe("item");
  expect(page.reduce((n, r) => n + r.height, 0)).toBeLessThanOrEqual(25);
 }
});
it("prints what is shipped, without the positions not found", () => {
 const r = request(3, { status: S.shipped });
 r.lines![0].shipped = 0; r.lines![1].shipped = 1; r.lines![2].shipped = 2;
 expect(invoicePages(r, catalog).pages[0].flatMap(v => v.kind === "item" ? [v.quantity] : [])).toEqual([1, 2]);
});
it("splits a list", () => expect(chunks([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]));
