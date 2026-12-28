import { rmsRequest } from "@/entities/task/api";
import type { EquipmentStore, LayoutStatus, PlanSpot, StoreHall, StoreUnit, StoreUnitInput } from "./model";

export function loadEquipmentStores() { return rmsRequest<EquipmentStore[]>("store_equipment/stores"); }
export function loadStoreUnits(storeID: string) { return rmsRequest<StoreUnit[]>(`store_equipment?store_id=${encodeURIComponent(storeID)}`); }
export function createStoreUnit(input: StoreUnitInput) { return rmsRequest<StoreUnit>("store_equipment", "POST", input); }
export function saveStoreUnit(id: number, input: StoreUnitInput) { return rmsRequest<void>(`store_equipment/${id}`, "PUT", input); }
// The plan of a store as a whole: the units left out are off the plan.
export function saveStoreLayout(input: StoreHall & { store_id: string; status: LayoutStatus; units: ({ id: number } & PlanSpot)[] }) { return rmsRequest<void>("store_equipment/layout", "PUT", input); }
export function deleteStoreUnit(id: number) { return rmsRequest<void>(`store_equipment/${id}`, "DELETE"); }
