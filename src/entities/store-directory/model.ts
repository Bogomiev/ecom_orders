// The stores directory of the administration: 1C brings a store (code, name, address, price types — read-only here);
// the administration adds the status, the format, the region, the territorial manager, the owner, the hours and the
// special days, and keeps the sale point tag.

export type StoreStatus = "opening" | "on" | "arch";
export type DayHours = [string, string] | null;
export type SpecialDay = { day: string; open: boolean; opens: string; closes: string; reason: string };
export type DirectoryStore = {
 id: string; code: string; name: string; address: string; price_type: string; price_type_promo: string; sale_point_tag: string;
 created_at: string; updated_at: string;
 status: StoreStatus; status_date: string; format: string; region_id: number | null; tu_user_id: number | null; owner_id: number | null;
 hours: DayHours[] | null; special_days: SpecialDay[];
 // testing: the site of the store shows what is still hidden from the others (an RMS before it sends none).
 testing?: boolean;
};
export type StoreOwner = { id: number; name: string; legal_entity: string; franchise: boolean };
// A region of the stores (a directory of the administration); stores — how many stores it has.
export type Region = { id: number; name: string; stores: number };
export type DirectoryUser = { id: number; name: string; position: string };
export type StoreDirectory = { stores: DirectoryStore[]; owners: StoreOwner[]; regions: Region[]; users: DirectoryUser[] };
// The card of a store in «АРМ ТУ»: the store of the directory with the lists to choose from.
export type StoreCard = { store: DirectoryStore; owners: StoreOwner[]; regions: Region[]; users: DirectoryUser[] };
// What the administration fills in a store: the card edits it, a group change sends only some of it.
export type StoreFields = Pick<DirectoryStore, "sale_point_tag" | "status" | "status_date" | "format" | "region_id" | "tu_user_id" | "owner_id" | "hours" | "special_days" | "testing">;
export type StorePatch = Partial<Omit<StoreFields, "tu_user_id" | "owner_id" | "region_id" | "hours">> & { tu_user_id?: number; owner_id?: number; region_id?: number; hours?: DayHours[] };

export const statuses: [StoreStatus, string][] = [["opening", "Открывается"], ["on", "Работает"], ["arch", "Архивный"]];
export const formats: [string, string][] = [["dobro", "Доброфлот"], ["ikor", "Икорный"]];
export const weekdays = ["Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота", "Воскресенье"];
export const tagMaxLength = 100;

export const statusName = (v: StoreStatus) => statuses.find(s => s[0] === v)?.[1] ?? v;
export const formatName = (v: string) => formats.find(f => f[0] === v)?.[1] ?? "";
export const ownerOf = (s: Pick<DirectoryStore, "owner_id">, owners: StoreOwner[]) => owners.find(o => o.id === s.owner_id) ?? null;
export const isFranchise = (s: Pick<DirectoryStore, "owner_id">, owners: StoreOwner[]) => Boolean(ownerOf(s, owners)?.franchise);
export const isActive = (s: Pick<DirectoryStore, "status">) => s.status !== "arch";
export const dateRu = (v: string) => /^(\d{4})-(\d\d)-(\d\d)$/.test(v) ? v.replace(/^(\d{4})-(\d\d)-(\d\d)$/, "$3.$2.$1") : v;
export const shortName = (v: string) => { const [last, ...rest] = v.trim().split(/\s+/); return rest.length ? `${last} ${rest.map(p => `${p[0]}.`).join(" ")}` : v; };
export const emptyHours = (): DayHours[] => Array.from({ length: 7 }, () => null);

// The status with its date: «Открывается 20.12.2026», «Архивный с 31.08.2026»; working stores — "".
export function statusLabel(s: Pick<DirectoryStore, "status" | "status_date">) {
 if (s.status === "on") return "";
 const date = s.status_date ? `${s.status === "arch" ? " с " : " "}${dateRu(s.status_date)}` : "";
 return statusName(s.status) + date;
}

// The hours in short: «ежедневно 10:00–22:00», «пн–пт …, сб–вс …», «пн–сб …, вс …», otherwise «по дням»; "" — not set.
export function hoursSummary(h: DayHours[] | null) {
 if (!h || !h.some(Boolean)) return "";
 const k = (x: DayHours) => x ? `${x[0]}–${x[1]}` : "выходной";
 const same = (days: DayHours[]) => new Set(days.map(k)).size === 1;
 if (same(h)) return `ежедневно ${k(h[0])}`;
 if (same(h.slice(0, 5)) && same(h.slice(5))) return `пн–пт ${k(h[0])}, сб–вс ${k(h[5])}`;
 if (same(h.slice(0, 6))) return `пн–сб ${k(h[0])}, вс ${k(h[6])}`;
 return "по дням";
}
export const hoursTitle = (h: DayHours[] | null) => (h ?? []).map((x, i) => `${weekdays[i].slice(0, 2)} ${x ? `${x[0]}–${x[1]}` : "выходной"}`).join(", ");

