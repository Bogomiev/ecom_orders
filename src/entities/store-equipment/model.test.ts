import { describe, expect, it } from "vitest";
import type { EquipmentModel } from "@/entities/equipment-type/model";
import { changeUnitType, listedStore, nextUnitNo, unitName, sortUnits, storeCount, storeMatches, typeModels, unitCode, unitDraft, unitInput, unitShelves, type StoreUnit } from "./model";

const model = (id: number, type_id: number, standard = false, shelves = 4) => ({ id, type_id, standard, shelves, name: `M${id}` }) as EquipmentModel;
const models = [model(1, 1, true, 5), model(2, 1), model(3, 2, true), model(4, 2)];
const unit = (patch: Partial<StoreUnit>): StoreUnit => ({ id: 1, store_id: "s", type_id: 1, model_id: 1, no: 1, shelves: null, inv_no: "", place: "", ...patch });
const types = [{ id: 2 }, { id: 1 }];

describe("store equipment", () => {
 it("codes units by the code of the type and the number", () => {
  expect(unitCode({ no: 2 }, "ХШ")).toBe("ХШ-2");
 });
 it("numbers the next unit after the largest of its type", () => {
  const units = [unit({ no: 1 }), unit({ no: 3 }), unit({ type_id: 2, no: 1 })];
  expect(nextUnitNo(units, 1)).toBe(4);
  expect(nextUnitNo(units, 2)).toBe(2);
  expect(nextUnitNo(units, 5)).toBe(1);
 });
 it("sorts units by the order of the types, then by number", () => {
  const sorted = sortUnits([unit({ id: 1, no: 2 }), unit({ id: 2, type_id: 2, no: 1 }), unit({ id: 3, no: 1 })], types);
  expect(sorted.map(v => v.id)).toEqual([2, 3, 1]);
 });
 it("takes the shelves of the model unless the unit has its own", () => {
  expect(unitShelves(unit({}), models[0])).toBe(5);
  expect(unitShelves(unit({ shelves: 2 }), models[0])).toBe(2);
 });
 it("lists the standard model of a type first", () => {
  expect(typeModels([model(2, 1), model(1, 1, true)], 1).map(m => m.id)).toEqual([1, 2]);
 });
 it("finds stores by code, name or address and counts units by type", () => {
  const store = { code: "10056", name: "56_Астраханский пер.", address: "Москва, Астраханский пер., 5", counts: { "3": 2 } };
  expect(storeMatches(store, "астрах")).toBe(true);
  expect(storeMatches(store, "10056")).toBe(true);
  expect(storeMatches(store, "тверская")).toBe(false);
  expect(storeCount(store, 3)).toBe(2);
  expect(storeCount(store, 1)).toBe(0);
 });
 it("starts a new unit with the first type and its standard model and switches the model with the type", () => {
  const draft = unitDraft(undefined, models, types);
  expect(draft).toMatchObject({ type_id: 2, model_id: 3, shelves: "" });
  expect(changeUnitType({ ...draft, model_id: 4 }, 1, models).model_id).toBe(1);
  expect(unitDraft(unit({ shelves: 3, inv_no: "ОС-1" }), models, types)).toMatchObject({ type_id: 1, model_id: 1, shelves: "3", inv_no: "ОС-1" });
 });
 it("checks the card of a unit", () => {
  const draft = { type_id: 1, model_id: 2, name: " Шкаф у входа ", shelves: " ", inv_no: " ОС-7 ", place: " у кассы " };
  expect(unitInput(draft, "s")).toEqual({ input: { store_id: "s", model_id: 2, name: "Шкаф у входа", shelves: null, inv_no: "ОС-7", place: "у кассы" } });
  expect(unitInput({ ...draft, name: "я".repeat(81) }, "s")).toHaveProperty("error");
  expect(unitInput({ ...draft, shelves: "6" }, "s")).toMatchObject({ input: { shelves: 6 } });
  expect(unitInput({ ...draft, model_id: 0 }, "s")).toEqual({ error: "Выберите модель" });
  for (const shelves of ["0", "51", "2.5", "abc"]) expect(unitInput({ ...draft, shelves }, "s")).toHaveProperty("error");
  expect(unitInput({ ...draft, inv_no: "я".repeat(41) }, "s")).toHaveProperty("error");
  expect(unitInput({ ...draft, place: "я".repeat(101) }, "s")).toHaveProperty("error");
 });
 it("names a unit by its model unless it has its own name and leaves out the closed stores", () => {
  expect([unitName({ name: "" }, { name: "Briskly 8" }), unitName({ name: "Шкаф у входа" }, { name: "Briskly 8" }), unitName({}, undefined)]).toEqual(["Briskly 8", "Шкаф у входа", ""]);
  expect([listedStore({ name: "56_Астраханский" }), listedStore({ name: "ЯЯЯ_8061_Куусинена" }), listedStore({ name: " яяя_старый" })]).toEqual([true, false, false]);
 });
});
