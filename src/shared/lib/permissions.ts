"use client";
import { useSelectedStore } from "../../entities/store/model/use-selected-store";
import { useEffect, useState } from "react";
import { AUTH_CHANGED_EVENT, getCurrentUser, type Role, type User } from "../api/auth";
// Services without a matching role are visible to everyone. The services of the store are given by the application
// «Магазин» (store) of a role (the administration gives it to the roles; RMS migration 039 — to the role «Магазин»); the
// roles of the store side it replaced still open their services for a user signed in before.
export const SERVICE_ROLES: Readonly<Partial<Record<string, readonly string[]>>> = {
 orders: ["orders"], product: ["products"], receipts: ["goods-receipts"],
 distribution: ["goods-distribution"], documents: ["documents"], admin: ["admin"],
 cash_collection: ["cash-collection"]
};
// The application of the roles giving the services of the store.
export const STORE_APP = "store";
const STORE_SERVICES: readonly string[] = ["orders", "product", "receipts", "distribution", "documents"];
const hasStoreApp = (user: { roles?: Pick<Role, "apps">[] } | null) => (user?.roles ?? []).some(r => r.apps?.includes(STORE_APP));
export type Service = keyof typeof SERVICE_ROLES;
export function canView(user: User | null, service: Service): boolean {
 const names = user?.roles?.map(r => r.name) ?? [];
 const required = SERVICE_ROLES[service];
 if (service === "admin") return names.includes("admin");
 if (!required?.length) return true;
 if (!user) return false;
 if (user.position == null || names.length === 0 || names.includes("admin")) return true;
 if (STORE_SERVICES.includes(service) && hasStoreApp(user)) return true;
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
export const isAdminUser = (user: User | null) => user?.role === "admin" || (user?.roles ?? []).some(r => r.name === "admin");
// The office applications a role may open (given to the roles in the administration; the administration itself is for
// the admins): «Стопперы», «АРМ ТУ», «Оборудование», «Планы продаж».
export const OFFICE_APPS = ["stoppers", "territory", "equipment", "sales-plans", "merchandiser", "pricing", "franchise", "supplies"] as const;
export type OfficeApp = typeof OFFICE_APPS[number];
// The applications hidden for now: not in the panel, not given to the roles in the administration («АРМ УФ»).
export const HIDDEN_APPS: readonly OfficeApp[] = [];
export const OFFICE_APP_NAMES: Record<OfficeApp, string> ={ stoppers: "Стопперы", territory: "АРМ ТУ", equipment: "Оборудование", "sales-plans": "Планы продаж", merchandiser: "АРМ товароведа", pricing: "АРМ ценообразователя", franchise: "АРМ УФ", supplies: "Хозснабжение" };
// «Сборка хозтоваров»: the screen of the pickers of the warehouse, a page of its own (/picking), not in the office panel.
export const PICKING_APP = "supplies-picking";
export const PICKING_APP_NAME = "Сборка хозтоваров";
export const PICKING_PATH = "/picking";
// «Заявки мастера»: the requests of the equipment for a technician, a page of its own (/service) for a phone.
export const TECHNICIAN_APP = "equipment-service";
export const TECHNICIAN_APP_NAME = "Заявки мастера";
export const TECHNICIAN_PATH = "/service";
// The office applications of the user: of the roles of the position. A user signed in before RMS sent the applications
// of the roles (no apps in them) keeps the old rule: the marketing role (manager before) opens «Стопперы». «Магазин» is
// not an office application (the services of the store on the home page).
export function userApps(user: { roles?: Pick<Role, "name" | "apps">[] } | null): string[] {
 const roles = user?.roles ?? [];
 if (roles.some(r => Array.isArray(r.apps))) return [...new Set(roles.flatMap(r => r.apps ?? []))].filter(a => (OFFICE_APPS as readonly string[]).includes(a));
 return roles.some(r => r.name === "marketing" || r.name === "manager") ? ["stoppers"] : [];
}
// Stopper management: for admins and the roles given «Стопперы» (the marketing role).
export function canManageStoppers(user: User | null): boolean {
 return isAdminUser(user) || userApps(user).includes("stoppers");
}
// The roles of the store side: the services of the home page.
const STORE_ROLES = new Set(Object.entries(SERVICE_ROLES).flatMap(([service, roles]) => service === "admin" ? [] : roles ?? []));
// hasStoreAccess tells whether the user works with a store on the home page: an admin, a user with «Магазин» or a role
// of the store side, or a user without roles (who sees every service, as in canView).
export function hasStoreAccess(user: User | null): boolean {
 if (!user) return false;
 const names = user.roles?.map(r => r.name) ?? [];
 return isAdminUser(user) || names.length === 0 || hasStoreApp(user) || names.some(n => STORE_ROLES.has(n));
}
// hasOfficeAccess tells whether the user opens an office application: an admin (all of them, the administration among
// them) or a user whose roles open some.
export function hasOfficeAccess(user: User | null): boolean {
 return isAdminUser(user) || userApps(user).length > 0;
}
// The shield of the home page opens the office services: for a user of a store who has some of them too.
export const showsOfficeServices = (user: User | null) => hasStoreAccess(user) && hasOfficeAccess(user);
const hasApp = (user: { roles?: Pick<Role, "apps">[] } | null, app: string) => (user?.roles ?? []).some(r => r.apps?.includes(app));
export const canPick = (user: User | null) => isAdminUser(user) || hasApp(user, PICKING_APP);
export const canRepair = (user: User | null) => isAdminUser(user) || hasApp(user, TECHNICIAN_APP);
// The warehouse signs in as one user, like a store: who gathers is told by the badge. An admin gathers under the own name.
export const needsBadge = (user: User | null) => !isAdminUser(user);
// A picker or a technician only (no other application, no store) goes from the home page to the page of his own.
export const isPickerOnly = (user: User | null) => hasApp(user, PICKING_APP) && nothingElse(user);
export const isTechnicianOnly = (user: User | null) => hasApp(user, TECHNICIAN_APP) && nothingElse(user);
function nothingElse(user: User | null): boolean {
 return userApps(user).length === 0 && !isAdminUser(user) && !hasStoreAccess(user) && user?.store_selection_available !== true;
}
// A user of the office only (applications of the roles, no admin rights, no role of the store side, no choice of a
// store) goes from the home page to the applications (a manager — to the stoppers, as before). A user whose position
// chooses a store (a franchise manager among them) stays on the page of the store.
export function isOfficeOnly(user: User | null): boolean {
 return userApps(user).length > 0 && !isAdminUser(user) && !hasStoreAccess(user) && user?.store_selection_available !== true;
}
