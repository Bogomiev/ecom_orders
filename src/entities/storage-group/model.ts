// Storage groups: the conditions a product must be kept in (a temperature range or no cooling). Products
// come from 1C; the groups and the group of a product are stored in RMS (see RMS docs/storage_groups.md).
// default_type_id — the equipment type the products of the group go to in a store (null — not set); type_ids — the
// equipment types allowed for the group, set by hand (the default type is one of them).
export type StorageGroup = { id: number; name: string; note: string; icon: StorageIcon; temp_min: number | null; temp_max: number | null; default_type_id: number | null; type_ids: number[]; products: number; active: number };
// type_ids left out — the allowed types are kept as they are.
export type StorageGroupInput = Pick<StorageGroup, "name" | "note" | "icon" | "temp_min" | "temp_max" | "default_type_id"> & { type_ids?: number[] };
// A group to save as it is, with some changes (its allowed types, its default type).
export const groupAsInput = (g: StorageGroup, patch: Partial<StorageGroupInput> = {}): StorageGroupInput =>
 ({ name: g.name, note: g.note, icon: g.icon, temp_min: g.temp_min, temp_max: g.temp_max, default_type_id: g.default_type_id, type_ids: g.type_ids, ...patch });
// active — the active assortment: stock above zero in at least one store.
export type StorageProduct = { id: string; code: string; name: string; thermal_mode: boolean; active: boolean; storage_group_id: number | null };

export const maxGroupNameLength = 60;
export const maxGroupNoteLength = 200;
export const minTemp = -60;
export const maxTemp = 40;

// The icon set of the equipment prototype; RMS accepts only these keys.
export const storageIcons = {
 caviar: ["Икра", "<circle cx=\"8\" cy=\"15.5\" r=\"3.2\"/><circle cx=\"16\" cy=\"15.5\" r=\"3.2\"/><circle cx=\"12\" cy=\"8.5\" r=\"3.2\"/>"],
 can: ["Консервы", "<ellipse cx=\"12\" cy=\"6\" rx=\"7\" ry=\"2.5\"/><path d=\"M5 6v12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5V6\"/><path d=\"M5 12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5\"/>"],
 snow: ["Заморозка", "<path d=\"M12 2v20M3.5 7l17 10M20.5 7l-17 10M9 3.5 12 6l3-2.5M9 20.5l3-2.5 3 2.5M3.3 11.2l3.5 1-1 3.4M20.7 11.2l-3.5 1 1 3.4\"/>"],
 fish: ["Рыба", "<path d=\"M2.5 12c3-5 9.5-6.5 13.5-3l5-3v12l-5-3c-4 3.5-10.5 2-13.5-3z\"/><circle cx=\"7.5\" cy=\"11\" r=\"1\"/>"],
 bag: ["Сухая полка", "<path d=\"M5 8h14l-1.2 12H6.2zM9 8V6.5a3 3 0 0 1 6 0V8\"/>"],
 drop: ["Охлаждение", "<path d=\"M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z\"/>"],
 therm: ["Температура", "<path d=\"M10 14V5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0z\"/><path d=\"M12 9v7\"/>"],
 shrimp: ["Морепродукты", "<path d=\"M18 6c-4-2-10-1-12 4-1.5 4 1 8 5 8 2 0 3-1.5 2-3s-3-1-3.5-2.5C9 10 11 8 14 8.5\"/><path d=\"M18 6l2.5-2M18 6l1 3M5 15l-2.5 2\"/>"],
} as const;
export type StorageIcon = keyof typeof storageIcons;
export const storageIconKeys = Object.keys(storageIcons) as StorageIcon[];

// −6, +4, 0, −1,5: a sign except for zero and a decimal comma.
export function formatTemp(value: number) {
 return `${value > 0 ? "+" : value < 0 ? "−" : ""}${String(Math.abs(value)).replace(".", ",")}`;
}
export function storageConditions(group: Pick<StorageGroup, "temp_min" | "temp_max">) {
 return group.temp_min === null || group.temp_max === null ? "без охлаждения" : `${formatTemp(group.temp_min)}…${formatTemp(group.temp_max)} °C`;
}

