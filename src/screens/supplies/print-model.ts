import { byCategory, rowsOf, S, type SupplyCatalog, type SupplyRequest, type SupplyRow } from "../../entities/supply/model";

// The invoices are printed two on a landscape A4 sheet: a long request goes on to the next half of a sheet. The heights are
// counted in the rows of the table.
const PAGE_ROWS = 25, LAST_ROWS = 22, NAME_LENGTH = 40, COMMENT_LENGTH = 72;
export type InvoiceRow = { kind: "category"; name: string; count: number; height: number } | { kind: "item"; no: number; row: SupplyRow; quantity: number; height: number };

const height = (rows: InvoiceRow[]) => rows.reduce((n, r) => n + r.height, 0);
export function invoicePages(r: SupplyRequest, catalog: SupplyCatalog): { pages: InvoiceRow[][]; count: number } {
 // What leaves the store house: shipped once the request is sent, before it — to ship.
 const amount = ({ line }: SupplyRow) => r.status > S.picking ? line.shipped ?? 0 : line.to_ship;
 let no = 0;
 const left: InvoiceRow[] = byCategory(rowsOf(r.lines, catalog).filter(row => amount(row) > 0), catalog, row => row.item).flatMap(({ category, list }) => [
  { kind: "category" as const, name: category.name, count: list.length, height: 1 },
  ...list.map(row => ({ kind: "item" as const, no: ++no, row, quantity: amount(row), height: row.item.name.length > NAME_LENGTH ? 2 : 1 })),
 ]);
 // The comment and the signatures take the room of the last page.
 const comment = r.comment ? Math.ceil((r.comment.length + "Комментарий: ".length) / COMMENT_LENGTH) : 0, pages: InvoiceRow[][] = [];
 while (height(left) + comment > LAST_ROWS && left.length > 3) {
  const page: InvoiceRow[] = [];
  while (left.length > 3 && height(page) + left[0].height <= PAGE_ROWS) page.push(left.shift()!);
  // The heading of a category is not left at the foot of a page.
  while (page.length > 1 && page[page.length - 1].kind === "category") left.unshift(page.pop()!);
  pages.push(page);
 }
 pages.push(left);
 return { pages, count: no };
}
export const chunks = <T,>(list: readonly T[], size: number) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));
