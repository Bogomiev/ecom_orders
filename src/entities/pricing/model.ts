import { plural } from "../markdown/model";

// «АРМ ценообразователя» in its operational version (from the «АРМ ценообразователя» prototype): the prices of 1C by
// the pricing models and the stores. A model is a price type of 1C the stores sell by; 1C sends no names, the office
// names the models and marks a flagship store whose prices stand for the model. RMS does not calculate prices yet — 1C
// sets them. Dates are YYYY-MM-DD in the time of the stores.
export type PriceModel = { price_type: string; name: string; flagship_store_id: string; promo_type: string; stores: number };
export type PricingStore = { id: string; code: string; name: string; address: string; status: string; closed: boolean; format: string; region: string; price_type: string; promo_type: string };
// The price of a product in a model now: the regular one since changed_at, the one before (prev), the next one 1C set
// from next_at, the promotional one of the model till promo_end.
export type ModelPrice = { price: number | null; changed_at: string; prev: number | null; next: number | null; next_at: string; promo: number | null; promo_end: string };
export type PricedProduct = { id: string; code: string; name: string; is_weight: boolean; inactive: boolean; archived: boolean; category: string; grp: string; subgroup: string; prices: Record<string, ModelPrice> };
export type PriceRecord = { price_type: string; promo: boolean; period: string; price: number };

export const maxModelName = 80;
// A change is recent this many days.
export const RECENT_DAYS = 7;
export const PAGE_SIZE = 60;

// The name of a model: its own, or the price type described by its stores.
export function modelName(m: PriceModel) {
 return m.name || `Тип цен ${m.price_type.slice(0, 8)} · ${m.stores} ${plural(m.stores, "точка", "точки", "точек")}`;
}
export const isOpen = (s: Pick<PricingStore, "closed" | "status">) => !s.closed && s.status !== "arch";
export function storeStatus(s: Pick<PricingStore, "closed" | "status">) {
 return s.closed ? "закрыт в 1С" : s.status === "arch" ? "в архиве" : "открыт";
}

const money = new Intl.NumberFormat("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const formatRub = (v: number | null, weight = false) => v === null || !Number.isFinite(v) ? "—" : `${money.format(v)}${weight ? "/кг" : ""}`;
// The change of the regular price against the one before, %.
export const delta = (p: Pick<ModelPrice, "price" | "prev"> | undefined) => p && p.price !== null && p.prev ? (p.price / p.prev - 1) * 100 : null;
export function formatDelta(d: number | null) {
 if (d === null || Math.abs(d) < 0.05) return "";
 return `${d > 0 ? "+" : "−"}${Math.abs(d).toFixed(1).replace(".", ",")}%`;
}
export const formatDay = (v: string) => v ? `${v.slice(8, 10)}.${v.slice(5, 7)}.${v.slice(2, 4)}` : "";
// Whole days from a to b (YYYY-MM-DD).
export const daysFrom = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 864e5);
export const recent = (p: ModelPrice | undefined, today: string) => !!p?.changed_at && p.prev !== null && daysFrom(p.changed_at, today) <= RECENT_DAYS;

// The filters of the prices: the search (the name or the code), the own product hierarchy, the flags of the prices (in
// some model, or in the chosen one), the archived and inactive products (hidden by default).
export type PriceFlag = "all" | "recent" | "promo" | "next";
export type PriceFilter = { q: string; category: string; grp: string; subgroup: string; flag: PriceFlag; hidden: boolean };
export const emptyFilter: PriceFilter = { q: "", category: "", grp: "", subgroup: "", flag: "all", hidden: false };
export const priceFlags: [PriceFlag, string][] = [["all", "Все"], ["recent", `Изменились за ${RECENT_DAYS} дней`], ["promo", "В акции"], ["next", "Новая цена запланирована"]];
export const NO_GROUP = "(не указана)";
const level = (v: string) => v || NO_GROUP;

function flagMatch(p: ModelPrice | undefined, flag: PriceFlag, today: string) {
 if (!p) return false;
 return flag === "recent" ? recent(p, today) : flag === "promo" ? p.promo !== null : flag === "next" ? p.next !== null : true;
}
// models: the price types the flags look at (the chosen model, or all of them).
export function filterProducts(list: PricedProduct[], f: PriceFilter, models: string[], today: string) {
 const q = f.q.trim().toLowerCase();
 return list.filter(p => (f.hidden || (!p.archived && !p.inactive)) &&
  (!f.category || level(p.category) === f.category) && (!f.grp || level(p.grp) === f.grp) && (!f.subgroup || level(p.subgroup) === f.subgroup) &&
  (!q || p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q)) &&
  (f.flag === "all" ? models.some(m => p.prices[m]) : models.some(m => flagMatch(p.prices[m], f.flag, today))));
}
// The levels of the hierarchy under the chosen ones with the number of products: categories, groups of the category,
// subgroups of the group.
export function hierarchy(list: PricedProduct[], f: Pick<PriceFilter, "category" | "grp">) {
 const count = (values: string[]) => [...values.reduce((m, v) => m.set(v, (m.get(v) ?? 0) + 1), new Map<string, number>())].sort((a, b) => a[0] === NO_GROUP ? 1 : b[0] === NO_GROUP ? -1 : a[0].localeCompare(b[0], "ru"));
 const inCat = f.category ? list.filter(p => level(p.category) === f.category) : [];
 const inGrp = f.grp ? inCat.filter(p => level(p.grp) === f.grp) : [];
 return { categories: count(list.map(p => level(p.category))), groups: count(inCat.map(p => level(p.grp))), subgroups: count(inGrp.map(p => level(p.subgroup))) };
}

// The history of a product by model: the regular and the promotional records, the newest first.
export function historyOf(records: PriceRecord[], model: string) {
 const own = records.filter(r => r.price_type === model);
 return { regular: own.filter(r => !r.promo), promo: own.filter(r => r.promo) };
}
