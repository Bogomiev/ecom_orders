import { rmsRequest } from "../task/api";
import type { GoodsKind, Markdown, MarkdownInput, MarkdownProduct } from "./model";

// The requests of a kind of a store (markdowns by default).
export function loadStoreMarkdowns(storeID: string, kind: GoodsKind = "markdown") {
 return rmsRequest<Markdown[]>(`markdowns?store_id=${encodeURIComponent(storeID)}${kind === "markdown" ? "" : `&kind=${kind}`}`);
}
// The store sends its approved returns to 1C (seller — the current seller of the store) or writes off its approved
// write-offs with the document.
export type GoodsSend = { store_id: string; kind: "return" | "writeoff"; ids: number[]; seller?: string; document?: string };
export function sendMarkdowns(input: GoodsSend) { return rmsRequest<void>("markdowns/send", "POST", input); }
export function setMarkdownDocument(id: number, document: string) { return rmsRequest<void>(`markdowns/${id}/document`, "PUT", { document }); }
export function findMarkdownProduct(storeID: string, barcode: string) {
 return rmsRequest<MarkdownProduct>(`markdowns/product?store_id=${encodeURIComponent(storeID)}&barcode=${encodeURIComponent(barcode)}`);
}
export function createMarkdown(input: MarkdownInput) { return rmsRequest<Markdown>("markdowns", "POST", input); }
export function finishMarkdown(id: number) { return rmsRequest<void>(`markdowns/${id}/finish`, "PUT"); }
// The store withdraws its request still waiting for approval.
export function withdrawMarkdown(id: number) { return rmsRequest<void>(`markdowns/${id}/withdraw`, "PUT"); }
// One photo per request, as base64 (the RMS proxy passes JSON).
export function addMarkdownPhoto(id: number, base64: string) { return rmsRequest<{ id: string }>(`markdowns/${id}/photos`, "POST", { content: base64 }); }
export function markdownPhotoURL(photo: string) { return `/api/rms/markdowns/photos/${photo}`; }
