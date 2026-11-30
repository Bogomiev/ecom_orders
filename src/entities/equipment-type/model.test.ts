import { describe, expect, it } from "vitest";
import type { StorageGroup } from "../storage-group/model";
import { changeClass, formatAlarm, formatRange, modeErrors, typeCode, typeDraft, typeGroup, typeInput, typeSuits, whyNot, type EquipmentType } from "./model";

const group = (patch: Partial<StorageGroup>): StorageGroup => ({ id: 1, name: "Икра", note: "", icon: "caviar", temp_min: -6, temp_max: 0, default_type_id: null, products: 0, active: 0, ...patch });
const type = (patch: Partial<EquipmentType>): EquipmentType => ({ id: 1, name: "Шкаф", class: "cool", mode: { set: 2, lo: 0, hi: 4, alarm_lo: -2, alarm_hi: 6, delay: 30 }, code: "", color: "teal", frames: 2, hint: "", ...patch });

describe("equipment types", () => {
 it("matches types and storage groups by temperature", () => {
  const caviar = group({}), gastro = group({ id: 2, temp_min: 0, temp_max: 6 }), dry = group({ id: 3, temp_min: null, temp_max: null });
  const cabinet = type({}), shelf = type({ id: 2, class: "none", mode: null }), showcase = type({ id: 3, mode: { set: -2, lo: -4, hi: 0, alarm_lo: null, alarm_hi: null, delay: 15 } });
  expect([typeSuits(cabinet.mode, gastro), typeSuits(cabinet.mode, caviar), typeSuits(shelf.mode, dry), typeSuits(cabinet.mode, dry), typeSuits(shelf.mode, gastro)]).toEqual([true, false, true, false, false]);
  expect([whyNot(cabinet.mode, caviar), whyNot(cabinet.mode, dry), whyNot(shelf.mode, gastro), whyNot(type({ mode: { ...cabinet.mode!, lo: -1 } }).mode, gastro)]).toEqual(["держит до +4 °C", "оборудование с охлаждением", "нет охлаждения", "опускается до −1 °C"]);
  // The group of a type is the one it is the default for, else the first it suits; the code counts within it.
  const groups = [caviar, { ...gastro, default_type_id: 1 }, dry];
  expect(typeGroup(showcase, groups)?.id).toBe(1);
  expect(typeGroup(cabinet, groups)?.id).toBe(2);
  const types = [cabinet, shelf, showcase, type({ id: 4, mode: { ...cabinet.mode!, hi: 5 } })];
  expect(types.map(t => typeCode(t, types, groups))).toEqual(["1", "1", "1", "2"]);
  expect(typeCode({ ...shelf, code: "СТ" }, types, groups)).toBe("СТ");
 });
 it("formats modes and checks them", () => {
  expect(formatRange(type({}).mode)).toBe("0…+4 °C");
  expect(formatRange(null)).toBe("не контролируется");
  expect(formatAlarm(type({}).mode!)).toBe("ниже −2 · выше +6 °C");
  expect(formatAlarm({ ...type({}).mode!, alarm_lo: null, alarm_hi: null })).toBe("нет порогов");
  expect(modeErrors({ set: 2, lo: 0, hi: 4, alarm_lo: -2, alarm_hi: 6, delay: 30 })).toEqual([]);
  expect(modeErrors({ set: null, lo: 0, hi: 4 })).toEqual(["Заполните уставку и допустимый диапазон"]);
  expect(modeErrors({ set: 5, lo: 4, hi: 0, alarm_lo: 4, alarm_hi: 0, delay: -1 })).toHaveLength(5);
 });
 it("builds the input from the editor form", () => {
  const draft = typeDraft(type({}));
  expect(typeInput({ ...draft, name: " Новый ", code: " Ш ", mode: { ...draft.mode, set: "1,5", alarm_lo: "" } }, [type({})], null)).toEqual({ input: { name: "Новый", class: "cool", mode: { set: 1.5, lo: 0, hi: 4, alarm_lo: null, alarm_hi: 6, delay: 30 }, code: "Ш", color: "teal", frames: 2, hint: "" } });
  expect(typeInput({ ...draft, name: "шкаф" }, [type({})], null)).toEqual({ error: "Тип с таким названием уже есть." });
  expect(typeInput({ ...draft, mode: { ...draft.mode, set: "9" } }, [], null)).toEqual({ error: "Исправьте температурный режим." });
  expect(typeInput({ ...draft, frames: "7" }, [], null)).toHaveProperty("error");
  const none = changeClass(draft, "none");
  expect(typeInput(none, [], 1)).toMatchObject({ input: { class: "none", mode: null } });
  // From «без охлаждения» or from an unedited starting mode a cooled class takes its starting mode; an edited one stays.
  expect(changeClass(typeDraft(), "frz").mode).toMatchObject({ set: "-20", hi: "-18" });
  expect(changeClass({ ...typeDraft(), mode: { ...typeDraft().mode, set: "3" } }, "frz").mode).toMatchObject({ set: "3", hi: "4" });
  expect(changeClass({ ...none, mode: { ...none.mode, set: "" } }, "frz").mode).toMatchObject({ set: "-20", lo: "-22", hi: "-18", alarm_lo: "" });
 });
});
