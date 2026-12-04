import { describe, expect, it } from "vitest";
import { addDays, stopperDays, stopperDaysLabel, promotedInStores, sortPriceStores, relatedPositions, differingRelated, promoPlace, defaultWindow, filterPositions, formatShortDate, formatStopperPrice, periodState, positionGroup, positionID, sortPositions, stopperCounts, stopperNameError, stopperTextColor, type Stopper, type StopperPosition } from "./model";

const stoppers: Stopper[] = [{ id: 1, name: "Выгодно", color: "#F2B705", days: null, positions: 1 }, { id: 2, name: "ХИТ", color: "#D7261E", days: 28, positions: 1 }];
const position = (patch: Partial<StopperPosition>): StopperPosition => ({ doc_id: "doc", product_id: "p", code: "ЦБ-1", name: "Товар", thermal_mode: false, stopper_id: null, from: "2026-11-01", to: "2026-11-30", received: "2026-11-01", manual: false, stores: 1, prices: [], ...patch });

describe("stopper dates", () => {
 it("moves across months and builds a week window around today", () => {
  expect(addDays("2026-11-30", 1)).toBe("2026-12-01");
  expect(defaultWindow("2026-11-09")).toEqual({ from: "2026-11-02", to: "2026-11-16" });
  expect(formatShortDate("2026-11-09")).toBe("09.11");
  expect(formatShortDate("2025-07-21", "2026-11-09")).toBe("21.07.25");
 });
 it("marks planned, running and finished periods", () => {
  expect(periodState({ from: "2026-11-10", to: null }, "2026-11-09")).toBe("plan");
  expect(periodState({ from: "2026-11-01", to: "2026-11-08" }, "2026-11-09")).toBe("done");
  expect(periodState({ from: "2026-11-01", to: null }, "2026-11-09")).toBe("run");
 });
});
describe("stopper formatting", () => {
 it("formats prices in rubles", () => {
  expect(formatStopperPrice("1490.00").replace(/\s/g, " ")).toBe("1 490 ₽");
  expect(formatStopperPrice("89.50")).toBe("89,5 ₽");
  expect(formatStopperPrice(null)).toBe("—");
 });
 it("keeps stopper text readable", () => {
  expect(stopperTextColor("#F2B705")).toBe("#13232A");
  expect(stopperTextColor("#1F5FBF")).toBe("#FFFFFF");
 });
 it("reads the stopper duration: empty is an open period, otherwise 1 to 365 whole days", () => {
  expect(stopperDays("")).toBeNull();
  expect(stopperDays(" 28 ")).toBe(28);
  for (const bad of ["0", "366", "1.5", "-3", "две"]) expect(stopperDays(bad)).toBeUndefined();
  expect(stopperDaysLabel(14)).toBe("+14 дн.");
  expect(stopperDaysLabel(null)).toBe("без срока");
 });
 it("rejects empty and duplicate stopper names", () => {
  expect(stopperNameError(" ", stoppers, null)).toBe("Укажите наименование.");
  expect(stopperNameError("хит", stoppers, null)).toBe("Такой стоппер уже есть.");
  expect(stopperNameError("ХИТ", stoppers, 2)).toBe("");
 });
});
describe("stopper list", () => {
 const items = [
  position({ product_id: "a", name: "Икра", stopper_id: 2, thermal_mode: true }),
  position({ product_id: "b", name: "Кальмар", received: "2026-11-08", thermal_mode: true }),
  position({ doc_id: null, product_id: "c", code: "ЦБ-77", name: "Чай", stopper_id: 1, manual: true, to: null })
 ];
 it("counts tiles", () => {
  expect(stopperCounts(items, "2026-11-09")).toEqual({ nostop: 1, fresh: 1, stop: 2, all: 3, promo: 2, manual: 1 });
 });
 it("filters by tile and search", () => {
  expect(filterPositions(items, "nostop", "").map(v => v.product_id)).toEqual(["b"]);
  expect(filterPositions(items, "manual", "").map(v => v.product_id)).toEqual(["c"]);
  expect(filterPositions(items, "all", "цб-77").map(v => v.product_id)).toEqual(["c"]);
 });
 it("puts positions without a stopper first and groups by the chosen sort", () => {
  expect(sortPositions(items, "stopper", stoppers).map(v => v.product_id)).toEqual(["b", "c", "a"]);
  expect(sortPositions(items, "storage", stoppers).map(v => v.product_id)).toEqual(["b", "a", "c"]);
  expect(positionGroup(items[0], "storage")).toBe("true");
  expect(positionID(items[2])).toBe("manual:c");
 });
});
describe("stopper stores", () => {
 it("keeps promotions of the chosen stores and manual positions", () => {
  expect(promotedInStores(position({ prices: [{ store_id: "s", price: "100.00", promo_price: "80.00" }] }))).toBe(true);
  expect(promotedInStores(position({ prices: [{ store_id: "s", price: "100.00", promo_price: null }, { store_id: "t", price: null, promo_price: null }] }))).toBe(false);
  expect(promotedInStores(position({ manual: true, doc_id: null, prices: [{ store_id: "s", price: "100.00", promo_price: null }] }))).toBe(true);
 });
});

