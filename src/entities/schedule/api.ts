import { rmsRequest } from "@/entities/task/api";
import type { Code, Schedule, Shift, StaffInput } from "./model";

export const loadSchedule = (from: string, to: string) => rmsRequest<Schedule>(`schedules?from=${from}&to=${to}`);
export const saveShifts = (shifts: Shift[]) => rmsRequest<unknown>("schedules/shifts", "PUT", { shifts });
export const addStaff = (input: StaffInput) => rmsRequest<{ id: number }>("schedules/people", "POST", input, "Такой сотрудник уже есть.");
export const saveStaff = (id: number, input: StaffInput) => rmsRequest<unknown>(`schedules/people/${id}`, "PUT", input);
export const saveDay = (input: { executor_id: number; day: string; code: Code; hours: number; comment: string }) => rmsRequest<unknown>("schedules/timesheets", "PUT", input);
export const resetDay = (id: number, day: string) => rmsRequest<unknown>(`schedules/timesheets/${id}/${day}`, "DELETE");
export const markExported = (from: string, to: string, stores: { store_id: string; sig: string }[]) => rmsRequest<unknown>("schedules/exports", "POST", { from, to, stores });
