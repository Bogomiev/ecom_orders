"use client";

import type { CSSProperties } from "react";
import { typeCode, typeGroup, typePrintColors } from "@/entities/equipment-type/model";
import { storageIcons } from "@/entities/storage-group/model";
import { unitCode } from "@/entities/store-equipment/model";
import type { UnitMarks } from "@/entities/equipment-request/model";
import type { TemperatureUnit } from "@/entities/temperature/model";

const glyphs = {
 thermometer: <><path d="M10 14V5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0z" /><path d="M12 9v7" /></>,
 journal: <path d="M6 3h13v18H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM8 3v18M11.5 8H16M11.5 12H16" />,
 sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>,
 moon: <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />,
 store: <path d="M3 9l1.5-5h15L21 9M4 9v11h16V9M3 9h18M9 20v-6h6v6" />,
 wrench: <path d="M14.5 6.5a4 4 0 0 0-5.3 5.1L4 16.8 7.2 20l5.2-5.2a4 4 0 0 0 5.1-5.3l-2.6 2.6-2.5-.5-.5-2.5z" />,
 back: <path d="M15 5l-7 7 7 7" />,
 pin: <><path d="M12 21s7-6.5 7-12a7 7 0 1 0-14 0c0 5.5 7 12 7 12z" /><circle cx="12" cy="9" r="2.5" /></>,
 phone: <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A15 15 0 0 1 4 5a1 1 0 0 1 1-1z" />,
 scan: <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2z" />,
} as const;
export const Glyph = ({ name }: { name: keyof typeof glyphs }) => <svg className="tt-ic" viewBox="0 0 24 24" aria-hidden="true">{glyphs[name]}</svg>;

type Marked = Pick<TemperatureUnit, "type_id" | "no" | "name">;
const typeOf = (unit: Marked, view: UnitMarks) => view.types.find(t => t.id === unit.type_id);
export const unitTitle = (unit: Marked, view: UnitMarks) => typeOf(unit, view)?.name ?? unit.name;
// The mark of a unit as on its label: the color of the type, the icon of the storage group and the code.
export function UnitBadge({ unit, view }: { unit: Marked; view: UnitMarks }) {
 const type = typeOf(unit, view);
 if (!type) return null;
 const group = typeGroup(type, view.groups);
 // The markup of an icon is a constant of the icon set.
 return <span className="tt-badge" style={{ "--c": typePrintColors[type.color][1] } as CSSProperties}>{group && <svg className="tt-ic" viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: storageIcons[group.icon][1] }} />}<b>{unitCode(unit, typeCode(type, view.types, view.groups))}</b></span>;
}
