import { rmsRequest } from "@/entities/task/api";
import type { CheckInput, TemperatureDay, TemperatureLog, TemperatureSheet, TemperatureStoreView } from "./model";

// The office: the journals of all the stores on a day ("" — today), of one store, of one unit for two weeks.
export const loadTemperatureDay = (day: string) => rmsRequest<TemperatureDay>(`temperatures${day ? `?day=${day}` : ""}`);
export const loadTemperatureSheet = (store: string, day: string) => rmsRequest<TemperatureSheet>(`temperatures/stores/${store}?day=${day}`);
export const loadTemperatureLog = (unit: number) => rmsRequest<TemperatureLog>(`temperatures/units/${unit}`);
// The store: its journal of today and a check of it.
export const loadStoreTemperatures = (store: string) => rmsRequest<TemperatureStoreView>(`temperatures/store?store_id=${encodeURIComponent(store)}`);
export const saveTemperatures = (input: CheckInput) => rmsRequest<TemperatureStoreView>("temperatures/store", "POST", input);
