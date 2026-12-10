import { describe, expect, it } from "vitest";
import { arrangeMarkdowns, batchErrors, batchInput, codeLabel, daysLeftLabel, defaultView, discountedPrice, emptyBatch, formatQuantity, parseQuantity, relink, shelfLabel, statusCounts, type BatchDraft, type Markdown } from "./model";

const row = (patch: Partial<Markdown>): Markdown => ({
 id: 1, store_id: "s", store_code: "001", store_name: "Первая", product_id: "p1", code: "ЦБ-1", name: "Форель", barcode: "4607001000011", is_weight: false, price: "549.00",
 quantity: 6, produced: "2026-11-10", expires: "2026-12-01", shelf_life: "", comment: "", status: "pending", discount: null,
 created_by: "Соколов", created_at: "2026-11-28T10:12:00", status_by: "Соколов", status_at: "2026-11-28T10:12:00", photos: [],
 kind: "markdown", reason: "", decision: "", checked_by: "", checked_at: "", ...patch,
});

describe("markdown batch dates", () => {
 const draft = (patch: Partial<BatchDraft>): BatchDraft => ({ ...emptyBatch(), ...patch });
 it("computes the expiry from the production date and the shelf life (days or calendar months)", () => {
  expect(relink(draft({ produced: "2026-11-10", shelf: "15" }), "shelf")).toMatchObject({ expires: "2026-11-25", auto: "expires" });
  expect(relink(draft({ produced: "2026-01-31", shelf: "1", unit: "мес" }), "unit").expires).toBe("2026-03-03");
  expect(relink(draft({ produced: "2026-11-10", shelf: "6", unit: "мес" }), "produced")).toMatchObject({ expires: "2027-05-10", auto: "expires" });
 });
 it("computes the shelf life from two dates, in months when it is exactly N months", () => {
  expect(relink(draft({ produced: "2026-11-10", expires: "2027-02-10" }), "expires")).toMatchObject({ shelf: "3", unit: "мес", auto: "shelf" });
  expect(relink(draft({ produced: "2026-11-10", expires: "2026-11-24" }), "expires")).toMatchObject({ shelf: "14", unit: "сут", auto: "shelf" });
 });
 it("computes the production date from the expiry and the shelf life", () => {
  expect(relink(draft({ expires: "2026-12-01", shelf: "21" }), "expires")).toMatchObject({ produced: "2026-11-10", auto: "produced" });
 });
 it("clears the «авто» mark of a field typed by hand", () => {
  expect(relink(draft({ produced: "2026-11-10", expires: "2026-11-30", auto: "expires" }), "expires").auto).toBe("shelf");
 });
});

