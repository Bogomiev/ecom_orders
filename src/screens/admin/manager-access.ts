// Who may open the office services (the pages with the side panel): admins all of them; staff — users with an office
// role — the services of their roles: manager — stoppers. Admin-only services (the equipment) are for admins only. RMS checks the same on its side.
import { OFFICE_ROLES } from "../../shared/lib/permissions";

export type ManagerState = "loading" | "error" | "denied" | "staff" | "admin" | "out";
export type OfficeService = { adminOnly?: boolean; roles?: readonly string[] };
export const officeRoles = OFFICE_ROLES;
const roleTitles: Record<string, string> = { manager: "Менеджер" };

type OfficeUser = { role?: string; roles?: { name: string }[] } | null;
export function officeState(user: OfficeUser): "admin" | "staff" | "denied" {
 const names = user?.roles?.map(r => r.name) ?? [];
 if (user?.role === "admin" || names.includes("admin")) return "admin";
 return names.some(n => officeRoles.includes(n)) ? "staff" : "denied";
}
export function serviceOpen(service: OfficeService, state: ManagerState, roles: readonly string[]) {
 return state === "admin" || (state === "staff" && !service.adminOnly && (service.roles ?? []).some(r => roles.includes(r)));
}
// A page of a service the staff user has no role for is refused (other states show their own message).
export function serviceRefused(service: OfficeService, state: ManagerState, roles: readonly string[]) {
 return state === "staff" && !serviceOpen(service, state, roles);
}
export function roleTitle(state: ManagerState, roles: readonly string[]) {
 if (state === "admin") return "Администратор";
 return roles.filter(r => roleTitles[r]).map(r => roleTitles[r]).join(", ");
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
