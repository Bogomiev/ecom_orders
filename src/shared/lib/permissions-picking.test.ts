import { expect, it } from "vitest";
import type { User } from "@/shared/api/auth";
import { canPick, hasOfficeAccess, isOfficeOnly, isPickerOnly, userApps } from "./permissions";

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
