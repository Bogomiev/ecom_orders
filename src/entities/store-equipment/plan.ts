// The plan of the hall of a store: a rectangle seen from above, centimetres, 0,0 — the upper left corner. A unit takes the
// place of its model (width along the front, depth across it), turned by quarters; the entrance is in the lower wall.
import type { EquipmentModel } from "../equipment-type/model";
import type { LayoutStatus, PlanSpot, StoreHall } from "./model";

export const layoutStatuses: Record<LayoutStatus, [title: string, tone: string]> = { dev: ["В разработке", "w"], review: ["На согласовании", "a"], ok: ["Утверждена", "g"] };
export const layoutStatusKeys = Object.keys(layoutStatuses) as LayoutStatus[];
// The hall a plan starts with till its sizes are told.
export const newHall: StoreHall = { width: 1000, depth: 600, door: 500 };
export const minHall = 200;
export const maxHall = 6000;
// The way in: a square in front of the entrance nothing stands on; half of it is the least distance of the door from a corner.
export const doorWidth = 120;
export const planStep = 10;

export type Size = { w: number; d: number };
export type Box = Size & { x: number; y: number };
// A unit on the plan with the size of its model.
export type PlacedUnit = { id: number; size: Size; spot: PlanSpot };

// The place of a model; one without the dimensions is drawn 80 × 60 cm.
export function footprint(model: Pick<EquipmentModel, "width_mm" | "depth_mm"> | undefined): Size {
 return model?.width_mm && model.depth_mm ? { w: Math.max(1, Math.round(model.width_mm / 10)), d: Math.max(1, Math.round(model.depth_mm / 10)) } : { w: 80, d: 60 };
}
export const turned = (size: Size, rot: number): Size => rot % 180 ? { w: size.d, d: size.w } : size;
export const boxOf = (spot: PlanSpot, size: Size): Box => ({ x: spot.x, y: spot.y, ...turned(size, spot.rot) });
export const doorBox = (hall: StoreHall): Box => ({ x: hall.door - doorWidth / 2, y: hall.depth - doorWidth, w: doorWidth, d: doorWidth });
// hits: the boxes overlap or are closer than gap.
export const hits = (a: Box, b: Box, gap = 0) => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.d + gap && b.y < a.y + a.d + gap;

// Within the hall; a unit larger than the hall stays in its corner.
export function clampSpot(spot: PlanSpot, size: Size, hall: StoreHall): PlanSpot {
 const t = turned(size, spot.rot);
 return { ...spot, x: Math.max(0, Math.min(hall.width - t.w, Math.round(spot.x))), y: Math.max(0, Math.min(hall.depth - t.d, Math.round(spot.y))) };
}
const snap = (v: number) => Math.round(v / planStep) * planStep;
// By the step of the grid, up to the walls.
export const moveSpot = (spot: PlanSpot, x: number, y: number, size: Size, hall: StoreHall) => clampSpot({ ...spot, x: snap(x), y: snap(y) }, size, hall);
// A quarter clockwise (by 90) or back (by −90) about the middle.
export function turnSpot(spot: PlanSpot, by: number, size: Size, hall: StoreHall): PlanSpot {
 const a = turned(size, spot.rot), rot = (spot.rot + by + 360) % 360, b = turned(size, rot);
 return moveSpot({ ...spot, rot }, spot.x + (a.w - b.w) / 2, spot.y + (a.d - b.d) / 2, size, hall);
}
// The sides of the hall changed: the entrance and the units stay within.
export const fitHall = (hall: StoreHall): StoreHall => ({ ...hall, door: Math.max(doorWidth / 2, Math.min(hall.width - doorWidth / 2, hall.door)) });

// A free place for a unit: along the walls with the front to the hall — the upper, the right, the lower, the left — then in
// the middle with a way round; null — there is none.
export function findSpot(size: Size, others: Box[], hall: StoreHall): PlanSpot | null {
 const { w, d } = size, W = hall.width, D = hall.depth, taken = [...others, doorBox(hall)];
 const free = (spot: PlanSpot, gap: number) => {
  const b = boxOf(spot, size);
  return b.x >= 0 && b.y >= 0 && b.x + b.w <= W && b.y + b.d <= D && !taken.some(o => hits(b, o, gap));
 };
 const walls: PlanSpot[] = [];
 for (let x = 0; x <= W - w; x += planStep) walls.push({ x, y: 0, rot: 0 });
 for (let y = 0; y <= D - w; y += planStep) walls.push({ x: W - d, y, rot: 90 });
 for (let x = W - w; x >= 0; x -= planStep) walls.push({ x, y: D - d, rot: 180 });
 for (let y = D - w; y >= 0; y -= planStep) walls.push({ x: 0, y, rot: 270 });
 const wall = walls.find(v => free(v, 0));
 if (wall) return wall;
 for (let y = 160; y <= D - 160; y += 20) for (let x = 160; x <= W - 160; x += 20) if (free({ x, y, rot: 0 }, 60)) return { x, y, rot: 0 };
 return null;
}
// Places the units one after another; missed — the ones with no room.
export function placeAll(units: { id: number; size: Size }[], placed: PlacedUnit[], hall: StoreHall): { spots: [number, PlanSpot][]; missed: number } {
 const boxes = placed.map(v => boxOf(v.spot, v.size)), spots: [number, PlanSpot][] = [];
 for (const u of units) {
  const spot = findSpot(u.size, boxes, hall);
  if (spot) { spots.push([u.id, spot]); boxes.push(boxOf(spot, u.size)); }
 }
 return { spots, missed: units.length - spots.length };
}
// The units over one another, in the way of the entrance or out of the hall.
export function clashing(units: PlacedUnit[], hall: StoreHall): Set<number> {
 const bad = new Set<number>(), door = doorBox(hall), all = units.map(v => ({ id: v.id, box: boxOf(v.spot, v.size) }));
 all.forEach((a, i) => {
  if (a.box.x + a.box.w > hall.width || a.box.y + a.box.d > hall.depth || hits(a.box, door)) bad.add(a.id);
  for (const b of all.slice(i + 1)) if (hits(a.box, b.box)) { bad.add(a.id); bad.add(b.id); }
 });
 return bad;
}
// Centimetres as metres: «10», «6,4».
export const metres = (cm: number) => String(Math.round(cm) / 100).replace(".", ",");
// Metres typed by hand to centimetres; null — not a number from min to max.
export function parseMetres(text: string, min: number, max: number): number | null {
 const v = text.trim().replace(",", ".");
 if (!/^\d+(\.\d+)?$/.test(v)) return null;
 const cm = Math.round(Number(v) * 100);
 return cm >= min && cm <= max ? cm : null;
}
export const frontNames: Record<number, string> = { 0: "вниз", 90: "влево", 180: "вверх", 270: "вправо" };
