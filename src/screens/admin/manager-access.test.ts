import { describe, expect, it } from "vitest";
import { officeState, roleTitle, serviceOpen, serviceRefused, serviceTarget } from "./manager-access";

const admin = { adminOnly: true }, stoppers = { app: "stoppers" }, territory = { app: "territory" };
const role = (...names: string[]) => names.map(name => ({ name }));

describe("office services", () => {
 it("tells admins, office staff and the others apart", () => {
  expect(officeState({ role: "admin" })).toBe("admin");
  expect(officeState({ role: "user", roles: role("orders", "admin") })).toBe("admin");
  // A user signed in before the applications of the roles: the manager role, as before.
  expect(officeState({ role: "user", roles: role("manager") })).toBe("staff");
  expect(officeState({ role: "user", roles: role("products") })).toBe("denied");
  // The applications of the roles.
  expect(officeState({ role: "user", roles: [{ name: "territory", apps: ["territory"] }] })).toBe("staff");
  expect(officeState({ role: "user", roles: [{ name: "manager", apps: [] }] })).toBe("denied");
  expect(officeState(null)).toBe("denied");
 });
 it("opens the administration to admins only", () => {
  expect(serviceOpen(admin, "admin", [])).toBe(true);
  expect(serviceOpen(admin, "staff", ["stoppers", "territory", "equipment", "sales-plans"])).toBe(false);
  expect(serviceRefused(admin, "staff", ["stoppers"])).toBe(true);
  expect(serviceRefused(admin, "admin", [])).toBe(false);
 });
 it("opens an application to the staff whose roles have it", () => {
  expect(serviceOpen(stoppers, "staff", ["stoppers"])).toBe(true);
  expect(serviceOpen(territory, "staff", ["stoppers"])).toBe(false);
  expect(serviceRefused(territory, "staff", ["stoppers"])).toBe(true);
  expect(serviceOpen(territory, "staff", ["territory"])).toBe(true);
  expect(serviceOpen(territory, "admin", [])).toBe(true);
 });
 it("leaves other states to the access message", () => {
  for (const state of ["loading", "error", "denied", "out"] as const) expect(serviceRefused(admin, state, [])).toBe(false);
 });
 it("names the roles of the profile", () => {
  expect(roleTitle("admin", role("manager"))).toBe("Администратор");
  expect(roleTitle("staff", role("products", "manager"))).toBe("Менеджер");
  expect(roleTitle("staff", [{ name: "territory", title: "Территориальный управляющий", apps: ["territory"] }, { name: "orders", title: "Интернет-заказы", apps: [] }])).toBe("Территориальный управляющий");
 });
});

describe("the button of the services", () => {
 const open = [{ key: "stoppers", href: "/stoppers" }, { key: "plans", href: "/sales-plans" }];
 it("opens the last service while it is open to the user", () => {
  expect(serviceTarget(open, JSON.stringify({ key: "plans", href: "/sales-plans?section=log" }))).toBe("/sales-plans?section=log");
 });
 it("opens the first service otherwise", () => {
  expect(serviceTarget(open, JSON.stringify({ key: "admin", href: "/admin" }))).toBe("/stoppers");
  expect(serviceTarget(open, null)).toBe("/stoppers");
  expect(serviceTarget(open, "{broken")).toBe("/stoppers");
  expect(serviceTarget(open, JSON.stringify({ key: "plans", href: "//evil.example" }))).toBe("/stoppers");
  expect(serviceTarget([], null)).toBeNull();
 });
});
