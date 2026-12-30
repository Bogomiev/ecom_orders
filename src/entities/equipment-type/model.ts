// Equipment types of stores: the default temperature mode and the rules of shooting with the bot. Stored in
// RMS (see RMS docs/equipment_types.md).
import { formatTemp, type StorageGroup } from "../storage-group/model";
import { distanceInput, type Orient } from "../photo-report/model";

export type EquipmentClass = "cool" | "low" | "frz" | "none";
// The class of equipment (kind): only trade equipment holds products — it has a temperature mode and storage groups.
export type EquipmentKind = "trade" | "it" | "furniture" | "engineering" | "other";
export type TemperatureMode = { set: number; lo: number; hi: number; alarm_lo: number | null; alarm_hi: number | null; delay: number };
// icon_group_id: the storage group whose icon marks the type, chosen by hand (null — automatically).
export type EquipmentType = { id: number; name: string; kind: EquipmentKind; class: EquipmentClass; mode: TemperatureMode | null; code: string; color: TypeColor; frames: number; hint: string; icon_group_id?: number | null; orient?: Orient; dist_from?: number | null; dist_to?: number | null };
// group_ids: the storage groups the type is allowed for (left out — kept as they are).
export type EquipmentTypeInput = Omit<EquipmentType, "id"> & { group_ids?: number[] };

export const kindLabels: Record<EquipmentKind, string> = { trade: "Торговое", it: "ИТ-оборудование", furniture: "Мебель", engineering: "Инженерное оборудование", other: "Прочее" };
export const kindNotes: Record<EquipmentKind, string> = { trade: "для хранения товара", it: "компьютеры, кассы, сеть", furniture: "столы, шкафы, стулья", engineering: "свет, вентиляция, электрика", other: "всё остальное" };
export const kindKeys = Object.keys(kindLabels) as EquipmentKind[];
export const classLabels: Record<EquipmentClass, string> = { cool: "Охлаждение", low: "Низкотемпературное", frz: "Заморозка", none: "Без охлаждения" };
export const typeColors = { teal: "Бирюзовый", blue: "Синий", purple: "Фиолетовый", pink: "Розовый", green: "Зелёный", yellow: "Жёлтый", brown: "Коричневый", orange: "Оранжевый", red: "Красный", gray: "Серый" } as const;
export type TypeColor = keyof typeof typeColors;
// Print colors of the types (background, text): for the labels and the panel of the store, where the office theme is not available.
export const typePrintColors: Record<TypeColor, [string, string]> = {
 teal: ["#DFEFEF", "#0B6B70"], blue: ["#DCE8F8", "#1D5FA8"], purple: ["#E4E3F8", "#4840A8"], pink: ["#F9E0EC", "#A3245F"], green: ["#E0F1E4", "#2E7A4E"],
 yellow: ["#F7EFC4", "#7A6200"], brown: ["#EFE5DC", "#7A4A2A"], orange: ["#FBEADB", "#C8641A"], red: ["#F8E1DE", "#BC3A2C"], gray: ["#EEF2F3", "#13232A"],
};
export const typeColorKeys = Object.keys(typeColors) as TypeColor[];
export const maxTypeNameLength = 60;
export const maxCodeLength = 3;
export const maxHintLength = 200;
export const maxFrames = 6;
export const maxDelay = 1440;
// The mode a new type of the class starts with (from the prototype).
export const classModes: Record<Exclude<EquipmentClass, "none">, TemperatureMode> = {
 cool: { set: 2, lo: 0, hi: 4, alarm_lo: -2, alarm_hi: 6, delay: 30 },
 low: { set: -2, lo: -4, hi: 0, alarm_lo: -6, alarm_hi: 2, delay: 15 },
 frz: { set: -20, lo: -22, hi: -18, alarm_lo: null, alarm_hi: -15, delay: 20 },
};

