// «Фотоотчёты» (from the «АРМ территориального управляющего» prototype): a store takes photos of its equipment and of the
// areas switched on for it, the territorial manager accepts the report or asks to take some photos again (RMS keeps it all).
import { dayLabel } from "../schedule/model";

export type Orient = "" | "v" | "h";
export type PhotoRule = { orient: Orient; dist_from: number | null; dist_to: number | null; hint: string };
// id: e<unit> of the equipment or a<area>; sample — the set of the examples (see samples), frames — the names of the photos.
export type PhotoItem = PhotoRule & { id: string; group: "e" | "a"; sample: string; name: string; place: string; frames: string[]; comment: string };
export type PhotoShot = { id: string; object: string; frame: number; round: number; note: string; taken_at: string };
export type PhotoRemark = { round: number; object: string; frame: number; extra: boolean; text: string };
export type PhotoLate = { reason: string; till: string; at: string };
export type ReportStatus = "draft" | "sent" | "retake" | "ok";
export type PhotoReport = {
 id: number; store_id: string; day: string; status: ReportStatus; due: string; round: number; items: PhotoItem[]; shots: PhotoShot[]; remarks: PhotoRemark[]; skipped: Record<string, string>; late: PhotoLate | null;
 employee: string; sent_at: string; redone_at: string; retake_at: string; checked_by: string; checked_at: string;
};
export type PhotoPrevious = { object: string; frame: number; id: string; day: string; remark: string };
export type PhotoReportView = PhotoReport & { previous: PhotoPrevious[] };
export type PhotoStore = { id: string; name: string; address: string; tu: string; owner: string };
// id 0 — nothing was shot yet; ready of objects are shot.
export type PhotoRow = { id: number; store: PhotoStore; status: ReportStatus; due: string; sent_at: string; redone_at: string; late: PhotoLate | null; ready: number; objects: number; shots: number; problems: number; remarks: number; thumbs: string[] };
export type PhotoDay = { now: string; day: string; days: string[]; rows: PhotoRow[] };
export type PhotoArea = PhotoRule & { id: number; name: string; frames: number; sample: string };
export type PhotoAreaInput = PhotoRule & { name: string; frames: number; store_ids: string[] };
export type PhotoStoreConfig = PhotoStore & { equipment: PhotoItem[]; on: number[]; comments: Record<string, string> };
export type PhotoConfig = { areas: PhotoArea[]; stores: PhotoStoreConfig[] };
export type AreaChange = { area_id: number; store_id: string; on?: boolean; comment?: string };

// The task of the stores is hidden for now: true shows it in «Задания» (and only then it is loaded). A testing store
// (its card in «Администрирование») has it already.
export const PHOTO_REPORT_TASK_SHOWN: boolean = false;

export const PROBLEM = "problem";
export const maxText = 300, maxAreaName = 60, maxAreaHint = 500, maxAreaFrames = 6, maxFrame = 29;

// The examples of the instruction (public/photo-guide) by the kind of an object: tx — how to shoot when the settings do not
// say, pp — what to check before.
type Sample = { ok: string[]; no: [string, string][]; tx?: string; pp?: string };
const usualCheck = "Нет пустых мест, товар стоит лицом к покупателю, на всё есть актуальные ценники.";
const noRules: Sample = { ok: [], no: [], pp: "В кадре порядок, нет посторонних предметов." };
const samples: Record<string, Sample> = {
 hs: { ok: ["hs1", "hs2"], no: [["hsy", "Пустые места, нет ценников"], ["hsx", "Снято сбоку"]], tx: "Каждую сторону снимайте отдельно, стоя прямо. Должны читаться продукция и ценники." },
 ms: { ok: ["ms1"], no: [["ms2", "Пустые места на полках"]], tx: "Шкаф целиком, стоя прямо. Должны читаться продукция и ценники." },
 bn: { ok: ["bn1", "bn2"], no: [], tx: "Снимите бонету сверху так, чтобы в кадры попали все секции с ценниками.", pp: "Во всех секциях нет пустых мест, продукция разложена аккуратно, ценники актуальны." },
 ps: { ok: ["ps1"], no: [["psx", "Пустая полка"]], tx: "Станьте прямо: в кадре все полки стойки и ценники." },
 st: { ok: ["st1"], no: [["stx", "Пустые места, этикетка отвёрнута"]], tx: "Все полки в кадре. Если стеллаж длинный — добавьте кадры, чтобы он вошёл целиком." },
 ca: { ok: ["ca1"], no: [["cax", "Нет ценников, пустое место, кадр обрезан"]] },
 ha: { ok: ["ha1", "ha2"], no: [], pp: "В зале порядок, проходы свободны." },
 en: { ok: ["en1", "en2"], no: [], pp: "Вывеска и вход чистые, объявления висят ровно." },
 ni: { ok: [], no: [], pp: "Подсветка включена." },
 de: { ok: ["de1"], no: [["dex", "Снято сбоку"]], pp: "На столе нет личных вещей и посторонних предметов." },
 jt: { ok: ["jt1"], no: [], pp: "Журнал заполнен разборчиво, без пропусков." },
 jc: { ok: [], no: [], pp: "Журнал заполнен разборчиво, без пропусков." },
};
export type Guide = { ok: string[]; no: [string, string][]; hint: string; check: string };
export function guideOf(item: Pick<PhotoItem, "sample" | "hint" | "group">): Guide {
 const s = samples[item.sample] ?? noRules;
 return { ok: s.ok.map(guideImage), no: s.no.map(([k, t]) => [guideImage(k), t]), hint: item.hint || s.tx || "", check: s.pp ?? usualCheck };
}
const guideImage = (key: string) => `/photo-guide/${key}.webp`;
export const photoUrl = (id: string, small = false) => `/api/rms/photo_reports/photos/${id}/content${small ? "?small=1" : ""}`;

