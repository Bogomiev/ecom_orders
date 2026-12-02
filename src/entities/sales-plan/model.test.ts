import { describe, expect, it } from "vitest";
import { amountOf, findStore, monthProgress, networkDays, planTone, plural, parseCellAmount, parseSheet, planIndex, sheetLayout, sumDays, templateRows, thousands, type PlanDays, type PlanStore, type PlanYear } from "./model";
import { dayBar, depth, total, type SalesDay } from "./sales";
import { readCsv, readSheet, readXlsx, writeXlsx } from "./xlsx";

const stores: PlanStore[] = [
 { id: "a", code: "10001", name: "01_Рогожский рынок (СИД)" },
 { id: "b", code: "10056", name: "56_Астраханский пер. (СИД)" },
 { id: "c", code: "1101", name: "1101_Яна Фабрициуса (СИД)" },
 { id: "d", code: "8011", name: "8011_Гризодубовой (ИП Шевляков)" },
];

// A zip of deflated entries, the way Excel writes them.
async function deflatedZip(files: [string, string][]) {
 const enc = new TextEncoder(), parts: Uint8Array[] = [], dir: Uint8Array[] = [];
 let offset = 0;
 for (const [name, text] of files) {
  const n = enc.encode(name);
  const data = new Uint8Array(await new Response(new Blob([enc.encode(text)]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer());
  const head = new Uint8Array(30 + n.length), h = new DataView(head.buffer);
  h.setUint32(0, 0x04034b50, true); h.setUint16(8, 8, true); h.setUint32(18, data.length, true); h.setUint16(26, n.length, true); head.set(n, 30);
  const entry = new Uint8Array(46 + n.length), e = new DataView(entry.buffer);
  e.setUint32(0, 0x02014b50, true); e.setUint16(10, 8, true); e.setUint32(20, data.length, true); e.setUint16(28, n.length, true); e.setUint32(42, offset, true); entry.set(n, 46);
  parts.push(head, data); dir.push(entry); offset += head.length + data.length;
 }
 const size = dir.reduce((a, b) => a + b.length, 0), end = new Uint8Array(22), v = new DataView(end.buffer);
 v.setUint32(0, 0x06054b50, true); v.setUint16(10, files.length, true); v.setUint32(12, size, true); v.setUint32(16, offset, true);
 const out = new Uint8Array(offset + size + 22);
 let at = 0;
 for (const p of [...parts, ...dir, end]) { out.set(p, at); at += p.length; }
 return out;
}

describe("xlsx", () => {
 it("reads back the template it writes", async () => {
  const bytes = writeXlsx("Мар 2026", templateRows(stores), [8, 34, 18]);
  const sheet = await readXlsx(bytes);
  expect(sheet[0]).toEqual(["Код", "Магазин", "План продаж, ₽"]);
  expect(sheet[2]).toEqual(["10056", "56_Астраханский пер. (СИД)"]);
  expect(sheet).toHaveLength(5);
 });
 it("reads a deflated workbook with shared strings, gaps and the sheet named in the workbook", async () => {
  const bytes = await deflatedZip([
   ["xl/workbook.xml", `<workbook><sheets><sheet name="План" sheetId="1" r:id="rId3"/></sheets></workbook>`],
   ["xl/_rels/workbook.xml.rels", `<Relationships><Relationship Id="rId3" Type="x" Target="worksheets/plan.xml"/></Relationships>`],
   ["xl/sharedStrings.xml", `<sst><si><t>Магазин</t></si><si><r><t>План, </t></r><r><t xml:space="preserve">₽</t></r></si><si><t>Рогожский &amp; Ко</t></si></sst>`],
   ["xl/worksheets/plan.xml", `<worksheet><sheetData><row r="2"><c r="B2" t="s"><v>0</v></c><c r="D2" t="s"><v>1</v></c></row><row r="3"><c r="B3" t="s"><v>2</v></c><c r="D3"><v>3100000.5</v></c></row><row r="4"><c r="A4" t="inlineStr"><is><t>Итого</t></is></c></row></sheetData></worksheet>`],
  ]);
  const sheet = await readSheet("План.XLSX", bytes);
  expect(sheet[0]).toEqual([]);
  expect(sheet[1]).toEqual(["", "Магазин", "", "План, ₽"]);
  expect(sheet[2]).toEqual(["", "Рогожский & Ко", "", 3100000.5]);
  expect(sheet[3]).toEqual(["Итого"]);
 });
 it("reads csv in Windows-1251 and UTF-8 and refuses .xls", async () => {
  expect(readCsv("Код;Магазин;План\r\n56;\"Астраханский; пер.\";\"4 000 000,00\"\n")).toEqual([["Код", "Магазин", "План"], ["56", "Астраханский; пер.", "4 000 000,00"]]);
  const cp1251 = new Uint8Array([0xca, 0xee, 0xe4, 0x2c, 0x31]); // «Код,1»
  expect(await readSheet("plan.csv", cp1251)).toEqual([["Код", "1"]]);
  expect(await readSheet("plan.csv", new TextEncoder().encode("﻿Код,2"))).toEqual([["Код", "2"]]);
  await expect(readSheet("plan.xls", new Uint8Array())).rejects.toThrow(".xlsx");
  await expect(readSheet("plan.pdf", new Uint8Array())).rejects.toThrow("Excel");
  await expect(readXlsx(new Uint8Array([1, 2, 3]))).rejects.toThrow();
 });
});

describe("plan rows", () => {
 it("finds a store by its code, number or name", () => {
  expect(findStore(stores, "10056", "")?.id).toBe("b");
  expect(findStore(stores, "56", "")?.id).toBe("b");
  expect(findStore(stores, "056", "")?.id).toBe("b");
  expect(findStore(stores, "", "56_Астраханский пер. (СИД)")?.id).toBe("b");
  expect(findStore(stores, "", "Астраханский пер.")?.id).toBe("b");
  expect(findStore(stores, "", "рогожский рынок")?.id).toBe("a");
  expect(findStore(stores, "1101", "")?.id).toBe("c");
  expect(findStore(stores, "", "Гризодубовой")?.id).toBe("d");
  expect(findStore(stores, "77", "")).toBeUndefined();
  expect(findStore(stores, "", "Подольск")).toBeUndefined();
 });
 it("reads the rows under the header and checks them", () => {
  const rows = parseSheet([
   ["План продаж на март 2026"], [],
   ["Код", "Магазин", "План, ₽"],
   ["56", "Астраханский пер.", "4 100 000,00"],
   [1, "Рогожский рынок", 3_200_000.4],
   ["01", "Подольск", 3_200_000],
   ["1101", "", ""],
   ["", "56_Астраханский пер. (СИД)", 5],
   ["", "Итого", 10_500_000],
  ], stores);
  expect(rows.map(r => [r.line, r.status, r.store?.id, r.amount])).toEqual([
   [4, "ok", "b", 4_100_000], [5, "ok", "a", 3_200_000], [6, "mismatch", "a", 3_200_000], [7, "noAmount", "c", null], [8, "duplicate", "b", 5], [9, "total", undefined, 10_500_000],
  ]);
 });
 it("takes the plan of the month and its periods from a sheet of plans and forecasts", () => {
  // The layout of «ПЛАН декабрь 2026»: facts, the plan of the last month, a forecast, the periods, the plan.
  const sheet = [
   ["Магазин", "Магазин название LFL", "Факт ноябрь 2025", "ПЛАН ноябрь 2026", "План декабрь 26 (прогноз ноябрь x3)", "*1-17", "в день до 17го", "*18-31", "в день с 18 по 31", "План декабрь 26 по сети"],
   ["01_Рогожский рынок (СИД)", "Рогожский рынок", 1276295.66, 3500000, 9647827.1, 2573177.6, 151363.4, 5595640.2, 399688.6, 8168817.8],
   ["", "", 21984701.9, 35850000, 82127119.6, 21904172.1, 1288480.7, 49062546.2, 3504467.6, 69537054.2],
   ["Магазин"],
   ["8011_Гризодубовой (ИП Шевляков)", "Гризодубовой", 2987519.6, 3700000, 8777441, 2353563.7, 138444.9, 5118067, 365576.2, 7471630.6],
   ["Общая сумма", "", "", 424165000, 1112125223.8, 297045000, 17473235.3, 647384664.1, 46241761.7, 943000000],
  ];
  const december = sheetLayout(sheet, { year: 2026, month: 12 });
  expect(december.valueCol).toBe(9);
  expect(december.periods.map(p => [p.from, p.to, p.col])).toEqual([[1, 17, 5], [18, 31, 7]]);
  const rows = parseSheet(sheet, stores, december);
  expect(rows.map(r => [r.line, r.status, r.store?.id, r.amount])).toEqual([[2, "ok", "a", 8168818], [5, "ok", "d", 7471631], [6, "total", undefined, 943000000]]);
  expect(rows[0].periods).toEqual([{ from: 1, to: 17, amount: 2573178 }, { from: 18, to: 31, amount: 5595640 }]);
  // The plan of November is the column naming it; the periods do not fit a month of 30 days.
  const november = sheetLayout(sheet, { year: 2026, month: 11 });
  expect([november.valueCol, november.periods]).toEqual([3, []]);
  // A column chosen by hand.
  expect(parseSheet(sheet, stores, sheetLayout(sheet, { year: 2026, month: 12 }, 4))[0].amount).toBe(9647827);
  expect(december.columns.map(c => c.index)).toEqual([2, 3, 4, 6, 8, 9]);
 });
 it("takes the last number of a row without a header", () => {
  expect(parseSheet([["10056", "Астраханский", 4_000_000]], stores).map(r => [r.status, r.store?.id, r.amount])).toEqual([["ok", "b", 4_000_000]]);
 });
 it("reads amounts of cells", () => {
  expect(amountOf("4 000 000,50 ₽")).toBe(4_000_000.5);
  expect(amountOf("3 100 000 руб.")).toBe(3_100_000);
  expect(amountOf("нет")).toBeNull();
  expect(parseCellAmount("3 300")).toBe(3_300_000);
  expect(parseCellAmount("3300000")).toBe(3_300_000);
  expect(parseCellAmount(" ")).toBeNull();
  expect(parseCellAmount("0")).toBeUndefined();
  expect(parseCellAmount("abc")).toBeUndefined();
  expect([1, 3, 5, 11, 21, 104].map(n => plural(n, ["магазин", "магазина", "магазинов"]))).toEqual(["1 магазин", "3 магазина", "5 магазинов", "11 магазинов", "21 магазин", "104 магазина"]);
  expect(thousands(3_149_600)).toBe("3\u00A0150");
 });
 it("indexes the plans of a year", () => {
  const year = { year: 2026, stores, months: [], current: "2026-03-05", plans: [
   { store_id: "a", month: 3, amount: 100, file_amount: 100, edited_by: "", edited_at: "" },
   { store_id: "b", month: 3, amount: null, file_amount: 50, edited_by: "x", edited_at: "2026-03-05T10:00:00" },
  ] } as PlanYear;
  const index = planIndex(year);
  expect(index.get("b", 3)?.file_amount).toBe(50);
  expect(index.totals[2]).toBe(100);
  expect(index.counts[2]).toBe(1);
 });
});

describe("sales of a day", () => {
 const day = (plan: number | null, retail: number, ecom: number): SalesDay => ({ date: "2026-11-30", plan, retail: { sum: retail, count: 10, lines: 46 }, ecom: { sum: ecom, count: 2, lines: 8 }, report: null });
 it("draws the bar against the plan and the usual pace", () => {
  expect(dayBar(day(1000, 300, 200), 0.84)).toEqual({ retail: 30, ecom: 20, done: 0.5, usual: 84, plan: null });
  const over = dayBar(day(1000, 1000, 250), null);
  expect(over.done).toBe(1.25);
  expect(over.plan).toBe(80);
  expect(over.usual).toBeNull();
  expect(dayBar(day(null, 0, 0), 0.5)).toEqual({ retail: 0, ecom: 0, done: null, usual: null, plan: null });
 });
 it("totals the channels and the depth of a receipt", () => {
  expect(total(day(null, 1, 2))).toEqual({ sum: 3, count: 12, lines: 54 });
  expect(depth({ sum: 0, count: 10, lines: 46 })).toBe("4,6");
  expect(depth({ sum: 0, count: 0, lines: 0 })).toBe("—");
 });
});

describe("the month by day", () => {
 it("tells the days that are over and today", () => {
  const m = (current: string) => monthProgress({ year: 2026, month: 12, days: 31, current });
  expect(m("2026-12-05")).toEqual({ done: 4, today: 5 });
  expect(m("2026-11-30")).toEqual({ done: 0, today: 0 });
  expect(m("2027-01-01")).toEqual({ done: 31, today: 0 });
 });
 it("rates a day against its plan", () => {
  expect([planTone(100, 100), planTone(91, 100), planTone(50, 100), planTone(50, null), planTone(5, 0)]).toEqual(["good", "warn", "bad", "", ""]);
 });
 it("adds the stores up by day", () => {
  const days: PlanDays = { year: 2026, month: 2, days: 2, current: "2026-02-02", stores: [
   { store_id: "a", plan: [100, 200], retail: [80, 0], ecom: [20, 5] },
   { store_id: "b", plan: null, retail: [10, 10], ecom: [0, 0] },
  ] };
  expect(networkDays(days)).toEqual({ fact: [110, 15], plan: [100, 200], retail: [90, 10], ecom: [20, 5] });
  expect([sumDays(days.stores[0].plan, 1), sumDays(null, 2)]).toEqual([100, 0]);
 });
});