export function formatRange(mode: TemperatureMode | null) {
 return mode ? `${formatTemp(mode.lo)}…${formatTemp(mode.hi)} °C` : "не контролируется";
}
export function formatAlarm(mode: TemperatureMode) {
 const parts = [mode.alarm_lo !== null ? `ниже ${formatTemp(mode.alarm_lo)}` : "", mode.alarm_hi !== null ? `выше ${formatTemp(mode.alarm_hi)}` : ""].filter(Boolean);
 return parts.length ? `${parts.join(" · ")} °C` : "нет порогов";
}

// A type suits a group: a group without cooling takes a type without a temperature mode, otherwise the whole
// allowed range of the type lies within the conditions of the group.
export function typeSuits(mode: TemperatureMode | null, group: Pick<StorageGroup, "temp_min" | "temp_max">) {
 if (group.temp_min === null || group.temp_max === null) return mode === null;
 return mode !== null && mode.lo >= group.temp_min && mode.hi <= group.temp_max;
}
// Why a type does not suit a group (empty when it does).
export function whyNot(mode: TemperatureMode | null, group: Pick<StorageGroup, "temp_min" | "temp_max">) {
 if (group.temp_min === null || group.temp_max === null) return mode ? "оборудование с охлаждением" : "";
 if (!mode) return "нет охлаждения";
 if (mode.lo < group.temp_min) return `опускается до ${formatTemp(mode.lo)} °C`;
 if (mode.hi > group.temp_max) return `держит до ${formatTemp(mode.hi)} °C`;
 return "";
}
// The storage group of a type (its icon and the numbering of codes): the one chosen for its icon (while the type is
// allowed for it), else the group it is the default type of, else the first group it is allowed for.
export function typeGroup(type: Pick<EquipmentType, "id" | "icon_group_id">, groups: StorageGroup[]) {
 const chosen = type.icon_group_id != null ? groups.find(g => g.id === type.icon_group_id && g.type_ids?.includes(type.id)) : undefined;
 return chosen ?? autoGroup(type, groups);
}
// The group of a type when its icon is not chosen.
export const autoGroup = (type: Pick<EquipmentType, "id">, groups: StorageGroup[]) =>
 groups.find(g => g.default_type_id === type.id) ?? groups.find(g => g.type_ids?.includes(type.id)) ?? null;
// The storage groups a type is allowed for.
export const typeGroups = (type: Pick<EquipmentType, "id">, groups: StorageGroup[]) => groups.filter(g => g.type_ids?.includes(type.id));
// The order of types everywhere (the list, the compatibility table, the models, the stores): by their storage group in
// the order of the groups, the types without a group after them by class; within one, as they were added.
export function sortTypes(types: EquipmentType[], groups: StorageGroup[]) {
 const place = (t: EquipmentType) => { const g = typeGroup(t, groups); return g ? groups.indexOf(g) : groups.length + kindKeys.indexOf(t.kind ?? "trade"); };
 return types.map((t, i) => ({ t, i, p: place(t) })).sort((a, b) => a.p - b.p || a.i - b.i).map(v => v.t);
}
// The code of a type on the plan: its own, or its number among the types of its group.
export function typeCode(type: EquipmentType, types: EquipmentType[], groups: StorageGroup[]) {
 if (type.code) return type.code;
 const group = typeGroup(type, groups);
 return String(types.filter(t => typeGroup(t, groups)?.id === group?.id).findIndex(t => t.id === type.id) + 1 || types.length + 1);
}

// Errors of a temperature mode (the prototype rules); the type is saved only without them.
export function modeErrors(mode: Partial<Record<keyof TemperatureMode, number | null>>): string[] {
 const { set, lo, hi, alarm_lo, alarm_hi, delay } = mode;
 if (set == null || lo == null || hi == null || Number.isNaN(set) || Number.isNaN(lo) || Number.isNaN(hi)) return ["Заполните уставку и допустимый диапазон"];
 const errors: string[] = [];
 if (lo >= hi) errors.push("Нижняя граница допустимого диапазона должна быть ниже верхней");
 if (set < lo || set > hi) errors.push("Уставка должна быть внутри допустимого диапазона");
 if (alarm_lo != null && alarm_lo >= lo) errors.push("Аварийный порог «ниже» должен быть холоднее допустимого минимума");
 if (alarm_hi != null && alarm_hi <= hi) errors.push("Аварийный порог «выше» должен быть теплее допустимого максимума");
 if (delay == null || !(delay >= 0 && delay <= maxDelay && Number.isInteger(delay))) errors.push(`Задержка до аварии — целое число минут от 0 до ${maxDelay}`);
 if ([set, lo, hi, alarm_lo, alarm_hi].some(v => v != null && (Number.isNaN(v) || v < -60 || v > 40 || Math.abs(v * 10 - Math.round(v * 10)) > 1e-6))) errors.push("Температура — число от −60 до +40 °C, не больше одного знака после запятой");
 return errors;
}