export const orientNames: Record<Exclude<Orient, "">, string> = { v: "Вертикально", h: "Горизонтально" };
const metre = (v: number) => String(v).replace(".", ",");
export function distanceText(v: Pick<PhotoRule, "dist_from" | "dist_to">) {
 const from = v.dist_from ?? v.dist_to, to = v.dist_to ?? v.dist_from;
 return from === null || to === null ? "" : `${from === to ? metre(from) : `${metre(from)}–${metre(to)}`} м`;
}
export const itemTitle = (item: Pick<PhotoItem, "name" | "place">) => item.place ? `${item.name}, ${item.place}` : item.name;
export const frameTitle = (item: Pick<PhotoItem, "frames"> | undefined, frame: number) => item?.frames[frame] ?? "Дополнительный кадр";

export const clock = (stamp: string) => stamp.slice(11, 16);
export const minutesBetween = (from: string, to: string) => Math.round((Date.parse(`${to}:00Z`) - Date.parse(`${from}:00Z`)) / 60_000);
export function durationText(min: number) {
 const days = Math.floor(min / 1440), h = Math.floor(min % 1440 / 60), m = min % 60;
 return days ? `${days} дн.${h ? ` ${h} ч` : ""}` : [h ? `${h} ч` : "", m || !h ? `${m} мин` : ""].filter(Boolean).join(" ");
}
// The time of a day of the report: another day is named.
export const stampText = (stamp: string, day: string) => stamp.slice(0, 10) === day ? clock(stamp) : `${clock(stamp)}, ${dayLabel(stamp.slice(0, 10))}`;

export type ReportState = "wait" | "none" | "new" | "retake" | "ok";
export const reportStates: Record<ReportState, [string, string]> = { wait: ["Срок не наступил", ""], none: ["Не сдан", "c"], new: ["На проверке", "w"], retake: ["Ждём пересъёмку", "c"], ok: ["Принят", "g"] };
export const stateOf = (r: { status: ReportStatus; due: string }, now: string): ReportState => r.status === "ok" ? "ok" : r.status === "retake" ? "retake" : r.status === "sent" ? "new" : now < r.due ? "wait" : "none";
export type ReportFilter = "all" | "none" | "new" | "retake" | "ok";
export const reportFilters: Record<ReportFilter, string> = { all: "Все", none: "Не сдали", new: "На проверке", retake: "Пересъёмка", ok: "Приняты" };
export const passes = (state: ReportState, f: ReportFilter) => f === "all" || (f === "none" ? state === "none" || state === "wait" : state === f);
const order: Record<ReportState, number> = { none: 0, new: 1, retake: 2, wait: 3, ok: 4 };
export const sortRows = (rows: PhotoRow[], now: string) => [...rows].sort((a, b) => order[stateOf(a, now)] - order[stateOf(b, now)] || a.store.name.localeCompare(b.store.name, "ru", { numeric: true }));

