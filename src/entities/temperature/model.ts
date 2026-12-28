import type { EquipmentType, TemperatureMode } from "../equipment-type/model";
import { requestText, type EquipmentRequest } from "../equipment-request/model";
import { formatTemp, type StorageGroup } from "../storage-group/model";

// «Журналы температур»: the stores measure their cooled equipment in the morning and in the evening and control the units
// out of their mode every 30 minutes. RMS keeps the rules of the day and tells the state of every slot and unit. Stamps are
// YYYY-MM-DDTHH:MM:SS of the timezone of the network.
export type SlotName = "morning" | "evening";
export type ReadingState = "ok" | "warn" | "crit" | "off";
export type Reading = { at: string; slot: SlotName | "control"; value: number | null; state: ReadingState; reported: boolean; employee: string };
// A unit out of order: since the first reading out of its mode; stale — not measured on the day yet; restarted — the last
// reading of the day is critical (the store restarts the unit), failed — the restart did not help; due — the next control
// today (HH:MM, "" — none), late — it is missed. repaired — the technician has repaired it, the store is to measure it.
export type Problem = { off: boolean; crit: boolean; value: number | null; at: string; since: string; reported: boolean; stale: boolean; restarted: boolean; failed: boolean; repaired: boolean; due: string; late: boolean };
export type TemperatureUnit = { id: number; store_id: string; type_id: number; no: number; name: string; place: string; mode: TemperatureMode; problem: Problem | null; request: EquipmentRequest | null; readings: Reading[] };
// none — nothing is expected: the journal has not begun; fill and fix — the store may hand the slot in or correct it now.
export type Slot = { state: "" | "ahead" | "open" | "done" | "late" | "missed" | "none"; from: string; due: string; at: string; late_minutes: number; fixed_at: string; employee: string; room: number | null; fill: boolean; fix: boolean };
export type NotMeasured = "" | "no_units" | "no_cold" | "no_hours" | "day_off";
export type TemperatureStore = {
 id: string; code: string; name: string; address: string; region: string; tu: string; format: string; opens: string; closes: string; na: NotMeasured;
 morning: Slot; evening: Slot; off: number; alarm: number; last: string;
};
type Moment = { now: string; today: string; day: string; first: string };
export type TemperatureDay = Moment & { started: string; stores: TemperatureStore[]; problems: TemperatureUnit[] };
export type TemperatureSheet = Moment & { store: TemperatureStore; units: TemperatureUnit[] };
export type TemperatureStoreView = TemperatureSheet & { types: EquipmentType[]; groups: StorageGroup[] };
export type TemperatureLog = { today: string; from: string; unit: TemperatureUnit; readings: Reading[] };
export type CheckInput = { store_id: string; slot: SlotName | "control"; fix: boolean; employee: string; room: number | null; readings: { unit_id: number; value: number | null; off: boolean; reported: boolean; request: boolean; comment: string }[] };

// The task of the stores and their requests are hidden for now: true shows them in «Задания» and «Сервис-деск» (and only then
// they are loaded). A testing store (its card in «Администрирование») has them already.
export const TEMPERATURE_TASK_SHOWN: boolean = false;

// The limits of a typed temperature, °C (as in RMS).
export const minReading = -60, maxReading = 45;

export type Tone = "g" | "w" | "c";
export const stateNames: Record<ReadingState, [Tone, string]> = { ok: ["g", "норма"], warn: ["w", "не в норме"], crit: ["c", "критично"], off: ["c", "не работает"] };
export const notMeasured: Record<Exclude<NotMeasured, "">, string> = { no_units: "Оборудование не настроено", no_cold: "Нет холодильного оборудования", no_hours: "Не задан режим работы", day_off: "Выходной" };
// Why nothing is measured is a matter of the settings, not of the day.
export const notSet = (s: Pick<TemperatureStore, "na">) => s.na === "no_units" || s.na === "no_cold" || s.na === "no_hours";

