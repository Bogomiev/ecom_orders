import { describe, expect, it } from "vitest";
import type { StorageGroup } from "../storage-group/model";
import { changeClass, changeKind, formatAlarm, sortTypes, formatRange, modeErrors, typeCode, typeDraft, typeGroup, typeInput, typeSuits, whyNot, type EquipmentType } from "./model";

const group = (patch: Partial<StorageGroup>): StorageGroup => ({ id: 1, name: "Икра", note: "", icon: "caviar", temp_min: -6, temp_max: 0, default_type_id: null, type_ids: [], products: 0, active: 0, ...patch });
const type = (patch: Partial<EquipmentType>): EquipmentType => ({ id: 1, name: "Шкаф", kind: "trade", class: "cool", mode: { set: 2, lo: 0, hi: 4, alarm_lo: -2, alarm_hi: 6, delay: 30 }, code: "", color: "teal", frames: 2, hint: "", ...patch });

describe("equipment types", () => {
 it("matches types and storage groups by temperature", () => {
  const caviar = group({}), gastro = group({ id: 2, temp_min: 0, temp_max: 6 }), dry = group({ id: 3, temp_min: null, temp_max: null });
  const cabinet = type({}), shelf = type({ id: 2, class: "none", mode: null }), showcase = type({ id: 3, mode: { set: -2, lo: -4, hi: 0, alarm_lo: null, alarm_hi: null, delay: 15 } });
  expect([typeSuits(cabinet.mode, gastro), typeSuits(cabinet.mode, caviar), typeSuits(shelf.mode, dry), typeSuits(cabinet.mode, dry), typeSuits(shelf.mode, gastro)]).toEqual([true, false, true, false, false]);
  expect([whyNot(cabinet.mode, caviar), whyNot(cabinet.mode, dry), whyNot(shelf.mode, gastro), whyNot(type({ mode: { ...cabinet.mode!, lo: -1 } }).mode, gastro)]).toEqual(["держит до +4 °C", "оборудование с охлаждением", "нет охлаждения", "опускается до −1 °C"]);
  // The group of a type is the one it is the default for, else the first it is allowed for (set by hand); the code
  // counts within it.
  const groups = [{ ...caviar, type_ids: [3] }, { ...gastro, default_type_id: 1, type_ids: [1, 4] }, { ...dry, type_ids: [2] }];
  expect(typeGroup(showcase, groups)?.id).toBe(1);
  expect(typeGroup(cabinet, groups)?.id).toBe(2);
  // The icon chosen by hand wins while the type is allowed for its group.
  const both = groups.map(g => ({ ...g, type_ids: [...(g.type_ids ?? []), showcase.id] }));
  expect(typeGroup({ ...showcase, icon_group_id: 2 }, both)?.id).toBe(2);
  expect(typeGroup({ ...showcase, icon_group_id: 2 }, groups)?.id).toBe(1);
  const types = [cabinet, shelf, showcase, type({ id: 4, mode: { ...cabinet.mode!, hi: 5 } })];
  expect(types.map(t => typeCode(t, types, groups))).toEqual(["1", "1", "1", "2"]);
  expect(typeCode({ ...shelf, code: "СТ" }, types, groups)).toBe("СТ");
  // Sorted by the groups in their order, the types without a group after them by class, as they were added within.
  const desk = type({ id: 5, kind: "furniture", class: "none", mode: null }), pc = type({ id: 6, kind: "it", class: "none", mode: null }), loose = type({ id: 7 });
  expect(sortTypes([desk, pc, loose, ...types], groups).map(t => t.id)).toEqual([3, 1, 4, 2, 7, 6, 5]);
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
  expect(typeInput({ ...draft, name: " Новый ", code: " Ш ", groups: [2], mode: { ...draft.mode, set: "1,5", alarm_lo: "" } }, [type({})], null)).toEqual({ input: { name: "Новый", kind: "trade", class: "cool", mode: { set: 1.5, lo: 0, hi: 4, alarm_lo: null, alarm_hi: 6, delay: 30 }, code: "Ш", color: "teal", frames: 2, hint: "", orient: "", dist_from: null, dist_to: null, group_ids: [2], icon_group_id: null } });
  expect(typeInput({ ...draft, orient: "v", from: "1,5", to: "2" }, [], null)).toMatchObject({ input: { orient: "v", dist_from: 1.5, dist_to: 2 } });
  expect(typeInput({ ...draft, from: "3", to: "2" }, [], null)).toHaveProperty("error");
  expect(typeDraft(type({ orient: "h", dist_from: 2.5, dist_to: 3 }), [])).toMatchObject({ orient: "h", from: "2,5", to: "3" });
  // Equipment of another class has no temperature mode and no storage groups.
  const furniture = changeKind({ ...draft, groups: [1] }, "furniture");
  expect(typeInput({ ...furniture, name: "Стол" }, [], null)).toMatchObject({ input: { kind: "furniture", class: "none", mode: null, group_ids: [] } });
  expect(typeDraft(type({ id: 4 }), [group({ type_ids: [4] }), group({ id: 2, type_ids: [1] })]).groups).toEqual([1]);
  // The icon is of a group of the type: a group not checked is no icon.
  expect(typeInput({ ...draft, groups: [2, 3], icon: 3 }, [], null)).toMatchObject({ input: { icon_group_id: 3 } });
  expect(typeInput({ ...draft, groups: [2], icon: 3 }, [], null)).toMatchObject({ input: { icon_group_id: null } });
  expect(changeKind({ ...draft, groups: [2], icon: 2 }, "it")).toMatchObject({ groups: [], icon: null });
  expect(typeDraft(type({ id: 4, icon_group_id: 2 })).icon).toBe(2);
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
