import { rmsRequest } from "../task/api";
import type { Markdown, MarkdownInput, MarkdownProduct } from "./model";

export function loadStoreMarkdowns(storeID: string) { return rmsRequest<Markdown[]>(`markdowns?store_id=${encodeURIComponent(storeID)}`); }
export function findMarkdownProduct(storeID: string, barcode: string) {
 return rmsRequest<MarkdownProduct>(`markdowns/product?store_id=${encodeURIComponent(storeID)}&barcode=${encodeURIComponent(barcode)}`);
}
export function createMarkdown(input: MarkdownInput) { return rmsRequest<Markdown>("markdowns", "POST", input); }
export function finishMarkdown(id: number) { return rmsRequest<void>(`markdowns/${id}/finish`, "PUT"); }
// One photo per request, as base64 (the RMS proxy passes JSON).
export function addMarkdownPhoto(id: number, base64: string) { return rmsRequest<{ id: string }>(`markdowns/${id}/photos`, "POST", { content: base64 }); }
export function markdownPhotoURL(photo: string) { return `/api/rms/markdowns/photos/${photo}`; }
