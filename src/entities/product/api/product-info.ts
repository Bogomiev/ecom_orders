import { fetchJson } from "@/shared/api/fetch-json";
import { ProductInfoResponseSchema } from "../model/info";

export function searchProductInfo(storeId: string, value: string, barcodes: string[], signal: AbortSignal) {
  const query = new URLSearchParams({ q: value });
  for (const barcode of barcodes) {
    if (barcode !== value) query.append("barcode", barcode);
  }
  return requestProductInfo(storeId, query, signal);
}

export async function fetchProductInfo(storeId: string, productId: string, signal: AbortSignal) {
  const products = await requestProductInfo(storeId, new URLSearchParams({ product_id: productId }), signal);
  return products.find((item) => item.id.toLowerCase() === productId.toLowerCase());
}

async function requestProductInfo(storeId: string, fields: URLSearchParams, signal: AbortSignal) {
  const query = new URLSearchParams({ store_id: storeId });
  fields.forEach((value, field) => query.append(field, value));
  const { data: response } = await fetchJson(`/api/entities/product/info?${query}`, ProductInfoResponseSchema, { cache: "no-store", signal });
  if (response.resultCode !== 0) throw new Error(response.messages.join("; ") || "Не удалось получить информацию о товаре");
  return response.data.map((item) => ({
    ...item,
    receipts: (item.receipts?.length ? item.receipts : response.receipts ?? [])
      .filter((receipt) => receipt.product_id.toLowerCase() === item.id.toLowerCase() && receipt.store_id.toLowerCase() === storeId.toLowerCase())
  }));
}