// The editor form keeps the temperatures as typed; the input is built only when it is valid.
export type GroupDraft = { name: string; note: string; icon: StorageIcon; dry: boolean; min: string; max: string; defaultType: number | null };
export function groupDraft(group?: StorageGroup): GroupDraft {
 if (!group) return { name: "", note: "", icon: "drop", dry: false, min: "0", max: "6", defaultType: null };
 const dry = group.temp_min === null || group.temp_max === null;
 return { name: group.name, note: group.note, icon: group.icon, dry, min: dry ? "0" : String(group.temp_min), max: dry ? "6" : String(group.temp_max), defaultType: group.default_type_id };
}
// The conditions the editor form describes, or null while the temperatures are not valid.
export function draftConditions(draft: GroupDraft): { temp_min: number | null; temp_max: number | null } | null {
 if (draft.dry) return { temp_min: null, temp_max: null };
 const min = parseTemp(draft.min), max = parseTemp(draft.max);
 return min === null || max === null || min > max ? null : { temp_min: min, temp_max: max };
}
function parseTemp(value: string) {
 const text = value.trim().replace(",", ".").replace("−", "-");
 if (!/^[-+]?\d+(\.\d)?$/.test(text)) return null;
 const number = Number(text);
 return number >= minTemp && number <= maxTemp ? number : null;
}
export function groupInput(draft: GroupDraft, groups: StorageGroup[], id: number | null): { input: StorageGroupInput } | { error: string } {
 const name = draft.name.trim(), note = draft.note.trim();
 if (!name) return { error: "Укажите название группы." };
 if (name.length > maxGroupNameLength) return { error: `Название — не длиннее ${maxGroupNameLength} символов.` };
 if (groups.some(g => g.id !== id && g.name.trim().toLowerCase() === name.toLowerCase())) return { error: "Группа с таким названием уже есть." };
 if (note.length > maxGroupNoteLength) return { error: `Описание — не длиннее ${maxGroupNoteLength} символов.` };
 if (draft.dry) return { input: { name, note, icon: draft.icon, temp_min: null, temp_max: null, default_type_id: draft.defaultType } };
 const min = parseTemp(draft.min), max = parseTemp(draft.max);
 if (min === null || max === null) return { error: `Температура — число от ${formatTemp(minTemp)} до ${formatTemp(maxTemp)} °C, не больше одного знака после запятой.` };
 if (min > max) return { error: "Температура «от» не может быть выше температуры «до»." };
 return { input: { name, note, icon: draft.icon, temp_min: min, temp_max: max, default_type_id: draft.defaultType } };
}

// Group filter of the products tab: any group, one group or products without a group.
export type GroupFilter = "all" | "none" | number;
export type ProductFilter = { query: string; group: GroupFilter; activeOnly: boolean };
export function filterProducts(products: StorageProduct[], filter: ProductFilter) {
 const query = filter.query.trim().toLowerCase();
 return products.filter(p => (filter.group === "all" || (filter.group === "none" ? p.storage_group_id === null : p.storage_group_id === filter.group))
  && (!filter.activeOnly || p.active) && (!query || `${p.name} ${p.code}`.toLowerCase().includes(query)));
}
// Counts of the summary tiles: the active assortment, with and without a group.
export function assortmentCounts(products: StorageProduct[]) {
 const active = products.filter(p => p.active);
 const grouped = active.filter(p => p.storage_group_id !== null).length;
 return { all: products.length, active: active.length, grouped, ungrouped: active.length - grouped };
}
export function plural(n: number, one: string, few: string, many: string) {
 const m = n % 10, h = n % 100;
 return m === 1 && h !== 11 ? one : m >= 2 && m <= 4 && (h < 10 || h >= 20) ? few : many;
}
