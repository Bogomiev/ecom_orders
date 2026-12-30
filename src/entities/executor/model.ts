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

// The people of «Исполнители» with their cards. onec — the seller of 1C, onec_badge — its badge there (known after the first
// scan), badge — the one made here; boss_id null — the territorial manager of the store; places — the stores where the person
// came in by the badge, the last first.
export type PersonType = "seller" | "warehouse" | "courier" | "picker" | "technician";
export const personTypes: [PersonType, string][] = [["seller", "Продавец"], ["warehouse", "Сотрудник склада"], ["courier", "Курьер"], ["picker", "Сборщик"], ["technician", "Мастер"]];
export const typeName = (type: PersonType) => personTypes.find(([k]) => k === type)?.[1] ?? type;
// The types a card may get (undefined — a new one): the sellers come from 1C with the first badge scanned in a store and are
// not made here, a technician stays a technician. RMS checks the same.
export const typesFor = (p?: Pick<Person, "type" | "onec">) => personTypes.filter(([k]) => (k !== "seller" || p?.type === "seller" || p?.onec) && (!p || (k === "technician") === (p.type === "technician")));
export type Place = { store_id: string; at: string; now: boolean };
export type PersonInput = { type: PersonType; name: string; store_id: string; post: string; tab_no: string; phone: string; boss_id: number | null; user_id: number | null; blocked: boolean; region_ids: number[] };
export type Person = PersonInput & { id: number; onec: boolean; onec_badge: string; badge: string; badge_at: string; printed_at: string; blocked_on: string; places: Place[] };
export type People = { today: string; executors: Person[]; stores: { id: string; name: string; tu_id: number | null }[]; users: { id: number; name: string; position: string }[]; regions: { id: number; name: string }[] };

export const personCode = (p: Pick<Person, "badge" | "onec_badge">) => p.badge || p.onec_badge;
export const inNow = (p: Pick<Person, "places">) => p.places.some(v => v.now);
// A person who has no badge in the hands: the one made here is not printed yet. A seller of 1C comes with the badge of 1C, a
// technician works by a link.
export const needsBadge = (p: Person) => !p.blocked && p.type !== "technician" && !p.printed_at && (p.badge !== "" || !p.onec);
export type PersonState = "on" | "now" | "nobadge" | "off" | "all";
export const inState = (p: Person, state: PersonState) => state === "all" || (state === "off" ? p.blocked : state === "now" ? inNow(p) : state === "nobadge" ? needsBadge(p) : !p.blocked);
// «10_Арбат» → «Арбат».
export const storeTitle = (name: string) => name.replace(/^\d+_\s*/, "");
// «сегодня 10:12», «вчера 18:00», «12.12.2026 09:00».
export function placeTime(at: string, today: string) {
 const day = at.slice(0, 10), time = at.slice(11, 16);
 return `${day === today ? "сегодня" : day === shiftDay(today, -1) ? "вчера" : `${day.slice(8)}.${day.slice(5, 7)}.${day.slice(0, 4)}`} ${time}`;
}
export const emptyPerson = (): PersonInput => ({ type: "warehouse", name: "", store_id: "", post: "", tab_no: "", phone: "", boss_id: null, user_id: null, blocked: false, region_ids: [] });
export const personInput = ({ type, name, store_id, post, tab_no, phone, boss_id, user_id, blocked, region_ids }: PersonInput): PersonInput => ({ type, name: name.trim(), store_id, post: post.trim(), tab_no: tab_no.trim(), phone: phone.trim(), boss_id, user_id, blocked, region_ids });
// What is wrong in a card ("" — nothing); the others are the rest of the people.
export function personError(v: PersonInput, others: Person[]) {
 const tab = v.tab_no.trim().toLowerCase();
 if (!v.name.trim()) return "Укажите ФИО";
 if (v.type === "seller" && !v.store_id) return "Выберите базовый магазин";
 if (tab && others.some(o => o.tab_no.toLowerCase() === tab)) return "Такой табельный номер уже есть";
 if (v.user_id && v.type !== "technician" && others.some(o => o.user_id === v.user_id)) return "Этот пользователь уже связан с другим исполнителем";
 return v.user_id && v.boss_id === v.user_id ? "Руководитель не может быть самим исполнителем" : "";
}
