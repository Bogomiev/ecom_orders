import { rmsRequest } from "@/entities/task/api";
import type { Executors, People, Period, PersonInput } from "./model";

// null — the current month till today.
export const loadExecutors = (period: Period | null) => rmsRequest<Executors>(`admin/executors${period ? `?from=${period.from}&to=${period.to}` : ""}`);
export const loadPeople = () => rmsRequest<People>("admin/executors/people");
// id 0 — a new one; the token and the PIN come back for a technician, to hand over.
export type PersonCreated = { id: number; user_token?: string; pin?: string };
export const savePerson = (id: number, input: PersonInput) => rmsRequest<PersonCreated | undefined>(`admin/executors/people${id ? `/${id}` : ""}`, id ? "PUT" : "POST", input,
 input.type === "technician" ? "Не удалось сохранить: проверьте регионы, табельный номер и есть ли должность с приложением «Заявки мастера»." : "Не удалось сохранить: такой табельный номер, связь с пользователем или сборщик с таким именем уже есть.");
export const deletePerson = (id: number) => rmsRequest<unknown>(`admin/executors/people/${id}`, "DELETE", undefined, "Удалить нельзя: у исполнителя есть незакрытые заявки или связанные записи. Заблокируйте его.");
// badge "" — RMS makes a new one, else the code of the badge the person has already.
export const reissueBadge = (id: number, badge: string) => rmsRequest<unknown>(`admin/executors/people/${id}/badge`, "POST", { badge }, "Такой штрихкод уже у другого исполнителя.");
export const markPrinted = (ids: number[]) => rmsRequest<unknown>("admin/executors/printed", "POST", { ids });
// The token and the PIN of an executor there is (the PIN null — unknown).
export async function executorCredentials(id: number) {
 const [user, { pin }] = await Promise.all([rmsRequest<{ user_token: string }>(`users/${id}`), rmsRequest<{ pin: string }>(`users/${id}/pin`)]);
 return { user_token: user.user_token, pin: pin || null };
}
