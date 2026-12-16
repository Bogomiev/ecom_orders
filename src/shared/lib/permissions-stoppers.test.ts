import { expect, it } from "vitest";
import type { User } from "../api/auth";
import { canManageStoppers, hasOfficeAccess, hasStoreAccess, isOfficeOnly, showsOfficeServices, userApps } from "./permissions";

const user = (role: string, roles: string[]): User => ({ role, roles: roles.map((name, id) => ({ id, name })) });
it("lets managers and admins manage stoppers", () => {
 expect(canManageStoppers(user("user", ["manager"]))).toBe(true);
 expect(canManageStoppers(user("admin", ["admin"]))).toBe(true);
 expect(canManageStoppers(user("user", ["orders"]))).toBe(false);
 expect(canManageStoppers(null)).toBe(false);
});
it("keeps a manager without admin rights on the stopper page only", () => {
 expect(isOfficeOnly(user("user", ["manager"]))).toBe(true);
 expect(isOfficeOnly(user("admin", ["admin", "manager"]))).toBe(false);
 expect(isOfficeOnly(user("user", ["orders"]))).toBe(false);
 // A manager who also works in a store stays on the home page.
 expect(isOfficeOnly(user("user", ["manager", "orders"]))).toBe(false);
});
// The applications come with the roles: the administration gives them; a role without them opens none.
const withApps = (role: string, roles: [string, string[]][]): User => ({ role, roles: roles.map(([name, apps], id) => ({ id, name, apps })) });
it("opens the applications of the roles", () => {
 expect(userApps(withApps("user", [["territory", ["territory", "equipment"]], ["orders", []], ["plans", ["sales-plans", "equipment"]]]))).toEqual(["territory", "equipment", "sales-plans"]);
 // The manager role without «Стопперы» given (taken away in the administration) no longer opens them.
 expect(canManageStoppers(withApps("user", [["manager", []]]))).toBe(false);
 expect(canManageStoppers(withApps("user", [["seller", ["stoppers"]]]))).toBe(true);
 expect(hasOfficeAccess(withApps("user", [["territory", ["territory"]]]))).toBe(true);
 expect(hasOfficeAccess(withApps("user", [["orders", []]]))).toBe(false);
 // Office only — to the applications; with a role of the store side — stays on the home page.
 expect(isOfficeOnly(withApps("user", [["territory", ["territory"]]]))).toBe(true);
 expect(isOfficeOnly(withApps("user", [["territory", ["territory"]], ["orders", []]]))).toBe(false);
 // A position choosing a store (a franchise manager) keeps the user on the page of the store.
 expect(isOfficeOnly({ ...withApps("user", [["test-franchise", ["franchise"]]]), store_selection_available: true })).toBe(false);
 expect(userApps(null)).toEqual([]);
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

it("opens «Стопперы» to the marketing role (manager before) and keeps the store side of the store role", () => {
 const withApps = (...roles: [string, string[]][]): User => ({ role: "user", roles: roles.map(([name, apps], id) => ({ id, name, apps })) });
 expect(canManageStoppers(user("user", ["marketing"]))).toBe(true);
 expect(isOfficeOnly(user("user", ["marketing"]))).toBe(true);
 expect(hasStoreAccess(withApps(["store", ["store"]]))).toBe(true);
 expect(isOfficeOnly(withApps(["marketing", ["stoppers"]], ["store", ["store"]]))).toBe(false);
 // «Магазин» is not an office application: a store user stays on the home page and sees no office services.
 expect(userApps(withApps(["store", ["store"]]))).toEqual([]);
 expect(isOfficeOnly(withApps(["store", ["store"]]))).toBe(false);
 // The role «Магазин» with the application taken away gives no store; with «Стопперы» the user is of the office only.
 expect(hasStoreAccess(withApps(["store", []], ["marketing", ["stoppers"]]))).toBe(false);
 expect(isOfficeOnly(withApps(["store", []], ["marketing", ["stoppers"]]))).toBe(true);
});
