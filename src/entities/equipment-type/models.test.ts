import { describe, expect, it } from "vitest";
import { changeModelType, formatDimensions, formatPassport, modelDraft, modelInput, modelMode, passportWarning, type EquipmentModel, type EquipmentType } from "./model";

const cool: EquipmentType = { id: 1, name: "Холодильный шкаф", kind: "trade", class: "cool", mode: { set: 2, lo: 0, hi: 4, alarm_lo: -2, alarm_hi: 6, delay: 30 }, code: "", color: "teal", frames: 2, hint: "" };
const shelf: EquipmentType = { ...cool, id: 2, name: "Стеллаж", class: "none", mode: null };
const model = (patch: Partial<EquipmentModel>): EquipmentModel => ({ id: 5, type_id: 1, name: "Briskly 8", standard: false, manufacturer: "Briskly", doors: 1, shelves: 6, width_mm: 600, depth_mm: 640, height_mm: 1950, pass_lo: 1, pass_hi: 10, mode: null, ...patch });

describe("equipment models", () => {
 it("formats and inherits the mode", () => {
  expect(formatDimensions(model({}))).toBe("600×640×1950");
  expect(formatDimensions(model({ height_mm: null }))).toBe("600×640");
  expect(formatDimensions(model({ width_mm: null, depth_mm: null, height_mm: null }))).toBe("—");
  expect(formatPassport(model({}))).toBe("+1…+10 °C");
  expect(modelMode(model({}), cool)).toBe(cool.mode);
  const own = { set: 3, lo: 1, hi: 5, alarm_lo: null, alarm_hi: null, delay: 20 };
  expect(modelMode(model({ mode: own }), cool)).toBe(own);
  expect(passportWarning(cool.mode, 1, 10)).toContain("выходит за паспорт");
  expect(passportWarning(own, 1, 10)).toBe("");
 });
 it("builds the input from the editor form", () => {
  const draft = modelDraft(model({}), [cool, shelf]);
  expect(modelInput({ ...draft, name: " Briskly 9 ", height: "" }, [model({})], [cool, shelf], null)).toEqual({ input: { type_id: 1, name: "Briskly 9", manufacturer: "Briskly", doors: 1, shelves: 6, width_mm: 600, depth_mm: 640, height_mm: null, volume_l: null, pass_lo: 1, pass_hi: 10, mode: null } });
  expect(modelInput({ ...draft, volume: " 700 " }, [], [cool], null)).toMatchObject({ input: { volume_l: 700 } });
  for (const volume of ["0", "100001", "2.5", "много"]) expect(modelInput({ ...draft, volume }, [], [cool], null)).toHaveProperty("error");
  expect(modelInput(draft, [model({}), model({ id: 6 })], [cool], 5)).toEqual({ error: "Модель с таким названием уже есть." });
  expect(modelInput({ ...draft, passHi: "" }, [], [cool], null)).toHaveProperty("error");
  expect(modelInput({ ...draft, width: "0" }, [], [cool], null)).toHaveProperty("error");
  expect(modelInput({ ...draft, own: true, mode: { ...draft.mode, set: "9" } }, [], [cool], null)).toEqual({ error: "Исправьте температурный режим." });
  expect(modelInput({ ...draft, own: true, mode: { ...draft.mode, set: "1,5", lo: "1" } }, [], [cool], null)).toMatchObject({ input: { mode: { set: 1.5, lo: 1, hi: 4 } } });
  // A type without cooling takes no passport and no own mode.
  expect(modelInput(changeModelType({ ...draft, own: true }, 2, [cool, shelf]), [], [cool, shelf], null)).toMatchObject({ input: { type_id: 2, pass_lo: null, pass_hi: null, mode: null } });
 });
});
