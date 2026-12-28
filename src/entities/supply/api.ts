import { authenticatedFetch } from "@/shared/api/auth";
import type { SupplyGroup, SupplyIcon, SupplyItem, SupplyKind, SupplyRequest, SupplySetup, SupplyView, SupplyWindow } from "./model";

export class SupplyError extends Error {
 constructor(message: string, readonly status: number) { super(message); }
}
// conflict — what a refusal by the state of the records means for this call.
async function call<T>(path: string, method = "GET", body?: unknown, conflict = "Данные уже изменились. Обновите страницу и повторите."): Promise<T> {
 const response = await authenticatedFetch(`/api/rms/supplies/${path}`, { method, ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }) });
 const data = await response.json().catch(() => ({}));
 if (response.ok) return data.data as T;
 throw new SupplyError(response.status === 409 ? conflict : response.status === 400 ? "Проверьте заполнение полей." : response.status === 404 ? "Запись не найдена: возможно, её удалили."
  : response.status === 403 ? "Нет доступа к этому разделу." : data.messages?.join("\n") || "Сервер не ответил. Повторите ещё раз.", response.status);
}
const moved = "Заявка уже в другом статусе. Мы обновили данные — проверьте её.";

/* ---------- the central office (the application «Хозснабжение») ---------- */
export const loadSupplySetup = () => call<SupplySetup>("setup");
export const saveSupplyCategory = (id: number, name: string, icon: SupplyIcon) =>
 call<{ id: number }>(id ? `categories/${id}` : "categories", id ? "PUT" : "POST", { name, icon }, "Такая категория уже есть.");
export const moveSupplyCategory = (id: number, by: 1 | -1) => call<unknown>(`categories/${id}/move`, "PUT", { by });
export const deleteSupplyCategory = (id: number) => call<unknown>(`categories/${id}`, "DELETE", undefined, "В категории есть позиции — сначала перенесите их.");
// photo: base64 — a new one, "" — remove it, null — leave it.
export type SupplyItemInput = Pick<SupplyItem, "category_id" | "name" | "unit" | "pack" | "max" | "note" | "rest_required" | "active"> & { photo: string | null };
export const saveSupplyItem = (id: number, v: SupplyItemInput) => call<{ id: number }>(id ? `items/${id}` : "items", id ? "PUT" : "POST", v, "Позиция с таким названием уже есть.");
export const setSupplyItem = (id: number, v: Partial<Pick<SupplyItem, "rest_required" | "active" | "kit">>) => call<unknown>(`items/${id}/settings`, "PUT", v);
export const deleteSupplyItem = (id: number) => call<unknown>(`items/${id}`, "DELETE", undefined, "Позиция есть в заявках — её можно только убрать из бланка.");
export type SupplyGroupInput = Pick<SupplyGroup, "name" | "weekly" | "order_day" | "delivery_day" | "stores">;
export const saveSupplyGroup = (id: number, v: SupplyGroupInput) => call<{ id: number }>(id ? `groups/${id}` : "groups", id ? "PUT" : "POST", v, "Такая группа уже есть.");
export const deleteSupplyGroup = (id: number) => call<unknown>(`groups/${id}`, "DELETE", undefined, "У группы есть даты в графике или заявки — удалить её нельзя.");
export const restoreSupplyDay = (group: number, day: string) => call<unknown>(`groups/${group}/restore`, "PUT", { day });
export const loadSupplySchedule = (month: string) => call<{ today: string; windows: SupplyWindow[] }>(`schedule?month=${month}`);
export type SupplyWindowInput = { group_id: number; from: string; to: string; deliver: string; repeat: number };
// left — the months already having a window, not changed by the repetition.
export const saveSupplyWindow = (id: number, v: SupplyWindowInput) =>
 call<{ left: number }>(id ? `windows/${id}` : "windows", id ? "PUT" : "POST", v, "Эти даты пересекаются с другим приёмом группы, или в этом месяце приём уже назначен, или приём уже открыт.");
export const deleteSupplyWindow = (id: number) => call<unknown>(`windows/${id}`, "DELETE", undefined, "По этим датам уже есть оформленные заявки.");

