"use client";
import { typeCode, typeGroup, type EquipmentType } from "@/entities/equipment-type/model";
import type { StorageGroup } from "@/entities/storage-group/model";
import { unitCode } from "@/entities/store-equipment/model";
import type { Slot, TemperatureUnit } from "@/entities/temperature/model";
import { clock } from "@/entities/temperature/model";
import { TypeBadge } from "./equipment-ui";

export type References = { types: EquipmentType[]; groups: StorageGroup[] };
export type MarkedUnit = Pick<TemperatureUnit, "type_id" | "no" | "name" | "place">;

export const thermometer = <svg className="eq-sgi" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14V5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0z" /><path d="M12 9v7" /></svg>;

export function unitLabel(unit: MarkedUnit, { types, groups }: References) {
 const type = types.find(t => t.id === unit.type_id);
 return type ? `${unitCode(unit, typeCode(type, types, groups))} · ${type.name}` : `№ ${unit.no}`;
}
// A unit in the tables: its badge, its type and where it stands.
export function UnitMark({ unit, references }: { unit: MarkedUnit; references: References }) {
 const { types, groups } = references, type = types.find(t => t.id === unit.type_id);
 return <div className="eq-sgn">{type && <TypeBadge type={type} group={typeGroup(type, groups)} code={unitCode(unit, typeCode(type, types, groups))} />}
  <span><b>{type?.name ?? unit.name}</b><small>{unit.place || unit.name}</small></span></div>;
}
// A slot of the day: handed in (and how late), missed, awaited, or not its time yet.
export function SlotChip({ slot }: { slot: Slot }) {
 switch (slot.state) {
  case "done": return <span className="eq-chip g num">{clock(slot.at)}</span>;
  case "late": return <span className="eq-chip w num">{clock(slot.at)}, на {slot.late_minutes} мин позже</span>;
  case "missed": return <span className="eq-chip c">не сдано</span>;
  case "open": return <span className="eq-chip a num">ждём до {slot.due}</span>;
  case "ahead": return <span className="dim num">с {slot.from}</span>;
  default: return <span className="dim">—</span>;
 }
}
