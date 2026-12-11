import { authenticatedFetch } from "@/shared/api/auth";
import { rmsRequest } from "@/entities/task/api";
import type { CategoryCatalog, CategoryItem } from "./categories";
import type { CatalogGroup, CatalogProduct } from "./model";

// RMS answers these with a bare array (not {data}).
async function rmsArray<T>(path: string): Promise<T[]> {
 const response = await authenticatedFetch(`/api/rms/${path}`);
 const data = await response.json().catch(() => null);
 if (!response.ok || !Array.isArray(data)) throw new Error(data?.messages?.join("\n") || "Не удалось загрузить товары из RMS");
 return data as T[];
}
// The goods of 1C and the groups of the product hierarchy (in the order of the tree).
export const loadCatalogProducts = () => rmsArray<CatalogProduct>("products");
export const loadCatalogGroups = () => rmsArray<CatalogGroup>("product_hierarchy");
// The own product hierarchy: read; replaced as a whole by a file of Excel.
export const loadCategories = () => rmsRequest<CategoryCatalog>("product_categories");
export const saveCategories = (file: string, items: CategoryItem[]) => rmsRequest<CategoryCatalog>("product_categories", "PUT", { file, items });
