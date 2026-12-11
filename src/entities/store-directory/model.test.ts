import { describe, expect, it } from "vitest";
import {
 bulkChanges, bulkFromSample, bulkPatch, cardPatch, counters, emptyBulk, fieldErrors, fieldsOf, filterManagers, filterStores, groupByRegion, groupStores, type Grouping,
 hoursSummary, managerGroups, missing, regionName, shortName, statusLabel, defaultFilters, type DayHours, type DirectoryStore, type StoreOwner,
} from "./model";

const week = (a: DayHours, b: DayHours = a): DayHours[] => [a, a, a, a, a, b, b];
const store = (patch: Partial<DirectoryStore>): DirectoryStore => ({
 id: "s", code: "10001", name: "01_Тверская", address: "Тверская, 12", price_type: "", price_type_promo: "", sale_point_tag: "", created_at: "", updated_at: "",
 status: "on", status_date: "", format: "ikor", region_id: 1, tu_user_id: 12, owner_id: 1, hours: week(["10:00", "22:00"]), special_days: [], ...patch,
});
const owners: StoreOwner[] = [{ id: 1, name: "Собственная сеть", legal_entity: "", franchise: false }, { id: 2, name: "ИП Карпов", legal_entity: "", franchise: true }];

describe("stores directory", () => {
 it("tells the hours in short", () => {
  expect(hoursSummary(null)).toBe("");
  expect(hoursSummary(week(null))).toBe("");
  expect(hoursSummary(week(["10:00", "22:00"]))).toBe("ежедневно 10:00–22:00");
  expect(hoursSummary(week(["09:00", "21:00"], ["10:00", "20:00"]))).toBe("пн–пт 09:00–21:00, сб–вс 10:00–20:00");
  expect(hoursSummary([...week(["09:00", "21:00"]).slice(0, 6), null])).toBe("пн–сб 09:00–21:00, вс выходной");
  expect(hoursSummary([["09:00", "21:00"], null, ["09:00", "21:00"], null, null, null, null])).toBe("по дням");
 });
 it("tells the status and what a store lacks", () => {
  expect(statusLabel(store({}))).toBe("");
  expect(statusLabel(store({ status: "opening", status_date: "2026-12-20" }))).toBe("Открывается 20.12.2026");
  expect(statusLabel(store({ status: "arch", status_date: "2026-08-31" }))).toBe("Архивный с 31.08.2026");
  expect(missing(store({}))).toEqual([]);
  expect(missing(store({ format: "", region_id: null, tu_user_id: null, owner_id: null, hours: null }))).toEqual(["формат", "регион", "ТУ", "владелец", "режим работы"]);
  expect(missing(store({ status: "arch", format: "" }))).toEqual([]);
  expect(shortName("Иванова Анна Сергеевна")).toBe("Иванова А. С.");
 });
 it("filters, counts and groups the stores", () => {
  const stores = [
   store({ id: "a", code: "10002", owner_id: 2 }),
   store({ id: "b", code: "10010", region_id: 2, format: "dobro" }),
   store({ id: "c", code: "10001", status: "opening", tu_user_id: null, owner_id: null, region_id: null }),
   store({ id: "d", code: "8061", name: "ЯЯЯ_8061", status: "arch" }),
   store({ id: "e", code: "10003", address: "Арбат, 24" }),
  ];
  const ids = (f: Partial<typeof defaultFilters>) => filterStores(stores, owners, { ...defaultFilters, ...f }).map(s => s.id);
  expect(ids({})).toEqual(["a", "b", "c", "e"]);
  expect(ids({ status: "all" })).toHaveLength(5);
  expect(ids({ status: "arch" })).toEqual(["d"]);
  expect(ids({ q: "арбат" })).toEqual(["e"]);
  expect(ids({ region: "0" })).toEqual(["c"]);
  expect(ids({ tu: "0" })).toEqual(["c"]);
  expect(ids({ tu: "12", format: "dobro" })).toEqual(["b"]);
  expect(ids({ region: "2" })).toEqual(["b"]);
  expect(ids({ owner: "fr" })).toEqual(["a"]);
  expect(ids({ owner: "own" })).toEqual(["b", "e"]);
  expect(counters(stores, owners)).toEqual({ active: 4, opening: 1, franchise: 1, own: 2 });
  const regions = [{ id: 1, name: "Москва", stores: 3 }, { id: 2, name: "Сочи", stores: 1 }, { id: 3, name: "Уфа", stores: 0 }];
  expect(groupByRegion(stores.filter(s => s.status !== "arch"), regions).map(([r, l]) => [r, l.map(s => s.id)])).toEqual([
   ["Москва", ["a", "e"]], ["Сочи", ["b"]], ["", ["c"]],
  ]);
  // A region no longer in the directory goes with the stores without a region.
  expect(groupByRegion([store({ id: "x", region_id: 9 })], regions)).toEqual([["", [store({ id: "x", region_id: 9 })]]]);
  expect(regionName(store({ region_id: 2 }), regions)).toBe("Сочи");
  // The grouping of the list: by a field, the stores without it last; one untitled group when not grouped.
  const dir = { regions, owners, users: [{ id: 12, name: "Белова Анна", position: "ТУ" }, { id: 13, name: "Акимов Олег", position: "ТУ" }] };
  const act = stores.filter(s => s.status !== "arch");
  const g = (by: Grouping) => groupStores(act, by, dir).map(([t, l]) => [t, l.map(s => s.id)]);
  expect(g("region")).toEqual([["Москва", ["a", "e"]], ["Сочи", ["b"]], ["Регион не указан", ["c"]]]);
  expect(g("tu")).toEqual([["Белова Анна", ["a", "e", "b"]], ["ТУ не назначен", ["c"]]]);
  expect(g("owner")).toEqual([["Собственная сеть", ["e", "b"]], ["ИП Карпов · франшиза", ["a"]], ["Владелец не указан", ["c"]]]);
  expect(g("format")).toEqual([["Доброфлот", ["b"]], ["Икорный", ["c", "a", "e"]]]);
  expect(g("status")).toEqual([["Открывается", ["c"]], ["Работает", ["a", "e", "b"]]]);
  expect(g("none")).toEqual([["", ["c", "a", "e", "b"]]]);
  expect(groupStores([], "none", dir)).toEqual([]);
 });
 it("puts the territorial managers first", () => {
  const users = [{ id: 1, name: "Петров", position: "manager" }, { id: 2, name: "Белова", position: "Территориальный управляющий" }, { id: 3, name: "Ким", position: "" }, { id: 4, name: "Андреев", position: "admin" }];
  expect(managerGroups(users).map(([p, l]) => [p, l.map(u => u.id)])).toEqual([["Территориальный управляющий", [2]], ["admin", [4]], ["manager", [1]], ["Без должности", [3]]]);
  expect(filterManagers(users, [store({ tu_user_id: 1 })]).map(u => u.id)).toEqual([2, 1]);
 });
 it("checks the hours and the special days", () => {
  const ok = fieldsOf(store({ special_days: [{ day: "2026-12-31", open: true, opens: "10:00", closes: "18:00", reason: "" }] }));
  expect(fieldErrors(ok)).toEqual([]);
  expect(fieldErrors({ ...ok, hours: week(["22:00", "10:00"]) })).toHaveLength(7);
  expect(fieldErrors({ ...ok, special_days: [{ day: "", open: false, opens: "", closes: "", reason: "" }] })).toEqual(["Особый день: укажите дату"]);
  expect(fieldErrors({ ...ok, special_days: [...ok.special_days, { day: "2026-12-31", open: true, opens: "18:00", closes: "10:00", reason: "" }] })).toEqual([
   "Особый день 31.12.2026 указан дважды", "Особый день 31.12.2026: открытие должно быть раньше закрытия",
  ]);
 });
 it("sends the card whole and a group change only what is chosen", () => {
  const p = cardPatch({ ...fieldsOf(store({ status: "on", status_date: "2026-01-01", tu_user_id: null, owner_id: null, hours: null })),
   special_days: [{ day: "2027-01-01", open: false, opens: "10:00", closes: "", reason: "Новый год" }, { day: "2026-12-31", open: true, opens: "10:00", closes: "18:00", reason: "" }] });
  expect(p).toMatchObject({ status_date: "", tu_user_id: 0, owner_id: 0, region_id: 1, hours: week(null) });
  expect(p.special_days?.map(d => [d.day, d.opens])).toEqual([["2026-12-31", "10:00"], ["2027-01-01", ""]]);

  expect(bulkChanges(emptyBulk(), undefined)).toBe(0);
  expect(bulkPatch({ ...emptyBulk(), format: "dobro", tu: "12" }, undefined)).toEqual({ format: "dobro", tu_user_id: 12 });
  const sample = store({ id: "x", special_days: [{ day: "2026-12-31", open: false, opens: "", closes: "", reason: "" }] });
  const b = bulkFromSample(emptyBulk(), sample);
  expect(bulkPatch(b, sample)).toEqual({ status: "on", format: "ikor", region_id: 1, tu_user_id: 12, owner_id: 1, hours: week(["10:00", "22:00"]), special_days: sample.special_days });
  expect(bulkFromSample(b, undefined)).toMatchObject({ sample: "", copyDays: false });
 });
});