it("orders the stores of the price columns by their first characters", () => {
 const stores = [{ code: "1101", name: "1101_Яна Фабрициуса" }, { code: "18162", name: "8162_ТЦ Ясенево" }, { code: "10002", name: "02_ЗИЛАРТ" }, { code: "10001", name: "01_Рогожский рынок" }];
 expect(sortPriceStores(stores).map(s => s.code)).toEqual(["10001", "10002", "1101", "18162"]);
});

it("finds the same promotion of a product in other regions and the stoppers that differ", () => {
 const start = { received: "2026-12-01", from: "2026-12-01" };
 const moscow = position({ ...start, doc_id: "m", to: null, stopper_id: 1, types: ["tm"] });
 const sochi = position({ ...start, doc_id: "s", to: "2026-12-20", stopper_id: null, types: ["ts"] });
 const ufa = position({ ...start, doc_id: "u", from: "2026-12-03", to: null, stopper_id: 1, types: ["tu"] });
 // Not the same promotion: an earlier one of a region still open, another promotion of Moscow, another product,
 // a position whose promotion is gone from 1C, a manual one.
 const old = position({ doc_id: "o", received: "2026-10-01", from: "2026-10-01", to: null, stopper_id: null, types: ["ts"] });
 const moscow2 = position({ doc_id: "m2", received: "2026-12-05", from: "2026-12-05", to: null, stopper_id: null, types: ["tm"] });
 const other = position({ ...start, doc_id: "s", product_id: "q", stopper_id: null, types: ["ts"] });
 const gone = position({ ...start, doc_id: "g", stopper_id: null, types: [] });
 const hand = position({ ...start, doc_id: null, manual: true, stopper_id: null });
 const all = [moscow, sochi, ufa, old, moscow2, other, gone, hand];
 expect(relatedPositions(moscow, all).map(v => v.doc_id)).toEqual(["s", "u"]);
 expect(relatedPositions(hand, all)).toEqual([]);
 expect(differingRelated(["m:p"], all, 1).map(v => v.doc_id)).toEqual(["s"]);
 expect(differingRelated(["m:p"], all, null).map(v => v.doc_id)).toEqual(["u"]);
 expect(differingRelated(["m:p", "s:p"], all, 1)).toEqual([]);
 const stores = [{ code: "1101", name: "1101_Яна Фабрициуса", price_type_promo: "ts" }, { code: "1102", name: "1102_Юных Ленинцев", price_type_promo: "ts" }, { code: "18271", name: "8271_Уфа", price_type_promo: "tu" }];
 expect([promoPlace(["ts"], stores), promoPlace(["tu"], stores), promoPlace([], stores)]).toEqual(["2 маг. (1101_Яна Фабрициуса…)", "1 маг. (8271_Уфа)", "другие магазины"]);
});
