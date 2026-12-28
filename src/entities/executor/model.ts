import type { Technician } from "../equipment-request/model";
import { shiftDay } from "../temperature/model";

// «Исполнители»: what the sellers, the pickers of the warehouse and the technicians did for the days from..to. The sellers
// come from 1C and are known by the name, the pickers and the technicians are users kept in RMS.
export type Seller = { name: string; stores: string[]; shifts: number; receipts: number; amount: number; checks: number; last: string };
// id 0 — gathered under a name no picker has now; badge «» — the user is the device of the warehouse.
export type Picker = { id: number; badge: string; name: string; requests: number; positions: number; pieces: number; last: string };
// work and ext — the requests now (his and handed over to the contractors), late of them; hours — the mean time from the
// opening of a request to its closing.
export type TechnicianResults = Technician & { work: number; ext: number; late: number; closed: number; hours: number | null; last: string };
export type Executors = { today: string; from: string; to: string; sellers: Seller[]; pickers: Picker[]; technicians: TechnicianResults[]; regions: { id: number; name: string }[] };
export const maxBadgeLength = 64;
export type ExecutorKind = "sellers" | "pickers" | "technicians";
export type Period = { from: string; to: string };

export const thisMonth = (today: string): Period => ({ from: `${today.slice(0, 8)}01`, to: today });
export function lastMonth(today: string): Period { const to = shiftDay(`${today.slice(0, 8)}01`, -1); return { from: `${to.slice(0, 8)}01`, to }; }
// RMS counts a year at most.
export const periodError = ({ from, to }: Period) => !from || !to ? "Укажите период" : from > to ? "Начало позже конца" : shiftDay(from, 366) < to ? "Период — не больше года" : "";

// «45 мин», «7 ч», «2 дн 5 ч».
export function hoursText(hours: number | null) {
 if (hours === null) return "—";
 if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} мин`;
 const n = Math.round(hours), days = Math.floor(n / 24);
 return days ? `${days} дн${n % 24 ? ` ${n % 24} ч` : ""}` : `${n} ч`;
}
export const personMatches = (text: string, query: string) => { const all = text.toLowerCase(); return query.trim().toLowerCase().split(/\s+/).every(w => all.includes(w)); };
// By a column: the numbers from the largest, the names from «А»; back — the other way. The absent ones are always last.
export function sortBy<T extends { name: string }>(list: T[], key: keyof T, back: boolean): T[] {
 return list.toSorted((a, b) => {
  const x = a[key], y = b[key];
  if ((x === null || x === "") !== (y === null || y === "")) return x === null || x === "" ? 1 : -1;
  const n = key === "name" ? a.name.localeCompare(b.name, "ru") : typeof x === "number" && typeof y === "number" ? y - x : String(y).localeCompare(String(x));
  return (back ? -n : n) || a.name.localeCompare(b.name, "ru");
 });
}
