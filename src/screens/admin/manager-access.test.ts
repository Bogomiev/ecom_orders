import { describe, expect, it } from "vitest";
import { officeState, roleTitle, serviceOpen, serviceRefused, serviceTarget } from "./manager-access";

const equipment = { adminOnly: true }, stoppers = { roles: ["manager"] }, other = { roles: ["other"] };
const role = (...names: string[]) => names.map(name => ({ name }));

describe("office services", () => {
 it("tells admins, office staff and the others apart", () => {
  expect(officeState({ role: "admin" })).toBe("admin");
  expect(officeState({ role: "user", roles: role("orders", "admin") })).toBe("admin");
  expect(officeState({ role: "user", roles: role("manager") })).toBe("staff");
  expect(officeState({ role: "user", roles: role("products") })).toBe("denied");
  expect(officeState({ role: "user", roles: role("pricing") })).toBe("denied");
  expect(officeState(null)).toBe("denied");
 });
 it("opens the equipment to admins only", () => {
  expect(serviceOpen(equipment, "admin", [])).toBe(true);
  expect(serviceOpen(equipment, "staff", ["manager"])).toBe(false);
  expect(serviceRefused(equipment, "staff", ["manager"])).toBe(true);
  expect(serviceRefused(equipment, "admin", [])).toBe(false);
 });
 it("opens a service to the staff with its role", () => {
  expect(serviceOpen(stoppers, "staff", ["manager"])).toBe(true);
  expect(serviceOpen(other, "staff", ["manager"])).toBe(false);
  expect(serviceRefused(other, "staff", ["manager"])).toBe(true);
  expect(serviceOpen(other, "admin", [])).toBe(true);
 });
 it("leaves other states to the access message", () => {
  for (const state of ["loading", "error", "denied", "out"] as const) expect(serviceRefused(equipment, state, [])).toBe(false);
 });
 it("names the roles of the profile", () => {
  expect(roleTitle("admin", ["manager"])).toBe("Администратор");
  expect(roleTitle("staff", ["products", "manager"])).toBe("Менеджер");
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