// What a store still lacks (archived — nothing).
export function missing(s: DirectoryStore) {
 if (s.status === "arch") return [];
 return [!s.format && "формат", !s.region_id && "регион", !s.tu_user_id && "ТУ", !s.owner_id && "владелец", !hoursSummary(s.hours) && "режим работы"].filter(Boolean) as string[];
}

export type Filters = { q: string; region: string; tu: string; format: string; status: "act" | StoreStatus | "all"; owner: "all" | "own" | "fr" };
export const defaultFilters: Filters = { q: "", region: "", tu: "", format: "", status: "act", owner: "all" };

// The filters: "0" — not set (region, manager, format); the status «act» — working and opening.
export function filterStores(stores: DirectoryStore[], owners: StoreOwner[], f: Filters) {
 const q = f.q.trim().toLocaleLowerCase("ru");
 const pick = (want: string, have: string) => !want || (want === "0" ? !have : want === have);
 return stores.filter(s =>
  (f.status === "all" || (f.status === "act" ? isActive(s) : s.status === f.status)) &&
  (!q || `${s.name} ${s.code} ${s.address}`.toLocaleLowerCase("ru").includes(q)) &&
  pick(f.region, s.region_id ? String(s.region_id) : "") && pick(f.tu, s.tu_user_id ? String(s.tu_user_id) : "") && pick(f.format, s.format) &&
  (f.owner === "all" || (f.owner === "fr" ? isFranchise(s, owners) : Boolean(s.owner_id) && !isFranchise(s, owners))));
}

// The counters over the active stores; a store without an owner is neither own nor franchise.
export function counters(stores: DirectoryStore[], owners: StoreOwner[]) {
 const active = stores.filter(isActive);
 return {
  active: active.length,
  opening: active.filter(s => s.status === "opening").length,
  franchise: active.filter(s => isFranchise(s, owners)).length,
  own: active.filter(s => s.owner_id && !isFranchise(s, owners)).length,
 };
}

const byCode = (a: DirectoryStore, b: DirectoryStore) => a.code.localeCompare(b.code, "ru", { numeric: true }) || a.name.localeCompare(b.name, "ru");
// The groups by region in the order of the directory (by name), the stores without a region last; by code.
export function groupByRegion(stores: DirectoryStore[], regions: Region[]): [string, DirectoryStore[]][] {
 const groups: [string, DirectoryStore[]][] = regions.map(r => [r.name, stores.filter(s => s.region_id === r.id).sort(byCode)]);
 groups.push(["", stores.filter(s => !regions.some(r => r.id === s.region_id)).sort(byCode)]);
 return groups.filter(([, list]) => list.length);
}
export const regionName = (s: Pick<DirectoryStore, "region_id">, regions: Region[]) => regions.find(r => r.id === s.region_id)?.name ?? "";

// The grouping of the list of the stores: by region (by default), territorial manager, owner, format or status, or none.
export type Grouping = "region" | "tu" | "owner" | "format" | "status" | "none";
export const groupings: [Grouping, string][] = [["region", "По регионам"], ["tu", "По ТУ"], ["owner", "По владельцам"], ["format", "По форматам"], ["status", "По статусам"], ["none", "Без группировки"]];
// The groups of the stores: [title, stores] in the order of the directory, the stores without the value last (its
// title — «… не указан»), by code; one group without a title when not grouped.
export function groupStores(stores: DirectoryStore[], by: Grouping, dir: Pick<StoreDirectory, "regions" | "owners" | "users">): [string, DirectoryStore[]][] {
 if (by === "region") return groupByRegion(stores, dir.regions).map(([name, list]) => [name || "Регион не указан", list]);
 if (by === "none") return stores.length ? [["", [...stores].sort(byCode)]] : [];
 const keys: [string, string][] = by === "tu" ? dir.users.filter(u => stores.some(s => s.tu_user_id === u.id)).map((u): [string, string] => [String(u.id), u.name]).sort((a, b) => a[1].localeCompare(b[1], "ru"))
  : by === "owner" ? dir.owners.map((o): [string, string] => [String(o.id), `${o.name}${o.franchise ? " · франшиза" : ""}`])
  : by === "format" ? formats : statuses;
 const keyOf = (s: DirectoryStore) => by === "tu" ? String(s.tu_user_id ?? "") : by === "owner" ? String(s.owner_id ?? "") : by === "format" ? s.format : s.status;
 const empty = by === "tu" ? "ТУ не назначен" : by === "owner" ? "Владелец не указан" : "Формат не указан";
 const groups: [string, DirectoryStore[]][] = keys.map(([key, name]) => [name, stores.filter(s => keyOf(s) === key).sort(byCode)]);
 groups.push([empty, stores.filter(s => !keys.some(([key]) => key === keyOf(s))).sort(byCode)]);
 return groups.filter(([, list]) => list.length);
}

