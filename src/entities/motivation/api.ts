import { rmsRequest } from "@/entities/task/api";
import type { MotAction, MotCards, MotFile, MotList, MotProduct, MotResults } from "./model";

// «Планы продаж» → «Мотивационные акции» (admins and the roles given «Планы продаж» in RMS).
export const loadMotivation = () => rmsRequest<MotList>("motivation");
// A new action (id 0) or a change; publish — publish a draft.
export const saveMotivation = (action: MotAction, publish: boolean) =>
 rmsRequest<MotAction>(action.id ? `motivation/${action.id}` : "motivation", action.id ? "PUT" : "POST", { action, publish });
// The results of an action (all an ended action may change).
export const saveMotivationResults = (id: number, results: MotResults) => rmsRequest<unknown>(`motivation/${id}/results`, "PUT", results);
export const deleteMotivation = (id: number) => rmsRequest<unknown>(`motivation/${id}`, "DELETE");
export const findMotivationProducts = (q: string) => rmsRequest<MotProduct[]>(`motivation/products?${new URLSearchParams({ q: q.trim() })}`);

// The largest file of an action (RMS keeps it in the database).
export const maxMotivationFile = 10 << 20;
function base64(bytes: Uint8Array) {
 let out = "";
 for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
 return btoa(out);
}
// Uploads a file (a picture, a PDF, an HTML page); the action takes it when saved.
export async function uploadMotivationFile(file: File): Promise<MotFile> {
 if (file.size > maxMotivationFile) throw new Error("Файл больше 10 МБ.");
 const content = base64(new Uint8Array(await file.arrayBuffer()));
 return rmsRequest<MotFile>("motivation/files", "POST", { name: file.name, content });
}
// The address of a file (for an <img>, an <iframe> or a link).
export const motivationFileURL = (f: MotFile) => `/api/rms/motivation/files/${f.id}`;

// The widget of a store: the actions on the screen today; seller — the current seller for «Мой результат».
export const loadMotivationCards = (storeId: string, seller: string) =>
 rmsRequest<MotCards>(`motivation/store?${new URLSearchParams({ store_id: storeId, ...(seller ? { seller } : {}) })}`);
