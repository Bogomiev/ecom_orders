import { expect, it } from "vitest";
import type { User } from "@/shared/api/auth";
import { canPick, canRepair, needsBadge, hasOfficeAccess, isOfficeOnly, isPickerOnly, isTechnicianOnly, userApps } from "./permissions";

const user = (roles: { name: string; apps?: string[] }[], more: Partial<User> = {}): User => ({ role: "seller", position: 2, roles: roles.map((r, id) => ({ id, ...r })), ...more });

it("gives a picker the picking only", () => {
 const picker = user([{ name: "supplies-picker", apps: ["supplies-picking"] }]);
 expect([canPick(picker), isPickerOnly(picker)]).toEqual([true, true]);
 expect(userApps(picker)).toEqual([]);
 expect([hasOfficeAccess(picker), isOfficeOnly(picker)]).toEqual([false, false]);
});
it("leaves a user with other applications where they were", () => {
 expect(isPickerOnly(user([{ name: "a", apps: ["supplies-picking", "supplies"] }]))).toBe(false);
 expect(isPickerOnly(user([{ name: "a", apps: ["supplies-picking", "store"] }]))).toBe(false);
 expect(isPickerOnly(user([{ name: "a", apps: ["supplies-picking"] }], { store_selection_available: true }))).toBe(false);
});
it("closes the picking to the office and the stores, not to an admin", () => {
 expect([canPick(user([{ name: "a", apps: ["supplies"] }])), canPick(user([{ name: "store", apps: ["store"] }])), canPick(null), canPick(user([{ name: "admin" }]))]).toEqual([false, false, false, true]);
 expect(isPickerOnly(user([{ name: "admin" }]))).toBe(false);
});
it("gives a technician the requests of the equipment only", () => {
 const technician = user([{ name: "technician", apps: ["equipment-service"] }]);
 expect([canRepair(technician), isTechnicianOnly(technician), canPick(technician), isPickerOnly(technician), isOfficeOnly(technician)]).toEqual([true, true, false, false, false]);
 expect([canRepair(user([{ name: "a", apps: ["equipment"] }])), canRepair(user([{ name: "admin" }])), isTechnicianOnly(user([{ name: "a", apps: ["equipment-service", "store"] }]))]).toEqual([false, true, false]);
});
it("asks everyone but an admin for a badge", () => {
 expect([needsBadge(user([{ name: "supplies-picker", apps: ["supplies-picking"] }])), needsBadge(user([{ name: "admin" }]))]).toEqual([true, false]);
});
