import type { EquipmentType, TemperatureMode } from "../equipment-type/model";
import type { StorageGroup } from "../storage-group/model";
import { clock, daysBetween, longDay, relativeDay, shiftDay, shortDay, type Reading, type ReadingState, type Tone } from "../temperature/model";

// «Заявки» of the equipment: a reading of a store opens a request (the unit does not work, the restart did not help, the
// store asked for it), the office gives it to a technician or to a contractor, a reading with the norm closes it. RMS keeps
// the rules. Stamps are YYYY-MM-DDTHH:MM:SS of the timezone of the network, "" — none.
export type RequestStatus = "new" | "work" | "back" | "ext" | "part" | "repl" | "check" | "done";
export type RequestStore = { id: string; code: string; name: string; address: string; region_id: number | null; region: string; tu: string; opens: string; closes: string };
export type RequestUnit = { id: number; type_id: number; no: number; name: string; model: string; inv_no: string; place: string; mode: TemperatureMode | null; value: number | null; state: ReadingState | ""; at: string };
export type RequestEvent = { at: string; text: string; author: string };
export type EquipmentRequest = {
 id: number; number: string; store: RequestStore; unit: RequestUnit; status: RequestStatus; off: boolean; opened_at: string;
 technician_id: number | null; technician: string; technician_phone: string; contractor_id: number | null; contractor: string; contractor_phone: string;
 visit: string; due: string; part: string; repaired_at: string; closed_at: string; late: boolean; events: RequestEvent[];
};
export type Contractor = { id: number; name: string; contact: string; phone: string; email: string; days: number; note: string; active: boolean; store_ids: string[] };
export type ContractorInput = Omit<Contractor, "id">;
export type Technician = { id: number; name: string; phone: string; region_ids: number[]; regions: string[] };
export type RequestOffice = { now: string; from: string; requests: EquipmentRequest[]; technicians: Technician[]; contractors: Contractor[]; stores: RequestStore[] };
export type UnitMarks = { types: EquipmentType[]; groups: StorageGroup[] };
export type TechnicianView = UnitMarks & { now: string; from: string; me: Technician; requests: EquipmentRequest[]; contractors: Contractor[] };
export type RequestCard = { now: string; from: string; store: RequestStore; unit: RequestUnit; request: EquipmentRequest | null; readings: Reading[] };
export type StoreRequests = UnitMarks & { now: string; requests: EquipmentRequest[] };
export type AssignInput = { technician_id: number; contractor_id: number; visit: string; due: string; comment: string };
export type RequestAction = { action: "take" | "visit" | "contractor" | "repaired" | "part" | "replace" | "reopen"; visit?: string; contractor_id?: number; due?: string; comment?: string; works?: string[]; value?: number; part?: string };

export const statusNames: Record<RequestStatus, [string, Tone | "a" | ""]> = {
 new: ["Не взята", "c"], work: ["В работе", "g"], back: ["Снова не в норме", "c"], ext: ["У подрядчика", "a"], part: ["Ждём запчасть", "w"], repl: ["Нужна замена", "c"], check: ["Ждём замер магазина", "w"], done: ["Закрыта", ""],
};
const upper = (v: string) => v && v[0].toUpperCase() + v.slice(1);
export const problemName = (q: Pick<EquipmentRequest, "off">) => q.off ? "Не работает" : "Аварийный режим";
export const executorName = (q: Pick<EquipmentRequest, "contractor" | "technician">) => q.contractor || q.technician;

// «сегодня до 18:00», «завтра до 14:00», «25.12 до 18:00».
export function visitText(visit: string, now: string) {
 const n = daysBetween(now, visit);
 return `${n === 0 ? "сегодня" : n === 1 ? "завтра" : n === -1 ? "вчера" : shortDay(visit)} до ${clock(visit)}`;
}
export const stampText = (stamp: string, now: string) => `${relativeDay(stamp, now.slice(0, 10))}, ${clock(stamp)}`;
// When the request is to be done, for the tables.
export function dueText(q: EquipmentRequest, now: string) {
 switch (q.status) {
  case "done": return stampText(q.closed_at, now);
  case "ext": return `до ${shortDay(q.due)}`;
  case "part": return `запчасть до ${shortDay(q.due)}`;
  case "work": return q.visit ? visitText(q.visit, now) : "время не указано";
  case "check": return "после замера";
  default: return "—";
 }
}
// A request in short: the tone and the words.
export function requestText(q: EquipmentRequest, now: string): [Tone, string] {
 switch (q.status) {
  case "new": return ["c", "Заявка не взята"];
  case "work": return q.visit ? [q.late ? "c" : "g", `${q.technician}, ${visitText(q.visit, now)}`] : ["w", `${q.technician}, время не указано`];
  case "part": return [q.late ? "c" : "w", `Ждём запчасть до ${shortDay(q.due)}`];
  case "ext": return q.late ? ["c", `${q.contractor}: срок прошёл ${shortDay(q.due)}`] : ["w", `${q.contractor}, до ${shortDay(q.due)}`];
  case "repl": return ["c", "Нужна замена оборудования"];
  case "check": return ["w", "Отремонтировано, ждём замер магазина"];
  case "back": return ["c", "После ремонта снова не в норме"];
  default: return ["g", "Закрыта"];
 }
}