const isTU = (position: string) => /территориальн|^\s*ту\s*$/i.test(position);
// The users to choose the territorial manager from, by position: the territorial managers first, then the other
// positions by name, without a position last.
export function managerGroups(users: DirectoryUser[]): [string, DirectoryUser[]][] {
 const names = [...new Set(users.map(u => u.position))].sort((a, b) =>
  Number(isTU(b)) - Number(isTU(a)) || Number(a === "") - Number(b === "") || a.localeCompare(b, "ru"));
 return names.map(p => [p || "Без должности", users.filter(u => u.position === p).sort((a, b) => a.name.localeCompare(b.name, "ru"))]);
}
// The managers of the filter: the territorial managers and everyone already assigned to a store.
export function filterManagers(users: DirectoryUser[], stores: DirectoryStore[]) {
 const assigned = new Set(stores.map(s => s.tu_user_id));
 return users.filter(u => isTU(u.position) || assigned.has(u.id)).sort((a, b) => a.name.localeCompare(b.name, "ru"));
}

const timeOk = (v: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
// The errors of the hours and the special days (as RMS checks them): the opening before the closing, a date once.
export function fieldErrors(v: Pick<StoreFields, "hours" | "special_days" | "sale_point_tag">) {
 const errors: string[] = [];
 (v.hours ?? []).forEach((d, i) => { if (d && !(timeOk(d[0]) && timeOk(d[1]) && d[0] < d[1])) errors.push(`${weekdays[i]}: открытие должно быть раньше закрытия`); });
 const seen = new Set<string>();
 v.special_days.forEach(d => {
  const name = d.day ? `Особый день ${dateRu(d.day)}` : "Особый день";
  if (!d.day) errors.push(`${name}: укажите дату`);
  else if (seen.has(d.day)) errors.push(`${name} указан дважды`);
  seen.add(d.day);
  if (d.open && !(timeOk(d.opens) && timeOk(d.closes) && d.opens < d.closes)) errors.push(`${name}: открытие должно быть раньше закрытия`);
  if (d.reason.length > 200) errors.push(`${name}: причина длиннее 200 символов`);
 });
 if (Array.from(v.sale_point_tag).length > tagMaxLength) errors.push(`Метка точки продаж: не более ${tagMaxLength} символов`);
 return errors;
}

export const fieldsOf = (s: DirectoryStore): StoreFields => ({
 sale_point_tag: s.sale_point_tag, status: s.status, status_date: s.status_date, format: s.format, region_id: s.region_id,
 tu_user_id: s.tu_user_id, owner_id: s.owner_id, hours: s.hours, special_days: s.special_days, testing: s.testing,
});
// The card sends all its fields: null clears the manager and the owner (0), no hours — all the days off; a working store
// keeps no date.
export const cardPatch = (v: StoreFields): StorePatch => ({
 ...v, status_date: v.status === "on" ? "" : v.status_date, tu_user_id: v.tu_user_id ?? 0, owner_id: v.owner_id ?? 0, region_id: v.region_id ?? 0, hours: v.hours ?? emptyHours(),
 special_days: [...v.special_days].sort((a, b) => a.day.localeCompare(b.day)).map(d => d.open ? d : { ...d, opens: "", closes: "" }),
});

// A group change: only what is chosen ("" — keep); hours — all 7 days; special days — from the sample, replacing.
export type Bulk = { sample: string; status: "" | StoreStatus; format: string; region: string; tu: string; owner: string; setHours: boolean; hours: DayHours[]; copyDays: boolean };
export const emptyBulk = (): Bulk => ({ sample: "", status: "", format: "", region: "", tu: "", owner: "", setHours: false, hours: Array.from({ length: 7 }, () => ["10:00", "22:00"]), copyDays: false });
// The values of the sample put into the group change (the date is set only in the card).
export function bulkFromSample(b: Bulk, s: DirectoryStore | undefined): Bulk {
 if (!s) return { ...b, sample: "", copyDays: false };
 return {
  ...b, sample: s.id, status: s.status, format: s.format, region: s.region_id ? String(s.region_id) : "", tu: s.tu_user_id ? String(s.tu_user_id) : "", owner: s.owner_id ? String(s.owner_id) : "",
  setHours: Boolean(hoursSummary(s.hours)), hours: hoursSummary(s.hours) ? s.hours!.map(d => d && [d[0], d[1]]) : b.hours, copyDays: s.special_days.length > 0,
 };
}
export function bulkPatch(b: Bulk, sample: DirectoryStore | undefined): StorePatch {
 const p: StorePatch = {};
 if (b.status) p.status = b.status;
 if (b.format) p.format = b.format;
 if (b.region) p.region_id = Number(b.region);
 if (b.tu) p.tu_user_id = Number(b.tu);
 if (b.owner) p.owner_id = Number(b.owner);
 if (b.setHours) p.hours = b.hours;
 if (b.copyDays && sample) p.special_days = sample.special_days;
 return p;
}
export const bulkChanges = (b: Bulk, sample: DirectoryStore | undefined) => Object.keys(bulkPatch(b, sample)).length;

export function plural(n: number, one: string, few: string, many: string) {
 const m10 = n % 10, m100 = n % 100;
 return `${n} ${m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many}`;
}