// The editor form keeps the numbers as typed.
export type ModeDraft = Record<keyof TemperatureMode, string>;
// icon: the group chosen for the icon (null — automatically).
const metre = (v: number | null | undefined) => v == null ? "" : String(v).replace(".", ",");
export type TypeDraft = { name: string; kind: EquipmentKind; groups: number[]; icon: number | null; class: EquipmentClass; mode: ModeDraft; code: string; color: TypeColor; frames: string; hint: string; orient: Orient; from: string; to: string };
export const modeDraft = (m: TemperatureMode): ModeDraft => ({ set: String(m.set), lo: String(m.lo), hi: String(m.hi), alarm_lo: m.alarm_lo === null ? "" : String(m.alarm_lo), alarm_hi: m.alarm_hi === null ? "" : String(m.alarm_hi), delay: String(m.delay) });
export function typeDraft(type?: EquipmentType, groups: StorageGroup[] = []): TypeDraft {
 if (!type) return { name: "", kind: "trade", groups: [], icon: null, class: "cool", mode: modeDraft(classModes.cool), code: "", color: "gray", frames: "2", hint: "", orient: "", from: "", to: "" };
 return { name: type.name, kind: type.kind ?? "trade", groups: typeGroups(type, groups).map(g => g.id), icon: type.icon_group_id ?? null, class: type.class, mode: modeDraft(type.mode ?? classModes.cool), code: type.code, color: type.color, frames: String(type.frames), hint: type.hint, orient: type.orient ?? "", from: metre(type.dist_from), to: metre(type.dist_to) };
}
// A class change takes the starting mode of the new class when the mode was not edited (it is the starting
// mode of the old class) or the old class had no mode; an edited mode stays.
// Equipment of another class than trade has no temperature mode and no storage groups.
export function changeKind(draft: TypeDraft, next: EquipmentKind): TypeDraft {
 return next === "trade" ? { ...draft, kind: next } : { ...draft, kind: next, class: "none", groups: [], icon: null };
}
export function changeClass(draft: TypeDraft, next: EquipmentClass): TypeDraft {
 const untouched = draft.class === "none" || JSON.stringify(draft.mode) === JSON.stringify(modeDraft(classModes[draft.class]));
 return { ...draft, class: next, mode: next !== "none" && untouched ? modeDraft(classModes[next]) : draft.mode };
}
function parseNumber(value: string): number | null {
 const text = value.trim().replace(",", ".").replace("−", "-");
 return text === "" ? null : /^[-+]?\d+(\.\d+)?$/.test(text) ? Number(text) : Number.NaN;
}
export function draftMode(draft: ModeDraft) {
 return { set: parseNumber(draft.set), lo: parseNumber(draft.lo), hi: parseNumber(draft.hi), alarm_lo: parseNumber(draft.alarm_lo), alarm_hi: parseNumber(draft.alarm_hi), delay: parseNumber(draft.delay) };
}
export function typeInput(draft: TypeDraft, types: EquipmentType[], id: number | null): { input: EquipmentTypeInput } | { error: string } {
 const name = draft.name.trim(), code = draft.code.trim(), hint = draft.hint.trim(), frames = Number(draft.frames);
 if (!name) return { error: "Заполните название типа." };
 if (name.length > maxTypeNameLength) return { error: `Название — не длиннее ${maxTypeNameLength} символов.` };
 if (types.some(t => t.id !== id && t.name.trim().toLowerCase() === name.toLowerCase())) return { error: "Тип с таким названием уже есть." };
 if (code.length > maxCodeLength) return { error: `Код — не длиннее ${maxCodeLength} символов.` };
 if (!Number.isInteger(frames) || frames < 1 || frames > maxFrames) return { error: `Кадров на съёмку — от 1 до ${maxFrames}.` };
 const distance = distanceInput(draft.from, draft.to);
 if ("error" in distance) return distance;
 if (hint.length > maxHintLength) return { error: `Подсказка — не длиннее ${maxHintLength} символов.` };
 let mode: TemperatureMode | null = null;
 if (draft.class !== "none") {
  const values = draftMode(draft.mode), errors = modeErrors(values);
  if (errors.length) return { error: "Исправьте температурный режим." };
  mode = values as TemperatureMode;
 }
 return { input: { name, kind: draft.kind, class: draft.class, mode, code, color: draft.color, frames, hint, orient: draft.orient, dist_from: distance.from, dist_to: distance.to, group_ids: draft.kind === "trade" ? draft.groups : [],
  icon_group_id: draft.kind === "trade" && draft.icon !== null && draft.groups.includes(draft.icon) ? draft.icon : null } };
}

