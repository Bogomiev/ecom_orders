import { rmsRequest } from "../task/api";
import type { MonitorDay, StoreHours, StoreMonitor } from "./model";

// All the open stores on the day (RMS, admins only).
export const loadStoreMonitor = (day: MonitorDay = "today") => rmsRequest<StoreMonitor>(`sales/stores?${new URLSearchParams({ day })}`);
// The sales of a store by hour today or yesterday against its usual hours (the store card).
export const loadStoreHours = (store: string, day: "today" | "yesterday") => rmsRequest<StoreHours>(`sales/stores/${store}/hours?${new URLSearchParams({ day })}`);
// The favourite stores of the user («Мои магазины»): read and replaced as a whole.
export const loadFavoriteStores = () => rmsRequest<{ stores: string[] }>("favorite_stores");
export const saveFavoriteStores = (stores: string[]) => rmsRequest<unknown>("favorite_stores", "PUT", { stores });