// What a row says: when it was sent and what matters now.
export function rowText(r: PhotoRow, now: string): { when: string; note: string } {
 const state = stateOf(r, now), day = r.due.slice(0, 10), over = r.sent_at ? minutesBetween(r.due, r.sent_at) : 0;
 return {
  when: r.sent_at ? `Сдан в ${stampText(r.sent_at, day)}${over > 0 ? `, позже срока на ${durationText(over)}` : ""}` : state === "wait" ? `Срок до ${clock(r.due)}` : now.slice(0, 10) > day ? "Отчёта нет" : `Просрочка ${durationText(minutesBetween(r.due, now))}`,
  note: !r.sent_at && r.late ? `Сдаст до ${r.late.till}: ${r.late.reason}` : state === "retake" ? `Переснять: ${r.remarks}` : r.redone_at && state === "new" ? "Пересъёмка получена" : r.problems && state === "new" ? `Проблемные места: ${r.problems}` : "",
 };
}

// The photo of a frame now: of the last retake.
export const shotOf = (r: Pick<PhotoReport, "shots">, object: string, frame: number) => r.shots.filter(s => s.object === object && s.frame === frame).reduce<PhotoShot | undefined>((a, b) => !a || b.round > a.round ? b : a, undefined);
export const framesOf = (r: Pick<PhotoReport, "shots">, object: string) => [...new Set(r.shots.filter(s => s.object === object).map(s => s.frame))].sort((a, b) => a - b);
export type Photo = { item: PhotoItem | null; frame: number; shot: PhotoShot };
// All the photos of a report in the order of its objects, the places the store points at — last.
export function photosOf(r: Pick<PhotoReport, "items" | "shots">): Photo[] {
 const of = (item: PhotoItem | null, object: string) => framesOf(r, object).map(frame => ({ item, frame, shot: shotOf(r, object, frame)! }));
 return [...r.items.flatMap(item => of(item, item.id)), ...of(null, PROBLEM)];
}
// What to take again now (the remarks of the last check).
export const openRemarks = (r: Pick<PhotoReport, "status" | "round" | "remarks">) => r.status === "retake" ? r.remarks.filter(v => v.round === r.round) : [];
export const redone = (r: Pick<PhotoReport, "shots" | "round">, v: PhotoRemark) => r.shots.some(s => s.object === v.object && s.frame === v.frame && s.round === r.round);
// The mark of a photo taken after a remark: again or one more.
export const takenAgain = (p: Photo) => p.shot.round === 0 || !p.item ? "" : p.frame < p.item.frames.length ? "Переснято" : "Добавлено";

export type Earlier = { id: string; title: string; short: string; remark: string };
// The same photo before: ahead of a retake and in the reports before.
export function earlierOf(r: PhotoReportView, p: Photo): Earlier[] {
 if (!p.item) return [];
 const own = r.shots.filter(s => s.object === p.item!.id && s.frame === p.frame && s.round < p.shot.round).sort((a, b) => b.round - a.round)
  .map(s => ({ id: s.id, title: "До пересъёмки", short: "до пересъёмки", remark: r.remarks.find(v => v.object === s.object && v.frame === s.frame && v.round > s.round && v.round <= p.shot.round)?.text ?? "" }));
 return [...own, ...r.previous.filter(v => v.object === p.item!.id && v.frame === p.frame).map(v => ({ id: v.id, title: dayLabel(v.day), short: dayLabel(v.day).split(", ")[1], remark: v.remark }))];
}

// The store: whether an object is shot; the next photo to take (null — nothing).
export const frameWanted = (r: PhotoReport, item: PhotoItem) => openRemarks(r).filter(v => v.object === item.id);
export function itemDone(r: PhotoReport, item: PhotoItem) {
 if (r.status === "retake") return frameWanted(r, item).every(v => redone(r, v));
 return Boolean(r.skipped[item.id]) || item.frames.every((_, i) => shotOf(r, item.id, i));
}
export function nextFrame(r: PhotoReport, item: PhotoItem): number | null {
 if (r.status === "retake") return frameWanted(r, item).find(v => !redone(r, v))?.frame ?? null;
 const i = item.frames.findIndex((_, f) => !shotOf(r, item.id, f));
 return i < 0 ? null : i;
}
export const freeFrame = (r: PhotoReport, object: string, from = 0) => { const used = framesOf(r, object); let f = from; while (used.includes(f)) f++; return f; };
// What the store has to do now: the objects shown and how many photos or objects are left.
export function progressOf(r: PhotoReport) {
 const again = r.status === "retake", items = again ? r.items.filter(i => frameWanted(r, i).length) : r.items, done = r.items.filter(i => itemDone(r, i)).length;
 return { items, done, left: again ? openRemarks(r).filter(v => !redone(r, v)).length : r.items.length - done };
}
export const canShoot = (r: Pick<PhotoReport, "status">) => r.status === "draft" || r.status === "retake";
// The hours to promise the report by: after now and after the time it is due.
export function lateHours(now: string, due: string) {
 const from = Number(clock(now > due ? now : due).slice(0, 2)) + 1;
 return Array.from({ length: Math.max(1, 23 - from) }, (_, i) => `${String(Math.min(from + i, 23)).padStart(2, "0")}:00`);
}