// Equipment models: a model belongs to a type and by default takes its temperature mode; a model of a cooled
// type may have the manufacturer's passport range and its own mode. Every type has a standard model, used when
// the exact model is unknown (created and deleted with the type).
export type EquipmentModel = {
 id: number; type_id: number; name: string; standard: boolean; manufacturer: string; doors: number; shelves: number;
 width_mm: number | null; depth_mm: number | null; height_mm: number | null; volume_l?: number | null; pass_lo: number | null; pass_hi: number | null; mode: TemperatureMode | null;
};
export type EquipmentModelInput = Omit<EquipmentModel, "id" | "standard">;
export const maxModelNameLength = 80;
export const maxManufacturerLength = 60;
// The inner volume of a model, litres (next to the dimensions; empty — unknown).
export const maxVolume = 100000;
export const formatVolume = (model: Pick<EquipmentModel, "volume_l">) => model.volume_l ? `${model.volume_l.toLocaleString("ru-RU")} л` : "";

// The mode a model works in: its own, else the mode of its type.
export function modelMode(model: Pick<EquipmentModel, "mode">, type: Pick<EquipmentType, "mode"> | undefined) {
 return model.mode ?? type?.mode ?? null;
}
export function formatDimensions(model: Pick<EquipmentModel, "width_mm" | "depth_mm" | "height_mm">) {
 const sizes = [model.width_mm, model.depth_mm, model.height_mm];
 while (sizes.length && sizes[sizes.length - 1] === null) sizes.pop();
 return sizes.length ? sizes.map(v => v ?? "?").join("×") : "—";
}
export function formatPassport(model: Pick<EquipmentModel, "pass_lo" | "pass_hi">) {
 return model.pass_lo === null || model.pass_hi === null ? "—" : `${formatTemp(model.pass_lo)}…${formatTemp(model.pass_hi)} °C`;
}
// A warning when the allowed range goes beyond the passport: the equipment may not hold it.
export function passportWarning(mode: Pick<TemperatureMode, "lo" | "hi"> | null, passLo: number | null, passHi: number | null) {
 if (!mode || passLo === null || passHi === null || mode.lo >= passLo && mode.hi <= passHi) return "";
 return `Допустимый диапазон выходит за паспорт модели (${formatTemp(passLo)}…${formatTemp(passHi)} °C): оборудование может его не держать`;
}

