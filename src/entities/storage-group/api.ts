import { rmsRequest } from "@/entities/task/api";
import type { HierarchyNode, ProductChoice, StorageGroup, StorageGroupInput, StorageProduct } from "./model";

export function loadStorageGroups() { return rmsRequest<StorageGroup[]>("storage_groups"); }
export function createStorageGroup(input: StorageGroupInput) { return rmsRequest<StorageGroup>("storage_groups", "POST", input); }
export function saveStorageGroup(id: number, input: StorageGroupInput) { return rmsRequest<void>(`storage_groups/${id}`, "PUT", input); }
export function deleteStorageGroup(id: number) { return rmsRequest<void>(`storage_groups/${id}`, "DELETE"); }
export function loadStorageProducts() { return rmsRequest<StorageProduct[]>("storage_groups/products"); }
// The group of the products: a group or none set by hand, or (inherit) the group of the product hierarchy.
export function setProductsStorageGroup(products: string[], choice: ProductChoice) {
 return rmsRequest<void>("storage_groups/products", "PUT", { products, storage_group_id: typeof choice === "number" ? choice : null, none: choice === "none" });
}
// The own product hierarchy (loaded in the administration) with the storage groups of the nodes; a null group — the group of the node above.
export function loadStorageHierarchy() { return rmsRequest<HierarchyNode[]>("storage_groups/hierarchy"); }
export function setHierarchyStorageGroup(nodes: string[], groupID: number | null) {
 return rmsRequest<void>("storage_groups/hierarchy", "PUT", { nodes, storage_group_id: groupID });
}
