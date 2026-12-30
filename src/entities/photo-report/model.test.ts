import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
 applyChanges, areaDraft, areaInput, configItems, distanceInput, distanceText, durationText, earlierOf, freeFrame, guideOf, itemDone, lateHours, nextFrame, openRemarks, passes, photosOf, photosWanted, progressOf, rowText,
 shotOf, sortRows, stateOf, switchAreas, switched, takenAgain, PROBLEM, type PhotoArea, type PhotoConfig, type PhotoItem, type PhotoReport, type PhotoRow, type PhotoShot,
} from "./model";

const rule = { orient: "", dist_from: null, dist_to: null, hint: "" } as const;
const item = (id: string, frames: string[], more: Partial<PhotoItem> = {}): PhotoItem => ({ ...rule, id, group: id[0] as "e" | "a", sample: "", name: id, place: "", frames, comment: "", ...more });
const shot = (object: string, frame: number, round = 0, note = ""): PhotoShot => ({ id: `${object}-${frame}-${round}`, object, frame, round, note, taken_at: "2026-12-14T10:00" });
const fridge = item("e1", ["Левая сторона", "Правая сторона"], { sample: "hs" }), hall = item("a2", ["Один кадр"], { sample: "ha" });
const report = (v: Partial<PhotoReport> = {}): PhotoReport => ({ id: 1, store_id: "s", day: "2026-12-14", status: "draft", due: "2026-12-14T12:00", round: 0, items: [fridge, hall], shots: [], remarks: [], skipped: {}, late: null,
 employee: "", sent_at: "", redone_at: "", retake_at: "", checked_by: "", checked_at: "", ...v });
const row = (v: Partial<PhotoRow> = {}): PhotoRow => ({ id: 1, store: { id: "s", name: "01_Тверская", address: "", tu: "", owner: "" }, status: "draft", due: "2026-12-14T12:00", sent_at: "", redone_at: "", late: null, ready: 0, objects: 3, shots: 0,
 problems: 0, remarks: 0, thumbs: [], ...v });
const now = "2026-12-14T13:20";

describe("a report for the manager", () => {
 it("tells its state", () => {
  expect([stateOf(row(), "2026-12-14T11:59"), stateOf(row(), now), stateOf(row({ status: "sent" }), now), stateOf(row({ status: "retake" }), now), stateOf(row({ status: "ok" }), now)]).toEqual(["wait", "none", "new", "retake", "ok"]);
  expect([passes("wait", "none"), passes("new", "none"), passes("ok", "all")]).toEqual([true, false, true]);
 });
 it("tells when it was sent and what matters", () => {
  expect(rowText(row(), "2026-12-14T11:00")).toEqual({ when: "Срок до 12:00", note: "" });
  expect(rowText(row({ late: { reason: "Приёмка товара", till: "16:00", at: "2026-12-14T11:50" } }), now)).toEqual({ when: "Просрочка 1 ч 20 мин", note: "Сдаст до 16:00: Приёмка товара" });
  expect(rowText(row(), "2026-12-15T09:00").when).toBe("Отчёта нет");
  expect(rowText(row({ status: "sent", sent_at: "2026-12-14T12:20", problems: 2 }), now)).toEqual({ when: "Сдан в 12:20, позже срока на 20 мин", note: "Проблемные места: 2" });
  expect(rowText(row({ status: "sent", sent_at: "2026-12-14T11:20", redone_at: now, problems: 2 }), now)).toEqual({ when: "Сдан в 11:20", note: "Пересъёмка получена" });
  expect(rowText(row({ status: "retake", sent_at: "2026-12-14T11:20", remarks: 3 }), now).note).toBe("Переснять: 3");
  expect([durationText(0), durationText(60), durationText(1500)]).toEqual(["0 мин", "1 ч", "1 дн. 1 ч"]);
 });
 it("puts what waits for the manager first", () => {
  const list = [row({ id: 1, status: "ok" }), row({ id: 2, status: "sent" }), row({ id: 3 }), row({ id: 4, status: "retake" })];
  expect(sortRows(list, now).map(r => r.id)).toEqual([3, 2, 4, 1]);
 });
 it("shows the last photo of a frame, the ones before are kept", () => {
  const remarks = [{ round: 1, object: "e1", frame: 1, extra: false, text: "Снято сбоку" }];
  const r = report({ status: "sent", round: 1, remarks, shots: [shot(PROBLEM, 0, 0, "Протечка"), shot("e1", 1, 1), shot("e1", 0), shot("e1", 1), shot("a2", 0), shot("a2", 1, 1), shot("e9", 0)] });
  const photos = photosOf(r);
  expect(photos.map(p => p.shot.id)).toEqual(["e1-0-0", "e1-1-1", "a2-0-0", "a2-1-1", "problem-0-0"]);
  expect(photos.map(takenAgain)).toEqual(["", "Переснято", "", "Добавлено", ""]);
  const view = { ...r, previous: [{ object: "e1", frame: 1, id: "p", day: "2026-12-07", remark: "" }, { object: "e1", frame: 0, id: "q", day: "2026-12-07", remark: "Темно" }] };
  expect(earlierOf(view, photos[1])).toEqual([{ id: "e1-1-0", title: "До пересъёмки", short: "до пересъёмки", remark: "Снято сбоку" }, { id: "p", title: "пн, 7 декабря", short: "7 декабря", remark: "" }]);
  expect(earlierOf(view, photos[4])).toEqual([]);
 });
});

