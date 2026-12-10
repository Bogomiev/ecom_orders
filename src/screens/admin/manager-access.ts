// Who may open the office applications (the pages with the side panel): admins all of them; the others — the
// applications of the roles of their position (given in the administration: «Стопперы» to the marketing role).
// The administration is for admins only. RMS checks the same on its side.
import { userApps } from "../../shared/lib/permissions";
import type { Role } from "../../shared/api/auth";

export type ManagerState = "loading" | "error" | "denied" | "staff" | "admin" | "out";
// app: the application a role opens it by; adminOnly: for admins only (the administration).
export type OfficeService = { adminOnly?: boolean; app?: string };

type OfficeUser = { role?: string; roles?: Pick<Role, "name" | "apps">[] } | null;
export function officeState(user: OfficeUser): "admin" | "staff" | "denied" {
 const names = user?.roles?.map(r => r.name) ?? [];
 if (user?.role === "admin" || names.includes("admin")) return "admin";
 return userApps(user).length ? "staff" : "denied";
}
export function serviceOpen(service: OfficeService, state: ManagerState, apps: readonly string[]) {
 return state === "admin" || (state === "staff" && !service.adminOnly && Boolean(service.app) && apps.includes(service.app!));
}
// A page of an application the staff user has no role for is refused (other states show their own message).
export function serviceRefused(service: OfficeService, state: ManagerState, apps: readonly string[]) {
 return state === "staff" && !serviceOpen(service, state, apps);
}
// The name in the profile: «Администратор» or the titles of the roles opening applications.
export function roleTitle(state: ManagerState, roles: readonly Pick<Role, "name" | "title" | "apps">[]) {
 if (state === "admin") return "Администратор";
 return roles.filter(r => userApps({ roles: [r] }).length).map(r => r.title || (r.name === "marketing" ? "Маркетинг" : r.name === "manager" ? "Менеджер" : r.name)).join(", ");
}

// Where the button of the services leads: the last opened service when it is still open to the user, otherwise the first
// one open; null — no service.
export function serviceTarget(available: { key: string; href: string }[], stored: string | null): string | null {
 try {
  const last = stored ? JSON.parse(stored) as { key?: unknown; href?: unknown } : null;
  if (last && typeof last.href === "string" && last.href.startsWith("/") && !last.href.startsWith("//") && available.some(s => s.key === last.key)) return last.href;
 } catch { /* a broken record: the first service */ }
 return available[0]?.href ?? null;
}
