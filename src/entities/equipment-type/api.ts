import { rmsRequest } from "@/entities/task/api";
import type { EquipmentModel, EquipmentModelInput, EquipmentType, EquipmentTypeInput } from "./model";

export function loadEquipmentTypes() { return rmsRequest<EquipmentType[]>("equipment_types"); }
export function createEquipmentType(input: EquipmentTypeInput) { return rmsRequest<EquipmentType>("equipment_types", "POST", input); }
export function saveEquipmentType(id: number, input: EquipmentTypeInput) { return rmsRequest<void>(`equipment_types/${id}`, "PUT", input); }
export function deleteEquipmentType(id: number) { return rmsRequest<void>(`equipment_types/${id}`, "DELETE"); }
export function loadEquipmentModels() { return rmsRequest<EquipmentModel[]>("equipment_models"); }
export function createEquipmentModel(input: EquipmentModelInput) { return rmsRequest<EquipmentModel>("equipment_models", "POST", input); }
export function saveEquipmentModel(id: number, input: EquipmentModelInput) { return rmsRequest<void>(`equipment_models/${id}`, "PUT", input); }
export function deleteEquipmentModel(id: number) { return rmsRequest<void>(`equipment_models/${id}`, "DELETE"); }
