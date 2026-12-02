import { expect, it } from "vitest";
import type { User } from "../api/auth";
import { canManageStoppers, hasOfficeAccess, hasStoreAccess, isStopperManagerOnly, showsOfficeServices } from "./permissions";

const user = (role: string, roles: string[]): User => ({ role, roles: roles.map((name, id) => ({ id, name })) });
it("lets managers and admins manage stoppers", () => {
 expect(canManageStoppers(user("user", ["manager"]))).toBe(true);
 expect(canManageStoppers(user("admin", ["admin"]))).toBe(true);
 expect(canManageStoppers(user("user", ["orders"]))).toBe(false);
 expect(canManageStoppers(null)).toBe(false);
});
it("keeps a manager without admin rights on the stopper page only", () => {
 expect(isStopperManagerOnly(user("user", ["manager"]))).toBe(true);
 expect(isStopperManagerOnly(user("admin", ["admin", "manager"]))).toBe(false);
 expect(isStopperManagerOnly(user("user", ["orders"]))).toBe(false);
 // A manager who also works in a store stays on the home page.
 expect(isStopperManagerOnly(user("user", ["manager", "orders"]))).toBe(false);
});
it("shows the office services on the home page to the users of a store who have them", () => {
 expect(showsOfficeServices(user("admin", ["admin"]))).toBe(true);
 expect(showsOfficeServices(user("user", ["orders", "manager"]))).toBe(true);
 expect(showsOfficeServices(user("user", ["orders"]))).toBe(false);
 expect(showsOfficeServices(user("user", []))).toBe(false);
 expect(showsOfficeServices(user("user", ["manager"]))).toBe(false);
 expect(showsOfficeServices(null)).toBe(false);
 expect([hasStoreAccess(user("user", [])), hasOfficeAccess(user("user", ["manager"])), hasStoreAccess(user("user", ["manager"]))]).toEqual([true, true, false]);
});
