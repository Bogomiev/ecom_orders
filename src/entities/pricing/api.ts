import { authenticatedFetch } from "@/shared/api/auth";
import type { PriceModel, PriceRecord, PricedProduct, PricingStore } from "./model";

// «АРМ ценообразователя» (RMS opens it to the roles given the application and the admins).
async function request<T>(path: string, method = "GET", body?: unknown): Promise<T> {
 const response = await authenticatedFetch(`/api/rms/${path}`, { method, ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }) });
 const data = await response.json().catch(() => ({}));
 if (!response.ok) throw new Error(response.status === 403 ? "Нет доступа к АРМ ценообразователя" : response.status === 404 ? "Тип цен не найден" : response.status === 400 ? "Проверьте название и флагманскую точку" : data.messages?.join("\n") || "Ошибка RMS");
 return data.data;
}
export const loadPriceModels = () => request<PriceModel[]>("pricing/models");
// Names the model of a price type and marks its flagship store (empty — none); answers the models.
export const savePriceModel = (priceType: string, name: string, flagship: string) => request<PriceModel[]>(`pricing/models/${priceType}`, "PUT", { name, flagship_store_id: flagship });
export const loadPricingStores = () => request<PricingStore[]>("pricing/stores");
export const loadPrices = () => request<PricedProduct[]>("pricing/prices");
export const loadPriceHistory = (product: string) => request<PriceRecord[]>(`pricing/prices/${product}/history`);