/* ---------- the office ---------- */

export type RequestFilter = "open" | "new" | "work" | "ext" | "part" | "repl" | "check" | "done";
export const requestFilters: [RequestFilter, string, (q: EquipmentRequest) => boolean][] = [
 ["open", "Открытые", q => q.status !== "done"], ["new", "Не взяты", q => q.status === "new"], ["work", "У мастеров", q => q.status === "work" || q.status === "back"],
 ["ext", "У подрядчиков", q => q.status === "ext"], ["part", "Ждём запчасть", q => q.status === "part"], ["repl", "Нужна замена", q => q.status === "repl"],
 ["check", "Ждём замер", q => q.status === "check"], ["done", "Закрытые", q => q.status === "done"],
];
// What the office must look at: nobody has taken it or the time has passed.
export const needsOffice = (q: EquipmentRequest) => q.status === "new" || q.late;
export type RequestPick = { filter: RequestFilter; late: boolean; executor: string; query: string };
// executor: "t7" — the technician 7, "c3" — the contractor 3, "" — everyone.
export const executorKey = (q: Pick<EquipmentRequest, "contractor_id" | "technician_id">) => q.contractor_id ? `c${q.contractor_id}` : q.technician_id ? `t${q.technician_id}` : "";
const place: Record<RequestStatus, number> = { new: 0, back: 1, repl: 3, ext: 4, work: 4, part: 5, check: 6, done: 7 };
const order = (q: EquipmentRequest) => q.late && place[q.status] > 2 ? 2 : place[q.status];
export function pickRequests(list: EquipmentRequest[], pick: RequestPick, typeName: (id: number) => string) {
 const words = pick.query.trim().toLowerCase().split(/\s+/), fits = requestFilters.find(f => f[0] === pick.filter)![2];
 return list.filter(q => {
  const text = [q.number, q.store.code, q.store.name, q.store.address, q.store.region, q.store.tu, typeName(q.unit.type_id), q.unit.name].join(" ").toLowerCase();
  return fits(q) && (!pick.late || q.late) && (!pick.executor || executorKey(q) === pick.executor) && words.every(w => text.includes(w));
 }).sort((a, b) => pick.filter === "done" ? b.closed_at.localeCompare(a.closed_at) : order(a) - order(b) || Number(b.off) - Number(a.off) || a.opened_at.localeCompare(b.opened_at) || a.id - b.id);
}

// The requests in work of a technician.
export const workOf = (list: EquipmentRequest[], technician: number) => list.filter(q => q.technician_id === technician && !["new", "ext", "done"].includes(q.status)).length;
// The technicians of the region of the store (no regions — everywhere) and the others.
export function splitTechnicians(list: Technician[], store: Pick<RequestStore, "region_id">) {
 const near = list.filter(t => !t.region_ids.length || store.region_id !== null && t.region_ids.includes(store.region_id));
 return { near, far: list.filter(t => !near.includes(t)) };
}
// Whom to offer: the contractor of the store and the one chosen first, the other working ones apart.
export function splitContractors(list: Contractor[], store: string, chosen: number) {
 const own = list.find(c => c.active && c.store_ids.includes(store)) ?? null;
 const all = list.filter(c => c.active || c.id === chosen), near = all.filter(c => c === own || c.id === chosen);
 return { own, near, far: all.filter(c => !near.includes(c)) };
}
// The visits to choose: the hours of today at least an hour ahead, then tomorrow.
export function visitOptions(now: string) {
 const today = now.slice(0, 10), minutes = Number(now.slice(11, 13)) * 60 + Number(now.slice(14, 16));
 return [...[14, 18, 21].filter(h => h * 60 - minutes >= 60).map(h => `${today}T${h}:00`), ...[14, 18].map(h => `${shiftDay(today, 1)}T${h}:00`)];
}
export const termOf = (now: string, days: number) => shiftDay(now.slice(0, 10), days);
// The terms to choose: the usual one of the contractor, tomorrow, in 4 and in 7 days.
export const dueOptions = (now: string, days: number | undefined) => [...new Set([...(days ? [days] : []), 1, 4, 7])].sort((a, b) => a - b).map(n => termOf(now, n));
// The request goes to one of them.
export type AssignDraft = { to: "technician" | "contractor"; technician: number; visit: string; contractor: number; due: string; comment: string };
export function assignDraft(q: EquipmentRequest, contractors: Contractor[], now: string): AssignDraft {
 const ext = q.status === "ext", own = splitContractors(contractors, q.store.id, 0).own;
 const contractor = ext ? q.contractor_id ?? 0 : own?.id ?? 0, fresh = q.status === "work" && q.visit.slice(0, 16) >= now;
 return { to: ext ? "contractor" : "technician", technician: ext ? 0 : q.technician_id ?? 0, visit: fresh ? q.visit.slice(0, 16) : "", contractor, due: ext && !q.late ? q.due : contractor ? termOf(now, contractors.find(c => c.id === contractor)?.days ?? 3) : "", comment: "" };
}
export const assignReady = (d: AssignDraft, now: string) => d.to === "technician" ? d.technician > 0 : d.contractor > 0 && d.due >= now.slice(0, 10);
export const assignInput = (d: AssignDraft): AssignInput => d.to === "technician"
 ? { technician_id: d.technician, contractor_id: 0, visit: d.visit, due: "", comment: d.comment.trim() } : { technician_id: 0, contractor_id: d.contractor, visit: "", due: d.due, comment: d.comment.trim() };

