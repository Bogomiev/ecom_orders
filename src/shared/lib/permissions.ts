"use client";
import { useSelectedStore } from "../../entities/store/model/use-selected-store";
import { useEffect, useState } from "react";
import { AUTH_CHANGED_EVENT, getCurrentUser, type Role, type User } from "../api/auth";
// Services without a matching role are visible to everyone.
export const SERVICE_ROLES: Readonly<Partial<Record<string, readonly string[]>>> = {
 orders: ["orders"], product: ["products"], receipts: ["goods-receipts"],
 distribution: ["goods-distribution"], documents: ["documents"], admin: ["admin"],
 cash_collection: ["cash-collection"]
};
export type Service = keyof typeof SERVICE_ROLES;
export function canView(user: User | null, service: Service): boolean {
 const names = user?.roles?.map(r => r.name) ?? [];
 const required = SERVICE_ROLES[service];
 if (service === "admin") return names.includes("admin");
 if (!required?.length) return true;
 if (!user) return false;
 if (user.position == null || names.length === 0 || names.includes("admin")) return true;
 return required.some(role => names.includes(role));
}
// «Уценка» (markdown) is for every user of a store, it needs the store chosen.
export const STORE_DEPENDENT_SERVICES: readonly string[] = ["orders", "receipts", "markdown"];
export function canViewWithStore(user: User | null, service: Service, hasStore: boolean): boolean {
 return (!STORE_DEPENDENT_SERVICES.includes(service) || hasStore) && canView(user, service);
}
export function usePermissions() {
 const store = useSelectedStore();
 const [user, setUser] = useState<User | null>(null);
 useEffect(() => {
  const changed = () => setUser(getCurrentUser());
  changed(); window.addEventListener(AUTH_CHANGED_EVENT, changed); window.addEventListener("storage", changed);
  return () => { window.removeEventListener(AUTH_CHANGED_EVENT, changed); window.removeEventListener("storage", changed); };
 }, []);
 return (service: Service) => canViewWithStore(user, service, store !== null);
}
const isAdminUser = (user: User | null) => user?.role === "admin" || (user?.roles ?? []).some(r => r.name === "admin");
// The office applications a role may open (given to the roles in the administration; the administration itself is for
// the admins): «Стопперы», «АРМ ТУ», «Оборудование», «Планы продаж».
export const OFFICE_APPS = ["stoppers", "territory", "equipment", "sales-plans"] as const;
export type OfficeApp = typeof OFFICE_APPS[number];
export const OFFICE_APP_NAMES: Record<OfficeApp, string> = { stoppers: "Стопперы", territory: "АРМ ТУ", equipment: "Оборудование", "sales-plans": "Планы продаж" };
// The office applications of the user: of the roles of the position. A user signed in before RMS sent the applications
// of the roles (no apps in them) keeps the old rule: the manager role opens «Стопперы».
export function userApps(user: { roles?: Pick<Role, "name" | "apps">[] } | null): string[] {
 const roles = user?.roles ?? [];
 if (roles.some(r => Array.isArray(r.apps))) return [...new Set(roles.flatMap(r => r.apps ?? []))];
 return roles.some(r => r.name === "manager") ? ["stoppers"] : [];
}
// Stopper management: for admins and the roles given «Стопперы» (the manager role).
export function canManageStoppers(user: User | null): boolean {
 return isAdminUser(user) || userApps(user).includes("stoppers");
}
// The roles of the store side: the services of the home page.
const STORE_ROLES = new Set(Object.entries(SERVICE_ROLES).flatMap(([service, roles]) => service === "admin" ? [] : roles ?? []));
// hasStoreAccess tells whether the user works with a store on the home page: an admin, a user with a role of the
// store side, or a user without roles (who sees every service, as in canView).
export function hasStoreAccess(user: User | null): boolean {
 if (!user) return false;
 const names = user.roles?.map(r => r.name) ?? [];
 return isAdminUser(user) || names.length === 0 || names.some(n => STORE_ROLES.has(n));
}
// hasOfficeAccess tells whether the user opens an office application: an admin (all of them, the administration among
// them) or a user whose roles open some.
export function hasOfficeAccess(user: User | null): boolean {
 return isAdminUser(user) || userApps(user).length > 0;
}
// The shield of the home page opens the office services: for a user of a store who has some of them too.
export const showsOfficeServices = (user: User | null) => hasStoreAccess(user) && hasOfficeAccess(user);
// A user of the office only (applications of the roles, no admin rights, no role of the store side) goes from the home
// page to the applications (a manager — to the stoppers, as before).
export function isOfficeOnly(user: User | null): boolean {
 return userApps(user).length > 0 && !isAdminUser(user) && !hasStoreAccess(user);
}