export type ModelDraft = { type_id: number; name: string; manufacturer: string; doors: string; shelves: string; width: string; depth: string; height: string; volume: string; passLo: string; passHi: string; own: boolean; mode: ModeDraft };
const numberText = (v: number | null) => v === null ? "" : String(v);
export function modelDraft(model: EquipmentModel | undefined, types: EquipmentType[]): ModelDraft {
 const typeID = model?.type_id ?? types.find(t => t.mode)?.id ?? types[0]?.id ?? 0;
 const type = types.find(t => t.id === typeID);
 return {
  type_id: typeID, name: model?.name ?? "", manufacturer: model?.manufacturer ?? "", doors: String(model?.doors ?? 1), shelves: String(model?.shelves ?? 4),
  width: numberText(model?.width_mm ?? null), depth: numberText(model?.depth_mm ?? null), height: numberText(model?.height_mm ?? null), volume: numberText(model?.volume_l ?? null),
  passLo: numberText(model?.pass_lo ?? null), passHi: numberText(model?.pass_hi ?? null), own: Boolean(model?.mode),
  mode: modeDraft(model?.mode ?? type?.mode ?? classModes.cool),
 };
}
// A type change takes the mode of the new type while the model has no mode of its own.
export function changeModelType(draft: ModelDraft, typeID: number, types: EquipmentType[]): ModelDraft {
 const type = types.find(t => t.id === typeID);
 return { ...draft, type_id: typeID, mode: draft.own ? draft.mode : modeDraft(type?.mode ?? classModes.cool) };
}
function parseCount(value: string, max: number): number | null {
 const text = value.trim();
 return /^\d+$/.test(text) && Number(text) <= max ? Number(text) : null;
}
export function modelInput(draft: ModelDraft, models: EquipmentModel[], types: EquipmentType[], id: number | null): { input: EquipmentModelInput } | { error: string } {
 const name = draft.name.trim(), manufacturer = draft.manufacturer.trim(), type = types.find(t => t.id === draft.type_id);
 if (!type) return { error: "Выберите тип оборудования." };
 if (!name) return { error: "Заполните название модели." };
 if (name.length > maxModelNameLength) return { error: `Название — не длиннее ${maxModelNameLength} символов.` };
 if (models.some(m => m.id !== id && m.name.trim().toLowerCase() === name.toLowerCase())) return { error: "Модель с таким названием уже есть." };
 if (manufacturer.length > maxManufacturerLength) return { error: `Производитель-Модель — не длиннее ${maxManufacturerLength} символов.` };
 const doors = parseCount(draft.doors, 20), shelves = parseCount(draft.shelves, 50);
 if (doors === null) return { error: "Дверей — целое число от 0 до 20." };
 if (shelves === null) return { error: "Полок / ярусов — целое число от 0 до 50." };
 const sizes = [draft.width, draft.depth, draft.height].map(v => v.trim() === "" ? null : parseCount(v, 20000));
 if (sizes.some((v, i) => v === 0 || v === null && [draft.width, draft.depth, draft.height][i].trim() !== "")) return { error: "Габариты — целые миллиметры от 1 до 20000." };
 const volume = draft.volume.trim() === "" ? null : parseCount(draft.volume, maxVolume);
 if (volume === 0 || volume === null && draft.volume.trim() !== "") return { error: `Внутренний объём — целые литры от 1 до ${maxVolume}.` };
 let passLo: number | null = null, passHi: number | null = null, mode: TemperatureMode | null = null;
 if (type.mode) {
  const pass = draftMode({ ...modeDraft(classModes.cool), lo: draft.passLo, hi: draft.passHi });
  if ((pass.lo === null) !== (pass.hi === null)) return { error: "Паспорт: заполните оба значения или оставьте оба пустыми." };
  if (pass.lo !== null && pass.hi !== null) {
   if (Number.isNaN(pass.lo) || Number.isNaN(pass.hi) || pass.lo >= pass.hi || modeErrors({ set: pass.lo, lo: pass.lo, hi: pass.hi, delay: 0 }).length) return { error: "Паспорт: «от» ниже «до», температуры от −60 до +40 °C." };
   passLo = pass.lo; passHi = pass.hi;
  }
  if (draft.own) {
   const values = draftMode(draft.mode);
   if (modeErrors(values).length) return { error: "Исправьте температурный режим." };
   mode = values as TemperatureMode;
  }
 }
 return { input: { type_id: type.id, name, manufacturer, doors, shelves, width_mm: sizes[0], depth_mm: sizes[1], height_mm: sizes[2], volume_l: volume, pass_lo: passLo, pass_hi: passHi, mode } };
}
