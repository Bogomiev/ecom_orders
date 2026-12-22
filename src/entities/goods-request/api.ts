import { authenticatedFetch } from "@/shared/api/auth";
import type { GoodsRequest, RequestEvent, RequestSettings, RequestStores, StoreReturn } from "./model";

// The requests of the stores (RMS opens them to the roles given «АРМ товароведа» and the admins). A request already
// decided by someone else answers 409.
async function request<T>(path: string, method = "GET", body?: unknown): Promise<T> {
 const response = await authenticatedFetch(`/api/rms/${path}`, { method, ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }) });
 const data = await response.json().catch(() => ({}));
 if (!response.ok) throw new Error(response.status === 409 ? "Заявку уже решили — список обновлён" : response.status === 404 ? "Заявка не найдена" : data.messages?.join("\n") || "Ошибка RMS");
 return data.data;
}
// The active requests and those changed in the last days (30 by default, RMS gives 90 at most).
const period = (days: number) => days > 30 ? `?days=${days}` : "";
export const loadGoodsRequests = (days = 30) => request<GoodsRequest[]>(`goods_requests${period(days)}`);
export const approveGoodsRequest = (id: number, discount: number | null, message: string) => request<GoodsRequest>(`goods_requests/${id}/approve`, "PUT", { discount, message });
export const rejectGoodsRequest = (id: number, message: string) => request<GoodsRequest>(`goods_requests/${id}/reject`, "PUT", { message });
export const checkGoodsRequest = (id: number) => request<GoodsRequest>(`goods_requests/${id}/check`, "PUT");
// Cancels the approval (automatic or not): the request is pending again and waits for the office.
export const revokeGoodsRequest = (id: number) => request<GoodsRequest>(`goods_requests/${id}/revoke`, "PUT");
// Stops the automatic approval of a pending markdown: the office decides it.
export const holdGoodsRequest = (id: number) => request<GoodsRequest>(`goods_requests/${id}/hold`, "PUT");
// The requests and the returns with this number (of the request or a part of the one of the document), however old.
export const searchGoodsRequests = (query: string) => request<{ requests: GoodsRequest[]; returns: StoreReturn[] }>(`goods_requests/search?q=${encodeURIComponent(query)}`);
export const saveRequestSettings = (settings: RequestSettings) => request<null>("goods_requests/settings", "PUT", settings);
// The return requests of the stores (read only): the list and one with its lines and marking codes.
export const loadStoreReturns = (days = 30) => request<StoreReturn[]>(`goods_requests/returns${period(days)}`);
export const loadStoreReturn = (id: string) => request<StoreReturn>(`goods_requests/returns/${encodeURIComponent(id)}`);
// The changes of a request, the oldest first.
export const loadRequestHistory = (id: number) => request<RequestEvent[]>(`goods_requests/${id}/history`);
// The stores with their managers, the managers of the department and the user; a store assigned to a manager (null —
// not assigned), shared by all the users of the application.
export const loadRequestStores = () => request<RequestStores>("goods_requests/stores");
export const setStoreMerchandiser = (store: string, merchandiser: number | null) => request<null>(`goods_requests/stores/${encodeURIComponent(store)}`, "PUT", { merchandiser_id: merchandiser });
