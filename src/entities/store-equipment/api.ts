import { rmsRequest } from "@/entities/task/api";
import type { EquipmentStore, StoreUnit, StoreUnitInput } from "./model";

export function loadEquipmentStores() { return rmsRequest<EquipmentStore[]>("store_equipment/stores"); }
export function loadStoreUnits(storeID: string) { return rmsRequest<StoreUnit[]>(`store_equipment?store_id=${encodeURIComponent(storeID)}`); }
export function createStoreUnit(input: StoreUnitInput) { return rmsRequest<StoreUnit>("store_equipment", "POST", input); }
export function saveStoreUnit(id: number, input: StoreUnitInput) { return rmsRequest<void>(`store_equipment/${id}`, "PUT", input); }
export function deleteStoreUnit(id: number) { return rmsRequest<void>(`store_equipment/${id}`, "DELETE"); }
