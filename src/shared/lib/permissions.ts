"use client";
import { useSelectedStore } from "../../entities/store/model/use-selected-store";
import { useEffect, useState } from "react";
import { AUTH_CHANGED_EVENT, getCurrentUser, type User } from "../api/auth";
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
// Stopper management is a separate service for the manager role; admins may open it too.
export function canManageStoppers(user: User | null): boolean {
 const names = user?.roles?.map(r => r.name) ?? [];
 return user?.role === "admin" || names.includes("admin") || names.includes("manager");
}
// The office roles: a role that opens an office service (the services with the side panel); admins open them all.
export const OFFICE_ROLES: readonly string[] = ["manager"];
// The roles of the store side: the services of the home page.
const STORE_ROLES = new Set(Object.entries(SERVICE_ROLES).flatMap(([service, roles]) => service === "admin" ? [] : roles ?? []));
const isAdminUser = (user: User | null) => user?.role === "admin" || (user?.roles ?? []).some(r => r.name === "admin");
// hasStoreAccess tells whether the user works with a store on the home page: an admin, a user with a role of the
// store side, or a user without roles (who sees every service, as in canView).
export function hasStoreAccess(user: User | null): boolean {
 if (!user) return false;
 const names = user.roles?.map(r => r.name) ?? [];
 return isAdminUser(user) || names.length === 0 || names.some(n => STORE_ROLES.has(n));
}
// hasOfficeAccess tells whether the user opens an office service: an admin (all of them, the administration among
// them) or a user with an office role.
export function hasOfficeAccess(user: User | null): boolean {
 return isAdminUser(user) || (user?.roles ?? []).some(r => OFFICE_ROLES.includes(r.name));
}
// The shield of the home page opens the office services: for a user of a store who has some of them too.
export const showsOfficeServices = (user: User | null) => hasStoreAccess(user) && hasOfficeAccess(user);
// A manager without admin rights and without a role of the store side sees only the stopper management page.
export function isStopperManagerOnly(user: User | null): boolean {
 const names = user?.roles?.map(r => r.name) ?? [];
 return names.includes("manager") && !isAdminUser(user) && !hasStoreAccess(user);
}
