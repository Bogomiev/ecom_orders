import { describe, expect, it } from "vitest";
import { boxOf, clampSpot, clashing, findSpot, fitHall, footprint, hits, metres, moveSpot, parseMetres, placeAll, turnSpot } from "./plan";

const hall = { width: 1000, depth: 600, door: 500 }, size = { w: 120, d: 70 };

describe("the plan of a hall", () => {
 it("takes the place from the model", () => {
  expect([footprint({ width_mm: 1200, depth_mm: 705 }), footprint({ width_mm: 1200, depth_mm: null }), footprint(undefined)]).toEqual([{ w: 120, d: 71 }, { w: 80, d: 60 }, { w: 80, d: 60 }]);
 });
 it("moves by the step and up to the walls", () => {
  expect(moveSpot({ x: 0, y: 0, rot: 0 }, 104, 46, size, hall)).toEqual({ x: 100, y: 50, rot: 0 });
  expect(moveSpot({ x: 0, y: 0, rot: 90 }, 9999, -5, size, hall)).toEqual({ x: 930, y: 0, rot: 90 });
  expect(clampSpot({ x: 10, y: 10, rot: 0 }, { w: 1200, d: 700 }, hall)).toEqual({ x: 0, y: 0, rot: 0 });
 });
 it("turns about the middle", () => {
  const spot = { x: 400, y: 200, rot: 0 }, next = turnSpot(spot, 90, size, hall);
  expect(next).toEqual({ x: 430, y: 180, rot: 90 });
  expect(turnSpot({ ...spot, rot: 0 }, -90, size, hall).rot).toBe(270);
 });
 it("places along the walls with the front to the hall, off the entrance", () => {
  expect(findSpot(size, [], hall)).toEqual({ x: 0, y: 0, rot: 0 });
  expect(findSpot(size, [{ x: 0, y: 0, w: 1000, d: 70 }], hall)).toEqual({ x: 930, y: 70, rot: 90 });
  const units = Array.from({ length: 25 }, (_, i) => ({ id: i + 1, size })), { spots, missed } = placeAll(units, [], hall);
  expect(clashing(spots.map(([id, spot]) => ({ id, spot, size })), hall).size).toBe(0);
  expect(spots.length + missed).toBe(25);
  expect(spots.length).toBeGreaterThan(15);
  expect(findSpot({ w: 700, d: 700 }, [], hall)).toBeNull();
 });
 it("finds the units over one another, in the entrance and out of the hall", () => {
  const at = (id: number, x: number, y: number) => ({ id, size, spot: { x, y, rot: 0 } });
  expect([...clashing([at(1, 0, 0), at(2, 120, 0), at(3, 230, 60), at(4, 440, 500), at(5, 900, 0)], hall)].sort()).toEqual([2, 3, 4, 5]);
  expect(hits(boxOf({ x: 0, y: 0, rot: 0 }, size), boxOf({ x: 120, y: 0, rot: 0 }, size))).toBe(false);
 });
 it("keeps the entrance within the wall and reads metres", () => {
  expect(fitHall({ width: 400, depth: 300, door: 500 }).door).toBe(340);
  expect([metres(640), metres(1000), parseMetres("6,4", 200, 6000), parseMetres("1.9", 200, 6000), parseMetres("x", 200, 6000), parseMetres("", 200, 6000)]).toEqual(["6,4", "10", 640, null, null, null]);
 });
});