export const clock = (stamp: string) => stamp.slice(11, 16);
export const shiftDay = (day: string, by: number) => { const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + by); return d.toISOString().slice(0, 10); };
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to.slice(0, 10)}T00:00:00Z`) - Date.parse(`${from.slice(0, 10)}T00:00:00Z`)) / 86_400_000);
export const shortDay = (day: string) => `${day.slice(8, 10)}.${day.slice(5, 7)}`;
export const longDay = (day: string) => new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
export const weekday = (day: string) => new Intl.DateTimeFormat("ru-RU", { weekday: "long", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
// «сегодня», «вчера» or the date.
export function relativeDay(stamp: string, today: string) {
 const n = daysBetween(stamp, today);
 return n === 0 ? "сегодня" : n === 1 ? "вчера" : shortDay(stamp);
}
export const formatValue = (v: number | null) => v === null ? "—" : formatTemp(v);

// The term of the last slot has passed without a check: what is with the equipment is not known.
export const noData = (s: TemperatureStore) => s.na === "" && (s.evening.state === "missed" || s.morning.state === "missed" && !s.evening.at);
export const anyMissed = (s: TemperatureStore) => s.morning.state === "missed" || s.evening.state === "missed";

// The kind of a reading (its index in the readings of the unit): a slot, a control of a unit out of its mode, or a reading
// out of the schedule.
export function slotName(readings: Reading[], i: number) {
 const r = readings[i], was = readings[i - 1];
 return r.slot === "morning" ? "утро" : r.slot === "evening" ? "вечер" : !was || was.state === "ok" ? "вне графика" : "повторный";
}

// What is being done with a unit out of order now: what is with its request, or the store controls it.
export function actionText(u: Pick<TemperatureUnit, "problem" | "request">, morning: Slot["state"], now: string): [Tone, string] {
 const p = u.problem!;
 if (u.request) return requestText(u.request, now);
 const told = p.reported ? "управляющему сообщили" : "";
 const upper = (v: string) => v[0].toUpperCase() + v.slice(1);
 if (p.stale) {
  if (morning === "missed") return ["c", "Сегодня не измерили"];
  return ["w", morning === "done" || morning === "late" ? "Сегодня не измерили" : "Ждём утренний замер"];
 }
 if (p.off) return ["c", `Заявки нет${told && `, ${told}`}`];
 const control = p.late ? `контроль просрочен с ${p.due}` : p.due ? `контроль в ${p.due}` : "контроль утром";
 if (p.failed) return ["c", `Перезапуск не помог, заявки нет${told && `, ${told}`}, ${control}`];
 if (p.restarted) return [p.late ? "c" : "w", `Перезапущено, ${control}`];
 return [p.late ? "c" : "w", upper(control)];
}

// The state of a unit on the sheet of a day: out of order, back to the norm, the norm, or not measured.
export function unitState(u: Pick<TemperatureUnit, "problem" | "readings"> & { request?: EquipmentRequest | null }, today: boolean): [Tone | "", string] {
 const p = u.problem;
 if (p?.stale) return [p.off ? "c" : "w", `${p.off ? "не работает" : "аварийный режим"} с ${shortDay(p.since)}`];
 if (p?.off && !p.repaired) return ["c", u.request ? "не работает, заявка в техслужбе" : "не работает"];
 if (p) {
  const control = p.late ? `, контроль просрочен с ${p.due}` : !today ? "" : p.due ? `, контроль в ${p.due}` : ", контроль утром";
  return [p.crit || p.late ? "c" : "w", `${p.repaired ? "отремонтировано" : u.request ? "заявка в техслужбе" : p.failed ? "перезапуск не помог" : p.crit ? "критично, перезапущено" : "не в норме"}${control}`];
 }
 const last = u.readings.at(-1);
 if (!last) return ["", "нет замера"];
 return ["g", u.readings.some(r => r.state !== "ok") ? `вернулась к норме в ${clock(last.at)}` : "норма"];
}

// Out of order now: what does not work first, then where the office must step in, then the oldest.
export function sortProblems(units: TemperatureUnit[], stores: Map<string, TemperatureStore>, now: string) {
 const act = (u: TemperatureUnit) => actionText(u, stores.get(u.store_id)?.morning.state ?? "", now)[0] === "c" ? 0 : 1;
 const code = (u: TemperatureUnit) => stores.get(u.store_id)?.code ?? "";
 return units.filter(u => u.problem).sort((a, b) => Number(b.problem!.off) - Number(a.problem!.off) || act(a) - act(b) ||
  a.problem!.since.localeCompare(b.problem!.since) || Number(b.problem!.crit) - Number(a.problem!.crit) || code(a).localeCompare(code(b)) || a.id - b.id);
}

export const storeMatches = (s: TemperatureStore, query: string) => {
 const text = [s.code, s.name, s.address, s.region, s.tu].join(" ").toLowerCase();
 return query.trim().toLowerCase().split(/\s+/).every(w => text.includes(w));
};

// The stores by the region and its territorial managers, or by the format.
export type Grouping = "admin" | "format";
export type StoreNode = { key: string; label: string; note: string; stores: TemperatureStore[]; children: StoreNode[] };
const formatTitles: Record<string, string> = { dobro: "Доброфлот", ikor: "Икорный" };
export function groupStores(stores: TemperatureStore[], by: Grouping): StoreNode[] {
 const split = (list: TemperatureStore[], prefix: string, name: (s: TemperatureStore) => string, empty: string, note = "") => {
  const map = new Map<string, TemperatureStore[]>();
  for (const s of list) map.set(name(s), [...map.get(name(s)) ?? [], s]);
  return [...map].sort(([a], [b]) => Number(!a) - Number(!b) || a.localeCompare(b, "ru"))
   .map(([label, items]): StoreNode => ({ key: `${prefix}:${label}`, label: label || empty, note: label ? note : "", stores: items, children: [] }));
 };
 if (by === "format") return split(stores, "f", s => formatTitles[s.format] ?? "", "Формат не указан");
 return split(stores, "r", s => s.region, "Регион не указан").map(r => ({ ...r, children: split(r.stores, `${r.key}/t`, s => s.tu, "Управляющий не назначен", "территориальный управляющий") }));
}

/* ---------- the window of the store ---------- */

// The sign is a button beside the field (a keyboard of numbers has no minus); a typed minus works too.
export type Typed = { raw: string; minus: boolean; off: boolean; told: boolean };
export function typedValue(t: Pick<Typed, "raw" | "minus">): number | null | "bad" {
 const text = t.raw.trim().replace(",", ".").replace(/[−–]/g, "-");
 if (!text) return null;
 if (!/^-?\d+(\.\d)?$/.test(text)) return "bad";
 const n = Math.abs(Number(text)), v = n === 0 ? 0 : t.minus || text.startsWith("-") ? -n : n;
 return v < minReading || v > maxReading ? "bad" : v;
}
// As RMS judges it: the alarm begins at the upper threshold itself and below the lower one.
export function judge(mode: TemperatureMode, v: number): "ok" | "warn" | "crit" {
 if (mode.alarm_lo !== null && v < mode.alarm_lo || mode.alarm_hi !== null && v >= mode.alarm_hi) return "crit";
 return v < mode.lo || v > mode.hi ? "warn" : "ok";
}
// The territorial manager must be told of a unit whose restart did not help — once, and only while there is no request for it.
export const mustTell = (was: Problem | null, state: ReadingState, request = false) => !request && !was?.reported && state === "crit" && Boolean(was?.restarted);
// The reading sends a request for the unit to the technical service by itself.
export const sendsRequest = (was: Problem | null, state: ReadingState | null, request: boolean) => !request && (state === "off" || state === "crit" && Boolean(was?.restarted));
export type RowState = { value: number | null; state: ReadingState | null; bad: boolean; tone: Tone | ""; text: string; tell: boolean; ready: boolean };
// request — there is one for the unit already or this reading opens it.
export function rowState(u: TemperatureUnit, t: Typed, was: Problem | null = u.problem, request = Boolean(u.request)): RowState {
 const row = (patch: Partial<RowState>): RowState => ({ value: null, state: null, bad: false, tone: "", text: "", tell: false, ready: false, ...patch });
 if (t.off) return row({ state: "off", tone: "c", text: "не работает", ready: true });
 const value = typedValue(t);
 if (value === null) return row({});
 if (value === "bad") return row({ bad: true, tone: "c", text: "проверьте число" });
 const state = judge(u.mode, value), tell = mustTell(was, state, request);
 return row({ value, state, tone: stateNames[state][0], text: state === "warn" ? value > u.mode.hi ? "выше нормы" : "ниже нормы" : stateNames[state][1], tell, ready: !tell || t.told });
}
export const roomState = (t: Typed) => { const v = typedValue(t); return { value: v === "bad" ? null : v, bad: v === "bad", ready: v !== null && v !== "bad" }; };
// What was wrong with a unit before the slot being corrected: a correction is not a second measurement.
export function problemBefore(u: TemperatureUnit, slot: SlotName, today: string): Problem | null {
 const i = u.readings.findIndex(r => r.slot === slot), earlier = i < 0 ? u.readings : u.readings.slice(0, i);
 const last = earlier.at(-1), old = u.problem && u.problem.since.slice(0, 10) < today;
 const base: Problem = { off: false, crit: false, value: null, at: "", since: "", reported: Boolean(old && u.problem!.reported), stale: false, restarted: false, failed: false, repaired: false, due: "", late: false };
 if (!last || last.state === "ok") return old ? base : null;
 return { ...base, off: last.state === "off", crit: last.state === "crit", restarted: last.state === "crit", reported: base.reported || earlier.some(r => r.reported) };
}
// The form begins with the sign of the mode; a unit that does not work stays so till the store says it does.
export function typedDraft(u: TemperatureUnit, reading?: Reading): Typed {
 if (reading) return { raw: reading.value === null ? "" : String(Math.abs(reading.value)).replace(".", ","), minus: (reading.value ?? u.mode.set) < 0, off: reading.state === "off", told: reading.reported };
 return { raw: "", minus: u.mode.hi <= 0, off: Boolean(u.problem?.off && !u.problem.repaired), told: false };
}
// The label of a unit is scanned as EQ-42 (УЙ-42 with the Russian layout).
export function scannedUnit(code: string) {
 const m = /^(?:EQ|УЙ)-?(\d+)$/i.exec(code.trim());
 return m ? Number(m[1]) : null;
}
// When the next control of a unit out of its mode is: in half an hour, or in the morning when the store closes earlier.
export function nextControl(now: string, closes: string) {
 const minutes = (v: string) => Number(v.slice(0, 2)) * 60 + Number(v.slice(3, 5));
 return minutes(clock(now)) + 30 > minutes(closes) ? "завтра утром" : "через 30 минут";
}