export const loadSupplyRequests = (month: string) => call<{ today: string; first: string; requests: SupplyRequest[] }>(`requests?month=${month}`);
export const loadSupplyRequest = (id: number) => call<SupplyRequest>(`requests/${id}`);
export const loadSupplyPrint = (ids: number[]) => call<SupplyRequest[]>("requests/print", "POST", { ids });
export const createSupplyRequest = (v: { kind: SupplyKind; store_id: string; to: string; deliver: string }) => call<SupplyRequest>("requests", "POST", v, "У этого магазина уже есть заявки, выберите «Дозаявка».");
// from — the status of the requests: submitted ones go to the picking, the picked ones are shipped.
export const nextSupplyRequests = (ids: number[], from: 1 | 2) => call<unknown>("requests/next", "PUT", { ids, from }, "Часть заявок уже в другом статусе, ничего не изменено. Мы обновили список.");
export const setSupplyLine = (id: number, item: number, value: number, add = false) => call<SupplyRequest>(`requests/${id}/line`, "PUT", { item_id: item, value, add }, moved);
export const submitSupplyRequest = (id: number) => call<SupplyRequest>(`requests/${id}/submit`, "PUT", {}, moved);
export const backSupplyRequest = (id: number) => call<SupplyRequest>(`requests/${id}/back`, "PUT", {}, moved);
export const returnSupplyRequest = (id: number, reason: string, until: string) => call<SupplyRequest>(`requests/${id}/return`, "PUT", { reason, until }, moved);
export const extendSupplyRequest = (id: number, until: string) => call<SupplyRequest>(`requests/${id}/extend`, "PUT", { until }, moved);
export const deleteSupplyRequest = (id: number) => call<unknown>(`requests/${id}`, "DELETE", undefined, moved);

/* ---------- the store («Сервис-деск») ---------- */
type DraftLine = { item_id: number; ordered: number; rest: number | null };
const closed = "Бланк уже закрыт: истёк срок или заявку изменил центральный офис.";
export const loadStoreSupplies = (store: string) => call<SupplyView>(`store?${new URLSearchParams({ store_id: store })}`);
export const saveSupplyDraft = (id: number, store_id: string, lines: DraftLine[], comment: string) => call<SupplyRequest>(`store/${id}/draft`, "PUT", { store_id, lines, comment }, closed);
export const sendSupplyDraft = (id: number, store_id: string, lines: DraftLine[], comment: string) => call<SupplyRequest>(`store/${id}/submit`, "PUT", { store_id, lines, comment }, closed);
export const editStoreSupply = (id: number, store_id: string) => call<SupplyRequest>(`store/${id}/edit`, "PUT", { store_id }, "Изменить уже нельзя: срок истёк или заявку начали собирать.");
export const acceptSupply = (id: number, store_id: string, lack: Record<string, number>, comment: string) => call<SupplyRequest>(`store/${id}/accept`, "PUT", { store_id, lack, comment }, "Заявку уже приняли или вернули в сборку.");

/* ---------- the picking (the application «Сборка хозтоваров») ---------- */
export const loadPicking = () => call<SupplyView>("picking");
export const findPicking = (id: number) => call<{ id: number; status: number }>(`picking/${id}`);
// The picker with the badge, null — no one has it.
export const findPicker = async (badge: string) => { try { return await call<{ id: number; name: string }>("picking/badge", "POST", { badge }); } catch (e) { if ((e as SupplyError).status === 404) return null; throw e; } };
// picker — the one who came in by the badge, 0 — the user signed in (an admin).
export const markPicking = (id: number, item: number, picked: boolean, quantity: number, picker: number) => call<SupplyRequest>(`picking/${id}/lines/${item}`, "PUT", { picked, quantity, picker }, moved);
export const shipPicking = (id: number, picker: number) => call<SupplyRequest>(`picking/${id}/ship`, "PUT", { picker }, moved);
export const undoPicking = (id: number, picker: number) => call<SupplyRequest>(`picking/${id}/undo`, "PUT", { picker }, "Исправить уже нельзя: магазин принял заявку.");

// The photo of a position; the stamp in the address lets the browser keep it.
export const supplyPhotoURL = (i: Pick<SupplyItem, "id" | "photo">) => `/api/rms/supplies/items/${i.id}/photo?v=${encodeURIComponent(i.photo)}`;
