import { rmsRequest } from "@/entities/task/api";
import type { Executors, Period } from "./model";

// null — the current month till today.
export const loadExecutors = (period: Period | null) => rmsRequest<Executors>(`admin/executors${period ? `?from=${period.from}&to=${period.to}` : ""}`);
// The pickers and the technicians are kept in RMS as users; id 0 — a new one: its token and PIN come back to hand over.
export type ExecutorCreated = { id: number; user_token: string; pin: string };
const save = (path: string, id: number, input: unknown, conflict: string) => rmsRequest<ExecutorCreated | undefined>(`admin/executors/${path}${id ? `/${id}` : ""}`, id ? "PUT" : "POST", input, conflict);
export const saveTechnician = (id: number, input: { name: string; phone: string; region_ids: number[] }) => save("technicians", id, input, "Не удалось сохранить: проверьте регионы и есть ли должность с приложением «Заявки мастера».");
export const savePicker = (id: number, input: { name: string; badge: string }) => save("pickers", id, input, "Такой бейдж или сборщик с таким именем уже есть.");
export const deleteExecutor = (id: number) => rmsRequest<unknown>(`users/${id}`, "DELETE", undefined, "Удалить нельзя: сотрудник связан с другими записями. Заблокируйте вход в разделе «Пользователи».");
// The token and the PIN of an executor there is (the PIN null — unknown).
export async function executorCredentials(id: number) {
 const [user, { pin }] = await Promise.all([rmsRequest<{ user_token: string }>(`users/${id}`), rmsRequest<{ pin: string }>(`users/${id}/pin`)]);
 return { user_token: user.user_token, pin: pin || null };
}