export function contractorError(input: ContractorInput, id: number, list: Contractor[]) {
 const name = input.name.trim().toLowerCase();
 if (!name) return "Укажите название";
 if (list.some(c => c.id !== id && c.name.trim().toLowerCase() === name)) return "Такой подрядчик уже есть";
 return Number.isInteger(input.days) && input.days >= 1 && input.days <= 60 ? "" : "Срок — от 1 до 60 дней";
}

/* ---------- the technician ---------- */

export type TechnicianTab = "my" | "free" | "ext" | "done";
export const technicianTabs: [TechnicianTab, string, string][] = [["my", "Мои", "У вас нет заявок в работе. Возьмите свободную."], ["free", "Свободные", "Свободных заявок нет."], ["ext", "Подрядчик", "У подрядчиков заявок нет."], ["done", "Закрытые", "Закрытых заявок нет."]];
export const technicianTab = (q: EquipmentRequest): TechnicianTab => q.status === "new" ? "free" : q.status === "ext" ? "ext" : q.status === "done" ? "done" : "my";
const work: Partial<Record<RequestStatus, number>> = { back: 0, work: 1, check: 2, part: 3, repl: 4 };
export function technicianList(list: EquipmentRequest[], tab: TechnicianTab) {
 const old = (a: EquipmentRequest, b: EquipmentRequest) => Number(b.off) - Number(a.off) || a.opened_at.localeCompare(b.opened_at);
 return list.filter(q => technicianTab(q) === tab).sort((a, b) => tab === "done" ? b.closed_at.localeCompare(a.closed_at) : tab === "ext" ? a.due.localeCompare(b.due) || old(a, b)
  : tab === "my" ? work[a.status]! - work[b.status]! || a.visit.localeCompare(b.visit) || old(a, b) : old(a, b));
}
export const WORKS = ["Заправка фреоном", "Чистка конденсатора", "Разморозка", "Замена термостата", "Замена вентилятора", "Замена компрессора", "Регулировка двери", "Другое"];
export const OTHER_WORK = "Другое";
export const mapLink = (store: Pick<RequestStore, "address" | "name">) => `https://yandex.ru/maps/?text=${encodeURIComponent(store.address || store.name)}`;
export const callLink = (phone: string) => `tel:${phone.replace(/[^+\d]/g, "")}`;

/* ---------- the store ---------- */

// The state of a request in the words of the store: the tone, the title, what comes next.
export function storeText(q: EquipmentRequest, now: string): [Tone | "a", string, string] {
 switch (q.status) {
  case "new": return ["c", "Новая", "Ждёт исполнителя"];
  case "work": return ["g", "В работе", q.visit ? `Мастер приедет ${visitText(q.visit, now)}` : "Мастер ещё не указал время"];
  case "part": return ["w", "Ждём запчасть", `До ${shortDay(q.due)}`];
  case "ext": return ["a", "У подрядчика", `Срок до ${shortDay(q.due)}`];
  case "repl": return ["w", "Нужна замена", "Решает центральный офис"];
  case "check": return ["w", "Отремонтировано", "Сделайте контрольный замер"];
  case "back": return ["c", "В работе", "Снова не в норме, вернулась исполнителю"];
  default: return ["g", "Закрыта", q.closed_at ? upper(stampText(q.closed_at, now)) : ""];
 }
}
// What is with the request of a unit, for the form of a check.
export function progressText(q: EquipmentRequest, now: string) {
 switch (q.status) {
  case "work": return q.visit ? `Мастер приедет ${visitText(q.visit, now)}.` : "Мастер назначен, время уточняется.";
  case "part": return `Мастер ждёт запчасть до ${shortDay(q.due)}.`;
  case "ext": return `Заявка у подрядчика, срок до ${shortDay(q.due)}.`;
  case "repl": return "Мастер передал: нужна замена.";
  case "check": return "Мастер закончил ремонт.";
  case "back": return "Заявка вернулась исполнителю.";
  default: return "Заявка уже в техслужбе.";
 }
}
export const openedText = (q: Pick<EquipmentRequest, "opened_at">, now: string) => { const n = daysBetween(q.opened_at, now); return n < 2 ? stampText(q.opened_at, now) : longDay(q.opened_at.slice(0, 10)); };
