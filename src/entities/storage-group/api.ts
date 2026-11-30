import { rmsRequest } from "@/entities/task/api";
import type { StorageGroup, StorageGroupInput, StorageProduct } from "./model";

export function loadStorageGroups() { return rmsRequest<StorageGroup[]>("storage_groups"); }
export function createStorageGroup(input: StorageGroupInput) { return rmsRequest<StorageGroup>("storage_groups", "POST", input); }
export function saveStorageGroup(id: number, input: StorageGroupInput) { return rmsRequest<void>(`storage_groups/${id}`, "PUT", input); }
export function deleteStorageGroup(id: number) { return rmsRequest<void>(`storage_groups/${id}`, "DELETE"); }
export function loadStorageProducts() { return rmsRequest<StorageProduct[]>("storage_groups/products"); }
// A null group clears the storage group of the products.
export function setProductsStorageGroup(products: string[], groupID: number | null) {
 return rmsRequest<void>("storage_groups/products", "PUT", { products, storage_group_id: groupID });
}
