import { describe, expect, it } from "vitest";
import { labelBody, labelPayload, labelSheets, labelSvg, qrPath, type LabelData } from "./label";

const cooled: LabelData = { id: 42, code: "ХШ-2", color: "teal", type: "Холодильный шкаф", group: { name: "Охлаждённая гастрономия", icon: "can" },
 mode: { set: 2, lo: 0, hi: 4, alarm_lo: -2, alarm_hi: 6, delay: 30 }, store: "10056", place: "У кассы" };

describe("equipment label", () => {
 it("holds the id of the unit in the QR code", () => {
  expect(labelPayload(42)).toBe("EQ-42");
  const svg = labelSvg(cooled);
  expect(svg).toContain('width="58mm" height="40mm"');
  expect(svg).toContain(">EQ-42<");
 });
 it("shows the code, type, group, place and the mode with its alarm thresholds", () => {
  const body = labelBody(cooled);
  for (const part of [">ХШ-2<", ">Холодильный шкаф<", ">Охлаждённая гастрономия<", ">10056<", ">У кассы<", ">0…+4 °C<", "уставка +2 °C · задержка 30 мин", "ниже −2 · выше +6 °C", 'fill="#DFEFEF"']) expect(body).toContain(part);
 });
 it("says when the temperature is not controlled and escapes the text", () => {
  const body = labelBody({ ...cooled, mode: null, group: null, place: "", type: "Стеллаж <\"А&Б\">" });
  expect(body).toContain("Без охлаждения");
  expect(body).not.toContain("АВАРИЯ");
  expect(body).toContain("Стеллаж &lt;&quot;А&amp;Б&quot;&gt;");
 });
 it("squeezes a long line to the width of the label", () => {
  expect(labelBody({ ...cooled, type: "Очень длинное название типа оборудования для ярлыка" })).toContain('lengthAdjust="spacingAndGlyphs"');
 });
 it("draws the QR code as a path of modules", () => {
  expect(qrPath("EQ-42", 1, 1, 21)).toMatch(/^<g transform="translate\(1 1\) scale\([\d.]+\)"><path d="(M\d+ \d+h1v1h-1z)+" fill="#000"\/><\/g>$/);
 });
 it("puts 18 labels on an A4 sheet", () => {
  const labels = Array.from({ length: 19 }, (_, i) => ({ ...cooled, id: i + 1 }));
  const pages = labelSheets(labels);
  expect(pages).toHaveLength(2);
  expect(pages[0].match(/viewBox="0 0 58 40"/g)).toHaveLength(18);
  expect(pages[1].match(/viewBox="0 0 58 40"/g)).toHaveLength(1);
  expect(labelSheets([])).toEqual([]);
 });
});
