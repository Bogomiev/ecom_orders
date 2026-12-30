import { authenticatedFetch } from "@/shared/api/auth";

export enum TaskService {
 CashCollection = "cash_collection",
 PricePrint = "price_print",
 WithoutService = "without_service",
 Stoppers = "stoppers",
 ShelfLife = "shelf_life",
 PhotoReport = "photo_report",
}
export const taskServiceLabels: Record<TaskService, string> = {
 [TaskService.CashCollection]: "Инкассация",
 [TaskService.PricePrint]: "Печать ценников",
 [TaskService.WithoutService]: "Отсутствует",
 [TaskService.Stoppers]: "Стопперы",
 [TaskService.ShelfLife]: "Контроль сроков годности",
 [TaskService.PhotoReport]: "Фотоотчёт",
};
export type TaskType = { id: number; name: string; short_name: string; service: TaskService; icon: string | null; color: string; color_dark: string; is_active: boolean; sort_order: number; custom_fields: Record<string, unknown> };
export type Schedule = { id: number; task_type_id: number; frequency: number; period_from: string; period_to: string; days: number[]; time: string | null; is_active: boolean; stores: string[] };
export type TaskTypeInput = Omit<TaskType, "id">;
export type ScheduleInput = Omit<Schedule, "id">;
// conflict — what a refusal by the state of the records means for this call.
export async function rmsRequest<T>(path: string, method = "GET", body?: unknown, conflict = "Запись используется в связанных таблицах или такое имя уже существует."): Promise<T> {
 const response = await authenticatedFetch(`/api/rms/${path}`, { method, ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }) });
 const data = await response.json();
 if (!response.ok) throw new Error(response.status === 409 ? conflict : response.status === 400 ? "Проверьте заполнение полей." : data.messages?.join("\n") || "Ошибка RMS");
 return data.data;
}
export async function rmsList<T>(resource: string, filters = ""): Promise<T[]> {
 const out: T[] = [];
 for (let offset = 0; ; offset += 100) {
  const page = await rmsRequest<T[]>(`${resource}?limit=100&offset=${offset}${filters ? `&${filters}` : ""}`);
  out.push(...page);
  if (page.length < 100) return out;
 }
}
export function typeInput(v: TaskType): TaskTypeInput {
 const { name, short_name, service, icon, color, color_dark, is_active, sort_order, custom_fields } = v;
 return { name, short_name, service, icon, color, color_dark, is_active, sort_order, custom_fields: custom_fields ?? {} };
}
export function scheduleInput(v: Schedule): ScheduleInput {
 const { task_type_id, frequency, period_from, period_to, days, time, is_active, stores } = v;
 return { task_type_id, frequency, period_from, period_to, days, time, is_active, stores };
}
