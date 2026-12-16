import { rmsRequest } from "../task/api";
import type { DirectoryStore, StoreCard, StorePatch } from "../store-directory/model";
import type { FranchiseMonitor, MonitorDay, StoreDays, StoreHours, StoreMonitor } from "./model";

// All the open stores on the day (RMS, admins only).
export const loadStoreMonitor = (day: MonitorDay = "today") => rmsRequest<StoreMonitor>(`sales/stores?${new URLSearchParams({ day })}`);
// The sales of a store by hour today or yesterday against its usual hours (the store card).
export const loadStoreHours = (store: string, day: "today" | "yesterday") => rmsRequest<StoreHours>(`sales/stores/${store}/hours?${new URLSearchParams({ day })}`);
// The plan and the sales of a store by day of the month (the store card in the month).
export const loadStoreDays = (store: string) => rmsRequest<StoreDays>(`sales/stores/${store}/days`);
// The card of a store from the stores directory, read and changed by everyone given «АРМ ТУ» (no sale point tag).
export const loadStoreCard = (store: string) => rmsRequest<StoreCard>(`sales/stores/${store}/card`);
export const saveStoreCard = (store: string, patch: StorePatch) => rmsRequest<DirectoryStore>(`sales/stores/${store}/card`, "PUT", patch);
// «АРМ УФ»: the same of the stores of the owner (franchise) given to the user.
export const loadFranchiseMonitor = (day: MonitorDay = "today") => rmsRequest<FranchiseMonitor>(`franchise/stores?${new URLSearchParams({ day })}`);
export const loadFranchiseHours = (store: string, day: "today" | "yesterday") => rmsRequest<StoreHours>(`franchise/stores/${store}/hours?${new URLSearchParams({ day })}`);
export const loadFranchiseDays = (store: string) => rmsRequest<StoreDays>(`franchise/stores/${store}/days`);
// The favourite stores of the user («Мои магазины»): read and replaced as a whole.
export const loadFavoriteStores = () => rmsRequest<{ stores: string[] }>("favorite_stores");
export const saveFavoriteStores = (stores: string[]) => rmsRequest<unknown>("favorite_stores", "PUT", { stores });
