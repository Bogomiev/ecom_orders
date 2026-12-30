import type { DayHours, SpecialDay } from "../store-directory/model";
import { daysBetween, shiftDay } from "../temperature/model";
import { plural } from "../motivation/model";

// «Графики и табели» of «АРМ ТУ»: who is to come out in a store (the rule of a seller with the days changed by hand) and who did
// (the badges scanned and the actions on the devices of the stores), the timesheet made of both. All of it is counted here;
// RMS keeps the rules, the changed days, the marks, the days of a timesheet corrected by hand and what was exported.
export type Absence = "" | "vacation" | "sick" | "trip";
export type Rule = "c" | "wd" | "man";
export type ScheduleStore = { id: string; code: string; name: string; address: string; tu: string; owner: string; legal_entity: string; hours: DayHours[] | null; special_days: SpecialDay[] };
export type ScheduleStaff = { id: number; name: string; post: string; phone: string; tab_no: string; store_id: string; rule: Rule; rule_from: string; shift_from: string; shift_to: string; blocked_on: string; barcode: string; created: string };
// store_id "" with no absence — a day off; rule: true (only sent) — the day follows the rule again.
export type Shift = { executor_id: number; day: string; store_id: string; absence: Absence; rule?: boolean };
// auto — went out by the end of the day by itself, last — the last action on a device.
export type Mark = { executor_id: number; day: string; store_id: string; in: string; out: string; auto: boolean; last: string };
export type DayEdit = { executor_id: number; day: string; code: Code; hours: number; comment: string; user: string; at: string };
export type Exported = { store_id: string; from: string; to: string; sig: string; user: string; at: string };
export type Schedule = { now: string; from: string; to: string; stores: ScheduleStore[]; people: ScheduleStaff[]; shifts: Shift[]; marks: Mark[]; days: DayEdit[]; exports: Exported[] };
export type StaffInput = { name: string; store_id: string; post: string; phone: string; rule: Rule; rule_from: string; shift_from: string; shift_to: string };

export const palette = ["#2F7FD0", "#E07B39", "#2E9E6A", "#9A55C9", "#C23B6E", "#5A6B12"];
export const absenceNames: Record<Exclude<Absence, "">, [string, string, string]> = { vacation: ["Отпуск", "О", "отп."], sick: ["Больничный", "Б", "бол."], trip: ["Командировка", "К", "ком."] };
export const ruleNames: Record<Rule, string> = { c: "2 через 2", wd: "Пн–Пт", man: "Без графика — ставлю смены сам" };
export const weekdaysShort = ["пн", "вт", "ср", "чт", "пт", "сб", "вс"];
const months = ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"];
const monthsOf = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];