describe("a report for the store", () => {
 it("counts what is shot and gives the next photo", () => {
  const r = report({ shots: [shot("e1", 0)] });
  expect([itemDone(r, fridge), nextFrame(r, fridge), nextFrame(r, hall), progressOf(r).left]).toEqual([false, 1, 0, 2]);
  const done = report({ shots: [shot("e1", 0), shot("e1", 1)], skipped: { a2: "Ремонт" } });
  expect([progressOf(done).left, progressOf(done).done, nextFrame(done, fridge), freeFrame(done, "e1", 2), freeFrame(done, PROBLEM)]).toEqual([0, 2, null, 2, 0]);
 });
 it("asks only for the photos of the remarks in a retake", () => {
  const remarks = [{ round: 1, object: "a2", frame: 0, extra: false, text: "старое" }, { round: 2, object: "e1", frame: 1, extra: false, text: "Темно" }, { round: 2, object: "e1", frame: 2, extra: true, text: "Крупно" }];
  const shots = [shot("e1", 0), shot("e1", 1), shot("a2", 0)], r = report({ status: "retake", round: 2, remarks, shots });
  expect(openRemarks(r)).toHaveLength(2);
  expect(progressOf(r)).toMatchObject({ items: [fridge], left: 2 });
  expect(nextFrame(r, fridge)).toBe(1);
  const next = { ...r, shots: [...shots, shot("e1", 1, 2)] };
  expect([nextFrame(next, fridge), progressOf(next).left, shotOf(next, "e1", 1)?.round, itemDone(next, fridge)]).toEqual([2, 1, 2, false]);
 });
 it("offers the hours after now", () => {
  expect(lateHours("2026-12-14T19:40", "2026-12-14T12:00")).toEqual(["20:00", "21:00", "22:00"]);
  expect(lateHours("2026-12-14T23:10", "2026-12-14T12:00")).toEqual(["23:00"]);
  expect(lateHours("2026-12-14T10:10", "2026-12-14T12:00")[0]).toBe("13:00");
 });
 it("has the examples on the disk", () => {
  for (const sample of ["hs", "ms", "bn", "ps", "st", "ca", "ha", "en", "ni", "de", "jt", "jc", ""]) {
   const g = guideOf({ sample, hint: "", group: "e" });
   for (const src of [...g.ok, ...g.no.map(v => v[0])]) expect(existsSync(`public${src}`), src).toBe(true);
   expect(g.check).not.toBe("");
  }
  expect(guideOf({ sample: "hs", hint: "Своё", group: "e" }).hint).toBe("Своё");
 });
});

describe("what to shoot", () => {
 const area = (id: number, name: string, frames = 1): PhotoArea => ({ ...rule, id, name, frames, sample: "" });
 const store = (id: string, on: number[]) => ({ id, name: id, address: "", tu: "", owner: "", equipment: [fridge], on, comments: { 2: "вход" } as Record<string, string> });
 const config: PhotoConfig = { areas: [area(1, "Касса"), area(2, "Зал", 2)], stores: [store("a", [2]), store("b", [1, 2])] };
 it("adds the areas switched on to the equipment", () => {
  expect(configItems(config, config.stores[0]).map(i => [i.id, i.frames.length, i.comment])).toEqual([["e1", 2, ""], ["a2", 2, "вход"]]);
  expect(config.stores.map(s => photosWanted(config, s))).toEqual([4, 5]);
 });
 it("switches the areas at several stores and back", () => {
  expect([switched(config.stores, 1), switched(config.stores, 2)]).toEqual(["some", "all"]);
  const list = switchAreas(config.stores, { 1: true, 2: false });
  expect(list).toEqual([{ area_id: 2, store_id: "a", on: false }, { area_id: 1, store_id: "a", on: true }, { area_id: 2, store_id: "b", on: false }].sort((x, y) => x.store_id.localeCompare(y.store_id) || x.area_id - y.area_id));
  const next = applyChanges(config, [...list, { area_id: 2, store_id: "b", comment: "" }]);
  expect(next.stores.map(s => [s.on, s.comments])).toEqual([[[1], { 2: "вход" }], [[1], {}]]);
 });
 it("checks an area before it is saved", () => {
  const d = { ...areaDraft(null, config.stores), name: " Витрина ", from: "1,5", to: "" };
  expect(areaInput(d, config.areas, null)).toEqual({ input: { name: "Витрина", frames: 1, orient: "", dist_from: 1.5, dist_to: 1.5, hint: "", store_ids: [] } });
  expect(areaInput({ ...d, name: "касса" }, config.areas, null)).toHaveProperty("error");
  expect(areaInput({ ...d, name: "касса" }, config.areas, 1)).toHaveProperty("input");
  expect(areaInput({ ...d, name: " " }, config.areas, null)).toHaveProperty("error");
  expect([distanceInput("3", "2"), distanceInput("x", ""), distanceInput("0", "")].every(v => "error" in v)).toBe(true);
  expect([distanceText({ dist_from: 1.5, dist_to: 2 }), distanceText({ dist_from: 2, dist_to: 2 }), distanceText({ dist_from: null, dist_to: null })]).toEqual(["1,5–2 м", "2 м", ""]);
  expect(areaDraft(config.areas[0], config.stores).stores).toEqual(["b"]);
 });
});
