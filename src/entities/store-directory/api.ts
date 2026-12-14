import { rmsRequest } from "../task/api";
import type { DirectoryStore, Region, StoreDirectory, StoreOwner, StorePatch } from "./model";

// The stores directory (RMS, admins only): the stores, the owners and the users to choose the manager from.
export const loadStoreDirectory = () => rmsRequest<StoreDirectory>("admin/store_directory");
// A store (the card) or several (the group change): the fields given change, the rest stays; the stores come back changed.
export const saveStore = (id: string, patch: StorePatch) => rmsRequest<DirectoryStore>(`admin/stores/${id}`, "PUT", patch);
export const saveStores = (ids: string[], patch: StorePatch) => rmsRequest<DirectoryStore[]>("admin/stores", "PUT", { ids, ...patch });
// The owners of the stores (the franchise of a user of «АРМ УФ» is chosen from them); an owner a store has is not deleted (409).
export const loadOwners = () => rmsRequest<StoreOwner[]>("admin/store_owners");
export const saveOwner = (owner: Omit<StoreOwner, "id"> & { id?: number }) =>
 rmsRequest<StoreOwner>(owner.id ? `admin/store_owners/${owner.id}` : "admin/store_owners", owner.id ? "PUT" : "POST", { name: owner.name, legal_entity: owner.legal_entity, franchise: owner.franchise });
export const deleteOwner = (id: number) => rmsRequest<unknown>(`admin/store_owners/${id}`, "DELETE");
// The regions of the stores; a region a store has is not deleted (409).
export const loadRegions = () => rmsRequest<Region[]>("admin/regions");
export const saveRegion = (region: { id?: number; name: string }) =>
 rmsRequest<Region>(region.id ? `admin/regions/${region.id}` : "admin/regions", region.id ? "PUT" : "POST", { name: region.name });
export const deleteRegion = (id: number) => rmsRequest<unknown>(`admin/regions/${id}`, "DELETE");