export const weekdayNo = (day: string) => (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;
export const dayNo = (day: string) => Number(day.slice(8));
export const isWeekend = (day: string) => weekdayNo(day) > 4;
export const dayLabel = (day: string) => `${weekdaysShort[weekdayNo(day)]}, ${dayNo(day)} ${monthsOf[Number(day.slice(5, 7)) - 1]}`;
export const monthName = (month: string) => months[Number(month.slice(5, 7)) - 1];
export const monthTitle = (month: string) => { const n = monthName(month); return `${n[0].toUpperCase()}${n.slice(1)} ${month.slice(0, 4)}`; };
export const dayRu = (day: string) => `${day.slice(8)}.${day.slice(5, 7)}.${day.slice(0, 4)}`;
export const weekStart = (day: string) => shiftDay(day, -weekdayNo(day));
export const daysOf = (from: string, to: string) => Array.from({ length: daysBetween(from, to) + 1 }, (_, i) => shiftDay(from, i));
export const monthOf = (day: string) => day.slice(0, 7);
export function shiftMonth(month: string, by: number) { const d = new Date(`${month}-01T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + by); return d.toISOString().slice(0, 7); }
export const monthEnd = (month: string) => shiftDay(`${shiftMonth(month, 1)}-01`, -1);
export function weekTitle(from: string) {
 const to = shiftDay(from, 6), m = (d: string) => monthsOf[Number(d.slice(5, 7)) - 1];
 return monthOf(from) === monthOf(to) ? `${dayNo(from)}–${dayNo(to)} ${m(to)}` : `${dayNo(from)} ${m(from)} – ${dayNo(to)} ${m(to)}`;
}
const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
export const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join("").toUpperCase();
export const postOf = (p: Pick<ScheduleStaff, "post">) => p.post || "Продавец";
export const tabNo = (p: Pick<ScheduleStaff, "tab_no">) => p.tab_no || "—";

const key = (id: number, day: string) => `${id}|${day}`;
export type Index = { data: Schedule; today: string; time: number; stores: Map<string, ScheduleStore>; people: Map<number, ScheduleStaff>; staff: Map<string, ScheduleStaff[]>; shifts: Map<string, Shift>; marks: Map<string, Mark>; days: Map<string, DayEdit> };
export function indexOf(data: Schedule): Index {
 const marks = new Map<string, Mark>(), staff = new Map<string, ScheduleStaff[]>();
 for (const m of data.marks) { const k = key(m.executor_id, m.day), was = marks.get(k); marks.set(k, was ? joinMarks(was, m) : m); }
 for (const p of data.people) { const list = staff.get(p.store_id); if (list) list.push(p); else staff.set(p.store_id, [p]); }
 return { data, today: data.now.slice(0, 10), time: minutes(data.now.slice(11)), marks, staff, stores: new Map(data.stores.map(s => [s.id, s])), people: new Map(data.people.map(p => [p.id, p])), shifts: new Map(data.shifts.map(s => [key(s.executor_id, s.day), s])), days: new Map(data.days.map(d => [key(d.executor_id, d.day), d])) };
}
const later = (a: string, b: string) => a > b ? a : b;
// A day in two stores is one day: from the first coming in to the last going out, in the store of the first.
function joinMarks(a: Mark, b: Mark): Mark {
 const [x, y] = !a.in || b.in && b.in < a.in ? [b, a] : [a, b], end = later(x.out || x.last, x.last) >= later(y.out || y.last, y.last) ? x : y;
 return { ...x, in: x.in || y.in, out: end.out, auto: end.auto, last: later(x.last, y.last) };
}

// The hours of a store on the day; null — closed, undefined — not set.
export function storeDay(s: ScheduleStore | undefined, day: string): [string, string] | null | undefined {
 const special = s?.special_days.find(d => d.day === day);
 if (special && !special.open) return null;
 if (special?.opens && special.closes) return [special.opens, special.closes];
 if (!s?.hours?.some(Boolean)) return undefined;
 return s.hours[weekdayNo(day)];
}
// The store the rule sends the seller to on the day, "" — a day off.
function byRule(ix: Index, p: ScheduleStaff, day: string) {
 if (p.rule === "man" || !p.rule_from) return "";
 const n = daysBetween(p.rule_from, day);
 return n >= 0 && (p.rule === "c" ? n % 4 < 2 : !isWeekend(day)) && storeDay(ix.stores.get(p.store_id), day) !== null ? p.store_id : "";
}
export const left = (p: ScheduleStaff, day: string) => p.blocked_on !== "" && day >= p.blocked_on;
// What is planned for the day: at — the store ("" — none), absence.
export type Plan = { at: string; absence: Absence };
export function planOf(ix: Index, p: ScheduleStaff, day: string): Plan {
 if (left(p, day)) return { at: "", absence: "" };
 const s = ix.shifts.get(key(p.id, day));
 return s ? { at: s.store_id, absence: s.absence } : { at: byRule(ix, p, day), absence: "" };
}
// The hours of the shift: of the seller or of the store that day; null — not known.
export function shiftOf(ix: Index, p: ScheduleStaff, day: string, at: string): [string, string] | null {
 return p.shift_from && p.shift_to ? [p.shift_from, p.shift_to] : storeDay(ix.stores.get(at), day) ?? null;
}
export const shiftText = (s: [string, string] | null) => s ? `${s[0]}–${s[1]}` : "время не задано";
export const shiftShort = (s: [string, string] | null) => s ? `${s[0]}–${s[1]}`.replace(/:00/g, "") : "смена";

// The change that makes the day as wanted: a day the rule gives anyway follows the rule again.
export function change(ix: Index, p: ScheduleStaff, day: string, want: Plan): Shift {
 const same = !want.absence && want.at === byRule(ix, p, day);
 return { executor_id: p.id, day, store_id: want.at, absence: want.absence, ...(same ? { rule: true } : {}) };
}
export function applyShifts(data: Schedule, list: Shift[]): Schedule {
 const changed = new Set(list.map(s => key(s.executor_id, s.day)));
 return { ...data, shifts: [...data.shifts.filter(s => !changed.has(key(s.executor_id, s.day))), ...list.filter(s => !s.rule && s.day >= data.from && s.day <= data.to)] };
}

// The people of a store for the days: its own (those gone before the days are left out) and the guests who come out in it.
export type Crew = { p: ScheduleStaff; color: string; guest: boolean };
export function crewOf(ix: Index, store: string, days: string[]): Crew[] {
 const own = (ix.staff.get(store) ?? []).filter(p => !left(p, days[0]));
 const guests = [...new Set(ix.data.shifts.filter(s => s.store_id === store && s.day >= days[0] && s.day <= days[days.length - 1]).map(s => s.executor_id))].map(id => ix.people.get(id)).filter((p): p is ScheduleStaff => p !== undefined && p.store_id !== store);
 return [...own, ...guests].map((p, i) => ({ p, color: palette[i % palette.length], guest: i >= own.length }));
}
export const onDuty = (ix: Index, store: string, day: string, crew: Crew[]) => crew.filter(c => planOf(ix, c.p, day).at === store);
// A day nobody comes out though the store works.
export const isGap = (ix: Index, store: string, day: string, crew: Crew[]) => storeDay(ix.stores.get(store), day) !== null && !onDuty(ix, store, day, crew).length;
export const gapsOf = (ix: Index, store: string, days: string[]) => { const crew = crewOf(ix, store, days); return days.filter(d => isGap(ix, store, d, crew)); };

// What happened on the day: ok, late (min minutes), no — did not come, wait — not yet, extra — came without a shift; null — nothing.
export type Fact = { k: "ok" | "late" | "no" | "wait" | "extra"; min: number; mark: Mark | null };
export const LATE = 5;
export function factOf(ix: Index, p: ScheduleStaff, day: string): Fact | null {
 if (day > ix.today) return null;
 const mark = ix.marks.get(key(p.id, day)) ?? null, { at } = planOf(ix, p, day);
 if (!at) return mark ? { k: "extra", min: 0, mark } : null;
 const shift = shiftOf(ix, p, day, at);
 if (!mark) return { k: day === ix.today && (!shift || ix.time < minutes(shift[0])) ? "wait" : "no", min: 0, mark };
 const min = shift && mark.in ? minutes(mark.in) - minutes(shift[0]) : 0;
 return min > LATE ? { k: "late", min, mark } : { k: "ok", min: 0, mark };
}
export function factText(f: Fact | null) {
 if (!f) return "";
 const came = f.mark?.in ? `отметка ${f.mark.in}` : "работал(а) без отметки прихода";
 return f.k === "ok" ? came : f.k === "late" ? `опоздание ${f.min} мин · ${came}` : f.k === "no" ? "невыход" : f.k === "wait" ? "смена ещё не началась" : `${came}, смены в графике нет`;
}

// The timesheet. The hour of lunch is taken off a shift longer than 6 hours, the hours are rounded to a half.
export const codes = { "Я": "Явка", "В": "Выходной", "ОТ": "Отпуск", "Б": "Больничный", "К": "Командировка", "ДО": "Отпуск без оплаты", "ПР": "Прогул", "НН": "Неявка, причина не выяснена" } as const;
export type Code = keyof typeof codes;
const absenceCodes: Record<Exclude<Absence, "">, Code> = { vacation: "ОТ", sick: "Б", trip: "К" };
export const paidHours = (min: number) => Math.max(0, Math.round((min - (min > 360 ? 60 : 0)) / 30) / 2);
export const hoursRu = (h: number) => String(Math.round(h * 10) / 10).replace(".", ",");
export const diffRu = (h: number, plan: number) => { const v = Math.round((h - plan) * 10) / 10; return v ? `${v > 0 ? "+" : "−"}${hoursRu(Math.abs(v))}` : "0"; };
// How long before the end of the shift the last action still means the seller worked till the end.
const TAIL = 60;
// code "" — the day is not over yet (wait) or the seller did not work here then; plan — the hours of the shift; flag — what to
// check; auto — what it was before the correction.
export type TimesheetDay = { day: string; code: Code | ""; hours: number; wait: boolean; at: string; plan: number; shift: [string, string] | null; in: string; out: string; late: number; flag: string; comment: string; edit: DayEdit | null; auto: { code: Code | ""; hours: number } };
export function timesheetDay(ix: Index, p: ScheduleStaff, day: string): TimesheetDay {
 const v: TimesheetDay = { day, code: "", hours: 0, wait: day >= ix.today, at: "", plan: 0, shift: null, in: "", out: "", late: 0, flag: "", comment: "", edit: null, auto: { code: "", hours: 0 } };
 if (v.wait) return v;
 const plan = planOf(ix, p, day), mark = ix.marks.get(key(p.id, day)), edit = ix.days.get(key(p.id, day));
 v.at = plan.at || (mark?.store_id ?? "");
 v.shift = plan.at ? shiftOf(ix, p, day, plan.at) : null;
 v.plan = v.shift ? paidHours(minutes(v.shift[1]) - minutes(v.shift[0])) : 0;
 if (plan.absence) { v.code = absenceCodes[plan.absence]; if (mark) { v.in = mark.in; v.flag = `Есть отметки, хотя стоит ${absenceNames[plan.absence][0].toLowerCase()}`; } }
 else if (mark) Object.assign(v, worked(v, mark));
 else if (plan.at) { v.code = "НН"; v.flag = "Невыход: укажите причину"; }
 else if (!left(p, day) && day >= p.created) v.code = "В";
 v.auto = { code: v.code, hours: v.hours };
 if (!edit) return v;
 return { ...v, code: edit.code, hours: edit.hours, comment: edit.comment, flag: "", edit };
}
function worked({ shift, plan }: TimesheetDay, m: Mark): Partial<TimesheetDay> {
 const out = m.auto ? "" : m.out, late = shift && m.in ? minutes(m.in) - minutes(shift[0]) : 0;
 const v = { code: "Я" as Code, in: m.in, out, late: late > LATE ? late : 0 };
 const start = !shift ? m.in : late > LATE ? m.in : shift[0];
 const till = (end: number, from: string) => paidHours(Math.max(0, end - minutes(from)));
 if (!m.in && !shift) return { ...v, flag: "Нет отметки прихода: укажите часы" };
 if (out) return { ...v, hours: till(shift ? Math.min(minutes(shift[1]), minutes(out)) : minutes(out), start), flag: m.in ? "" : "Нет отметки прихода: часы с начала смены" };
 if (shift) return m.last && minutes(m.last) >= minutes(shift[1]) - TAIL ? { ...v, hours: till(minutes(shift[1]), start), flag: m.in ? "" : "Нет отметки прихода: часы с начала смены" } : { ...v, hours: plan, flag: "Нет отметки ухода: часы стоят по графику" };
 return m.last ? { ...v, hours: till(minutes(m.last), start), flag: "Нет отметки ухода: часы до последнего действия" } : { ...v, flag: "Нет отметки ухода: укажите часы" };
}
export type Total = { days: number; hours: number; plan: number; flags: number; absent: Partial<Record<Code, number>> };
export function totalOf(list: TimesheetDay[]): Total {
 const t: Total = { days: 0, hours: 0, plan: 0, flags: 0, absent: {} };
 for (const d of list) {
  if (d.wait || !d.code) continue;
  if (d.code === "Я") { t.days++; t.hours += d.hours; } else if (d.code !== "В") t.absent[d.code] = (t.absent[d.code] ?? 0) + 1;
  t.plan += d.plan; if (d.flag) t.flags++;
 }
 return t;
}
export type Half = 0 | 1 | 2;
export const periodDays = (month: string, half: Half) => daysOf(`${month}-${half === 2 ? "16" : "01"}`, half === 1 ? `${month}-15` : monthEnd(month));
// open — the days are not over, chk — some are to be checked, ready, sent — exported, chg — changed after it.
export type SheetState = "open" | "chk" | "ready" | "sent" | "chg";
export type SheetRow = { p: ScheduleStaff; color: string; days: TimesheetDay[]; total: Total };
export type StoreSheet = { store: ScheduleStore; rows: SheetRow[]; state: SheetState; flags: number; sig: string; sent: Exported | null; days: number; hours: number; plan: number };
export function storeSheet(ix: Index, store: ScheduleStore, days: string[]): StoreSheet {
 const last = days[days.length - 1];
 const rows = (ix.staff.get(store.id) ?? []).filter(p => !left(p, days[0])).map((p, i) => { const list = days.map(d => timesheetDay(ix, p, d)); return { p, color: palette[i % palette.length], days: list, total: totalOf(list) }; });
 const sum = (f: (t: Total) => number) => rows.reduce((n, r) => n + f(r.total), 0), flags = sum(t => t.flags);
 const sig = hash(rows.map(r => `${r.p.id}:${r.days.map(d => d.code + d.hours).join()}`).join("|")), sent = ix.data.exports.find(e => e.store_id === store.id && e.from === days[0] && e.to === last) ?? null;
 return { store, rows, flags, sig, sent, state: last >= ix.today ? "open" : flags ? "chk" : !sent ? "ready" : sent.sig === sig ? "sent" : "chg", days: sum(t => t.days), hours: sum(t => t.hours), plan: sum(t => t.plan) };
}
function hash(text: string) {
 let a = 5381, b = 52711;
 for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = (a * 33 ^ c) >>> 0; b = (b * 31 + c) >>> 0; }
 return a.toString(16).padStart(8, "0") + b.toString(16).padStart(8, "0");
}
export const canExport = (s: StoreSheet) => s.rows.length > 0 && (s.state === "ready" || s.state === "chg" || s.state === "sent");
export function dayTip(ix: Index, p: ScheduleStaff, d: TimesheetDay) {
 if (d.wait) return `${dayLabel(d.day)}: день ещё не закончился`;
 if (!d.code) return `${dayLabel(d.day)}: сотрудник ещё не работал`;
 return [`${p.name}, ${dayLabel(d.day)}: ${codes[d.code].toLowerCase()}${d.code === "Я" ? `, ${hoursRu(d.hours)} ч` : ""}`, d.in && `приход ${d.in}, уход ${d.out || "—"}`, d.at && d.at !== p.store_id && `в «${ix.stores.get(d.at)?.name ?? "закрытый магазин"}»`, d.flag, d.comment].filter(Boolean).join(" · ");
}
export function editError(code: Code, hours: number, comment: string) {
 if (code === "Я" && !(hours > 0 && hours <= 24)) return "Укажите часы: от 0,5 до 24";
 return code === "НН" && !comment.trim() ? "Для кода НН напишите, почему причина не выяснена" : "";
}
export function staffError(v: StaffInput, isNew: boolean) {
 if (isNew && v.name.trim().split(/\s+/).length < 2) return "Укажите фамилию и имя";
 if (isNew && !v.store_id) return "Выберите магазин";
 if (v.rule !== "man" && !v.rule_from) return "Укажите первую смену";
 if (Boolean(v.shift_from) !== Boolean(v.shift_to)) return "Укажите начало и конец смены";
 return v.shift_from && v.shift_from >= v.shift_to ? "Смена должна заканчиваться позже, чем начинается" : "";
}
export const staffWord = (n: number) => `${n} ${plural(n, "сотрудник", "сотрудника", "сотрудников")}`;
export const shiftWord = (n: number) => `${n} ${plural(n, "смена", "смены", "смен")}`;
export const sheetWord = (n: number) => `${n} ${plural(n, "табель", "табеля", "табелей")}`;
