import { rmsRequest } from "@/entities/task/api";
import type { AreaChange, Asked, PhotoAreaInput, PhotoConfig, PhotoDay, PhotoReport, PhotoReportView } from "./model";

const stale = "Отчёт уже изменился. Откройте его ещё раз.";
export const loadPhotoDay = (day: string) => rmsRequest<PhotoDay>(`photo_reports${day ? `?day=${day}` : ""}`);
export const loadPhotoReport = (id: number) => rmsRequest<PhotoReportView>(`photo_reports/${id}`);
export const checkPhotoReport = (id: number, input: { accept?: boolean; reopen?: boolean; remarks?: Asked[] }) => rmsRequest<PhotoReportView>(`photo_reports/${id}/check`, "PUT", input, stale);
export const loadPhotoConfig = () => rmsRequest<PhotoConfig>("photo_reports/config");
export const savePhotoStores = (changes: AreaChange[]) => rmsRequest<unknown>("photo_reports/config/stores", "PUT", { changes });
export const savePhotoArea = (id: number | null, input: PhotoAreaInput) => rmsRequest<{ id: number }>(`photo_reports/config/areas${id === null ? "" : `/${id}`}`, id === null ? "POST" : "PUT", input, "Участок с таким названием уже есть.");
export const deletePhotoArea = (id: number) => rmsRequest<unknown>(`photo_reports/config/areas/${id}`, "DELETE");
// The store.
export const loadStorePhotoReports = (store: string) => rmsRequest<{ now: string; reports: PhotoReport[] }>(`photo_reports/store?store_id=${encodeURIComponent(store)}`);
export const addPhoto = (id: number, input: { object: string; frame: number; note: string; content: string }) => rmsRequest<PhotoReport>(`photo_reports/${id}/photos`, "POST", input, stale);
export const deletePhoto = (id: number, photo: string) => rmsRequest<PhotoReport>(`photo_reports/${id}/photos/${photo}`, "DELETE", undefined, stale);
export const skipObject = (id: number, object: string, reason: string) => rmsRequest<PhotoReport>(`photo_reports/${id}/skip`, "PUT", { object, reason }, stale);
export const tellLate = (id: number, reason: string, till: string) => rmsRequest<PhotoReport>(`photo_reports/${id}/late`, "PUT", { reason, till }, stale);
export const sendPhotoReport = (id: number, employee: string) => rmsRequest<PhotoReport>(`photo_reports/${id}/send`, "POST", { employee }, stale);
