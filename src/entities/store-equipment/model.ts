import type { EquipmentModel, EquipmentType } from "@/entities/equipment-type/model";
import { isClosedStore } from "../store/model/closed-store";

// A store in the list of the equipment: units by equipment type id (JSON object keys) and in total.
export type EquipmentStore = { id: string; code: string; name: string; address: string; counts: Record<string, number>; total: number; hall?: StoreHall | null; layout?: LayoutStatus; placed?: number };
// The hall of a store on the plan, centimetres (a rectangle; door — the middle of the entrance in the lower wall from the left
// corner; null — not drawn) and the status of the plan; placed — the units on it.
export type StoreHall = { width: number; depth: number; door: number };
export type LayoutStatus = "dev" | "review" | "ok";
// Where a unit stands: the upper left corner of its place, where its front looks (0 — down, 90 — left, 180 — up, 270 — right).
export type PlanSpot = { x: number; y: number; rot: number };
// A unit of equipment in a store: a model of a type, numbered among the units of the type in the store; shelves is
// null when the unit has as many shelves as its model; name — the name of the unit (empty — the name of its model).
export type StoreUnit = { id: number; store_id: string; type_id: number; model_id: number; no: number; name?: string; shelves: number | null; inv_no: string; place: string; plan?: PlanSpot | null };
export type StoreUnitInput = { store_id: string; model_id: number; name: string; shelves: number | null; inv_no: string; place: string };

export const maxUnitShelves = 50;
export const maxInvNoLength = 40;
export const maxPlaceLength = 100;
export const maxUnitNameLength = 80;

// The name of a unit: its own, else the name of its model.
export const unitName = (unit: Pick<StoreUnit, "name">, model: Pick<EquipmentModel, "name"> | undefined) => unit.name?.trim() || model?.name || "";
// The stores closed for the equipment (their names start with «ЯЯЯ» in 1C) are not listed.
export const listedStore = (store: Pick<EquipmentStore, "name">) => !isClosedStore(store.name);

// The code of a unit: the code of its type and its number, e.g. «ХШ-2».
export function unitCode(unit: Pick<StoreUnit, "no">, typeCode: string) { return `${typeCode}-${unit.no}`; }
// The number the next unit of a type gets in the store (RMS gives it the same way; a deleted unit leaves a gap).
export function nextUnitNo(units: Pick<StoreUnit, "type_id" | "no">[], typeID: number) {
 return units.filter(v => v.type_id === typeID).reduce((max, v) => Math.max(max, v.no), 0) + 1;
}
// Units in the order of the types, then by number.
export function sortUnits<T extends Pick<StoreUnit, "type_id" | "no">>(units: T[], types: Pick<EquipmentType, "id">[]) {
 const order = new Map(types.map((t, i) => [t.id, i]));
 return [...units].sort((a, b) => (order.get(a.type_id) ?? 999) - (order.get(b.type_id) ?? 999) || a.no - b.no);
}
export function unitShelves(unit: Pick<StoreUnit, "shelves">, model: Pick<EquipmentModel, "shelves"> | undefined) { return unit.shelves ?? model?.shelves ?? 0; }
// The models of a type, the standard one first (RMS lists them so).
export function typeModels(models: EquipmentModel[], typeID: number) { return models.filter(m => m.type_id === typeID).sort((a, b) => Number(b.standard) - Number(a.standard)); }
// A store is found by its code, name or address.
export function storeMatches(store: Pick<EquipmentStore, "code" | "name" | "address">, query: string) {
 const q = query.trim().toLocaleLowerCase("ru");
 return !q || [store.code, store.name, store.address].some(v => v.toLocaleLowerCase("ru").includes(q));
}
export function storeCount(store: Pick<EquipmentStore, "counts">, typeID: number) { return store.counts[String(typeID)] ?? 0; }

export type UnitDraft = { type_id: number; model_id: number; name: string; shelves: string; inv_no: string; place: string };
// A new unit starts with the first type and its standard model.
export function unitDraft(unit: StoreUnit | undefined, models: EquipmentModel[], types: Pick<EquipmentType, "id">[]): UnitDraft {
 if (unit) return { type_id: unit.type_id, model_id: unit.model_id, name: unit.name ?? "", shelves: unit.shelves === null ? "" : String(unit.shelves), inv_no: unit.inv_no, place: unit.place };
 const typeID = types[0]?.id ?? 0;
 return { type_id: typeID, model_id: typeModels(models, typeID)[0]?.id ?? 0, name: "", shelves: "", inv_no: "", place: "" };
}
export function changeUnitType(draft: UnitDraft, typeID: number, models: EquipmentModel[]): UnitDraft {
 return { ...draft, type_id: typeID, model_id: typeModels(models, typeID)[0]?.id ?? 0 };
}
export function unitInput(draft: UnitDraft, storeID: string): { input: StoreUnitInput } | { error: string } {
 if (draft.model_id <= 0) return { error: "Выберите модель" };
 const text = draft.shelves.trim();
 const shelves = text === "" ? null : Number(text);
 if (shelves !== null && (!Number.isInteger(shelves) || shelves < 1 || shelves > maxUnitShelves)) return { error: `Ярусов / полок — целое число от 1 до ${maxUnitShelves} или пусто (как у модели)` };
 const inv = draft.inv_no.trim(), place = draft.place.trim(), name = draft.name.trim();
 if (name.length > maxUnitNameLength) return { error: `Наименование — не длиннее ${maxUnitNameLength} символов` };
 if (inv.length > maxInvNoLength) return { error: `Инвентарный номер — не длиннее ${maxInvNoLength} символов` };
 if (place.length > maxPlaceLength) return { error: `Место в зале — не длиннее ${maxPlaceLength} символов` };
 return { input: { store_id: storeID, model_id: draft.model_id, name, shelves, inv_no: inv, place } };
}