describe("markdown form", () => {
 const product = { id: "p1", is_weight: false };
 const ok: BatchDraft = { ...emptyBatch(), produced: "2026-11-10", expires: "2026-12-01", quantity: "3", comment: "Помята упаковка" };
 const opts = { today: "2026-11-29", list: [], photos: 0, mobile: false };
 it("needs a comment from a computer and a photo from a phone", () => {
  expect(batchErrors(ok, product, opts).ok).toBe(true);
  expect(batchErrors({ ...ok, comment: " " }, product, opts).missing).toEqual(["комментарий"]);
  expect(batchErrors({ ...ok, comment: "" }, product, { ...opts, mobile: true }).missing).toEqual(["фото"]);
  expect(batchErrors({ ...ok, comment: "" }, product, { ...opts, mobile: true, photos: 1 }).ok).toBe(true);
 });
 it("checks the dates: not in the future, the expiry after production and not passed", () => {
  expect(batchErrors({ ...ok, produced: "2026-11-30" }, product, opts).wrong).toContain("Дата производства не может быть в будущем");
  expect(batchErrors({ ...ok, expires: "2026-11-05" }, product, opts).wrong).toContain("«Годен до» раньше даты производства");
  expect(batchErrors({ ...ok, expires: "2026-11-28" }, product, opts).wrong).toContain("Срок истёк — это списание, а не уценка");
  expect(batchErrors({ ...ok, expires: "2026-11-29" }, product, opts).ok).toBe(true);
  expect(batchErrors({ ...ok, produced: "", expires: "" }, product, opts).missing).toEqual(["дата производства", "годен до"]);
 });
 it("finds a batch already on markdown; a finished one may be sent again", () => {
  const list = [row({ produced: "2026-11-10", status: "approved" })];
  expect(batchErrors(ok, product, { ...opts, list }).wrong).toEqual(["Эта партия уже на уценке (статус: Согласована)"]);
  expect(batchErrors(ok, product, { ...opts, list: [row({ produced: "2026-11-10", status: "done" })] }).ok).toBe(true);
 });
 it("takes whole pieces and kg with 3 decimals", () => {
  expect(parseQuantity("3", false)).toBe(3);
  expect(parseQuantity("2.5", false)).toBeNull();
  expect(parseQuantity("1,2456", true)).toBe(1.246);
  expect(parseQuantity("0", true)).toBeNull();
  expect(batchErrors({ ...ok, quantity: "1,5" }, product, opts).wrong).toEqual(["Количество — целое число больше нуля"]);
  expect(batchInput({ ...ok, quantity: "1,245", shelf: "21", unit: "сут" }, { id: "p2", is_weight: true }, "s")).toEqual({ store_id: "s", product_id: "p2", quantity: 1.245, produced: "2026-11-10", expires: "2026-12-01", shelf_life: "21 сут", comment: "Помята упаковка" });
 });
});

describe("markdown list", () => {
 const list = [
  row({ id: 1, product_id: "a", status: "approved", expires: "2026-12-05" }),
  row({ id: 2, product_id: "b", status: "pending", expires: "2026-12-03" }),
  row({ id: 3, product_id: "a", status: "pending", expires: "2026-12-01" }),
  row({ id: 4, product_id: "c", status: "done", expires: "2026-11-30" }),
 ];
 it("orders by status, then by the expiry, the most urgent first", () => {
  expect(arrangeMarkdowns(list, "all", defaultView).map(v => v.id)).toEqual([3, 2, 1, 4]);
  expect(arrangeMarkdowns(list, "all", { ...defaultView, dir: -1 }).map(v => v.id)).toEqual([2, 3, 1, 4]);
 });
 it("keeps the rows of one product together", () => {
  expect(arrangeMarkdowns(list, "all", { ...defaultView, group: "product" }).map(v => v.id)).toEqual([4, 3, 1, 2]);
 });
 it("filters and counts by status", () => {
  expect(arrangeMarkdowns(list, "pending", defaultView).map(v => v.id)).toEqual([3, 2]);
  expect(statusCounts(list)).toEqual({ pending: 2, approved: 1, rejected: 0, done: 1 });
 });
});

describe("markdown labels", () => {
 it("shows weighed goods by PLU and quantities in kg", () => {
  expect(codeLabel({ barcode: "2_1023400000_", is_weight: true })).toBe("Весовой · PLU 10234");
  expect(codeLabel({ barcode: "4607001000011", is_weight: false })).toBe("Штрихкод 4607001000011");
  expect(formatQuantity(1.245, true)).toBe("1,245 кг");
  expect(formatQuantity(6, false)).toBe("6 шт");
 });
 it("rounds the price after the discount down to whole rubles, never above the discount", () => {
  expect(discountedPrice(549, 30)).toBe(384);
  expect(discountedPrice(199, 30)).toBe(139);
  expect(discountedPrice(36.9, 30)).toBe(25);
  expect(discountedPrice(100, 30)).toBe(70);
 });
 it("counts the days left and shows the shelf life", () => {
  expect(daysLeftLabel("2026-12-01", "2026-11-29")).toBe("2 дня");
  expect(daysLeftLabel("2026-11-28", "2026-11-29")).toBe("истёк");
  expect(shelfLabel({ shelf_life: "", produced: "2026-11-10", expires: "2027-05-10" })).toBe("6 мес");
  expect(shelfLabel({ shelf_life: "15 сут", produced: "", expires: "" })).toBe("15 сут");
 });
});