// «Что снимать»: the objects of a store by the settings.
export function configItems(config: PhotoConfig, store: PhotoStoreConfig): PhotoItem[] {
 return [...store.equipment, ...config.areas.filter(a => store.on.includes(a.id)).map(a => areaItem(a, store.comments[a.id] ?? ""))];
}
export const areaItem = (a: PhotoArea, comment = ""): PhotoItem => ({ ...a, id: `a${a.id}`, group: "a", place: "", comment, frames: Array.from({ length: a.frames }, (_, i) => a.frames > 1 ? `Кадр ${i + 1}` : "Один кадр") });
export const photosWanted = (config: PhotoConfig, store: PhotoStoreConfig) => configItems(config, store).reduce((n, i) => n + i.frames.length, 0);
export function applyChanges(config: PhotoConfig, list: AreaChange[]): PhotoConfig {
 const by = new Map<string, AreaChange[]>();
 for (const c of list) by.set(c.store_id, [...by.get(c.store_id) ?? [], c]);
 return { ...config, stores: config.stores.map(s => {
  const changes = by.get(s.id);
  if (!changes) return s;
  const on = new Set(s.on), comments = { ...s.comments };
  for (const c of changes) {
   if (c.on === true) on.add(c.area_id); else if (c.on === false) on.delete(c.area_id);
   if (c.comment !== undefined) { if (c.comment) comments[c.area_id] = c.comment; else delete comments[c.area_id]; }
  }
  return { ...s, on: config.areas.map(a => a.id).filter(id => on.has(id)), comments };
 }) };
}
// The areas switched at the stores, only what really changes.
export const switchAreas = (stores: PhotoStoreConfig[], set: Record<number, boolean>): AreaChange[] =>
 stores.flatMap(s => Object.entries(set).filter(([id, on]) => s.on.includes(Number(id)) !== on).map(([id, on]) => ({ area_id: Number(id), store_id: s.id, on })));
// All the stores have the area, none or some of them.
export const switched = (stores: PhotoStoreConfig[], area: number): "all" | "some" | "none" => { const n = stores.filter(s => s.on.includes(area)).length; return !n ? "none" : n === stores.length ? "all" : "some"; };

export type AreaDraft = { name: string; frames: number; orient: Orient; from: string; to: string; hint: string; stores: string[] };
export const areaDraft = (a: PhotoArea | null, stores: PhotoStoreConfig[]): AreaDraft => ({
 name: a?.name ?? "", frames: a?.frames ?? 1, orient: a?.orient ?? "", from: a?.dist_from == null ? "" : metre(a.dist_from), to: a?.dist_to == null ? "" : metre(a.dist_to), hint: a?.hint ?? "",
 stores: a ? stores.filter(s => s.on.includes(a.id)).map(s => s.id) : [],
});
export function distanceInput(from: string, to: string): { from: number | null; to: number | null } | { error: string } {
 const num = (v: string) => { const t = v.trim().replace(",", "."); return t === "" ? null : /^\d{1,2}(\.\d)?$/.test(t) && Number(t) > 0 && Number(t) <= 50 ? Number(t) : NaN; };
 const a = num(from), b = num(to);
 if (Number.isNaN(a) || Number.isNaN(b)) return { error: "Расстояние — число от 0,1 до 50 метров" };
 const lo = a ?? b, hi = b ?? a;
 return lo !== null && hi !== null && lo > hi ? { error: "Расстояние «до» должно быть не меньше «от»" } : { from: lo, to: hi };
}
export function areaInput(d: AreaDraft, areas: PhotoArea[], id: number | null): { input: PhotoAreaInput } | { error: string } {
 const name = d.name.trim(), distance = distanceInput(d.from, d.to);
 if (!name) return { error: "Укажите название участка" };
 if (areas.some(a => a.id !== id && a.name.toLocaleLowerCase("ru") === name.toLocaleLowerCase("ru"))) return { error: "Участок с таким названием уже есть" };
 if ("error" in distance) return distance;
 return { input: { name, frames: d.frames, orient: d.orient, dist_from: distance.from, dist_to: distance.to, hint: d.hint.trim(), store_ids: d.stores } };
}
export type Asked = Pick<PhotoRemark, "object" | "frame" | "extra" | "text">;
