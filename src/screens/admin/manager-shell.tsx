"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { getCurrentUser } from "@/shared/api/auth";
import { HIDDEN_APPS, hasStoreAccess, PICKING_APP, TECHNICIAN_APP, type OfficeApp } from "@/shared/lib/permissions";
import { usePageNotifications } from "@/shared/lib/use-page-notifications";
import { useTheme } from "@/shared/lib/use-theme";
import { PageNotificationStack } from "@/shared/ui/page-notification";
import { useSelectedStore } from "@/entities/store";
import { ScreenSettingsDialog, testNotifications } from "@/widgets/orders-screen-header";
import { roleTitle, serviceOpen, serviceRefused, serviceTarget } from "./manager-access";
import { AccessMessage, useManagerAccess } from "./manager-page";
import "../equipment/equipment.css";

// The pages of the manager role share this layout (from the «Оболочка офисных сервисов» prototype): a dark side
// panel with the current service on top, its menu, the services to switch to and the profile at the bottom (the
// theme and signing out are in its popup). The panel collapses to icons with tooltips; on a phone it slides in.
const icons = {
 stoppers: "<path d=\"M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z\"/><circle cx=\"7.5\" cy=\"7.5\" r=\"1.5\"/>",
 stores: "<path d=\"M3 9l1.5-5h15L21 9M3 9h18v2a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0zM5 13v8h14v-8M10 21v-5h4v5\"/>",
 temps: "<path d=\"M10 14V5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0z\"/><path d=\"M12 9v7\"/>",
 equipmentRequests: "<path d=\"M14.5 5.5a4 4 0 0 0 4.9 4.9L21 12l-8.5 8.5a2.1 2.1 0 0 1-3-3L18 9\"/><path d=\"M4 5h7M4 10h5M4 15h3\"/>",
 types: "<path d=\"M4 5h16M4 12h16M4 19h16\"/><circle cx=\"7\" cy=\"5\" r=\"1\"/><circle cx=\"7\" cy=\"12\" r=\"1\"/><circle cx=\"7\" cy=\"19\" r=\"1\"/>",
 models: "<rect x=\"5\" y=\"2.5\" width=\"14\" height=\"19\" rx=\"1.5\"/><path d=\"M5 9h14M5 15h14M16 5v2\"/>",
 groups: "<path d=\"M3 7l9-4 9 4-9 4zM3 7v10l9 4 9-4V7M12 11v10\"/>",
 plans: "<rect x=\"4\" y=\"3\" width=\"16\" height=\"18\" rx=\"2\"/><path d=\"M4 9h16M4 15h16M10 3v18\"/>",
 motivation: "<circle cx=\"12\" cy=\"9\" r=\"6\"/><path d=\"M8.5 14 7 22l5-3 5 3-1.5-8\"/>",
 users: "<circle cx=\"9\" cy=\"8\" r=\"3.5\"/><path d=\"M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c1.9.7 3.1 2.4 3.5 5.2\"/>",
 files: "<path d=\"M3 7V5h7l3 3h8v12H3z\"/>",
 tasks: "<path d=\"M10 6h10M10 12h10M10 18h10M3.5 6l1.5 1.5L7.5 5M3.5 12l1.5 1.5 2.5-2.5M3.5 18l1.5 1.5 2.5-2.5\"/>",
 monitor: "<path d=\"M3 12.5h3.5l2.5-6 4 12 2.8-8 1.7 2H21\"/>",
 franchiseMonitor: "<path d=\"M3 12.5h3.5l2.5-6 4 12 2.8-8 1.7 2H21\"/>",
 storeTasks: "<path d=\"M10 6h10M10 12h10M10 18h10M3.5 6l1.5 1.5L7.5 5M3.5 12l1.5 1.5 2.5-2.5M3.5 18l1.5 1.5 2.5-2.5\"/>",
 shops: "<path d=\"M3 9l1.5-5h15L21 9M3 9h18v2a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0zM5 13v8h14v-8M10 21v-5h4v5\"/>",
 schedules: "<rect x=\"3.5\" y=\"5\" width=\"17\" height=\"15.5\" rx=\"2\"/><path d=\"M3.5 9.5h17M8 3v4M16 3v4M7.5 13h3M7.5 16.5h3M14 14.8l1.6 1.6 2.9-3\"/>",
 photoReports: "<path d=\"M4 8h3.2l1.6-2.5h6.4L16.8 8H20a1 1 0 0 1 1 1v9.5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z\"/><circle cx=\"12\" cy=\"13.5\" r=\"3.6\"/>",
 executors: "<circle cx=\"9\" cy=\"7.5\" r=\"3.5\"/><path d=\"M2.5 20c.8-3.8 3.4-5.8 6.5-5.8 1.3 0 2.5.3 3.5 1M14 18.5l2.3 2.3L21.5 15\"/>",
 positions: "<rect x=\"3\" y=\"7\" width=\"18\" height=\"13\" rx=\"2\"/><path d=\"M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18\"/>",
 roles: "<circle cx=\"8\" cy=\"15\" r=\"4\"/><path d=\"M10.8 12.2 20 3M16 7l3 3M14 9l2 2\"/>",
 regions: "<path d=\"M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z\"/><circle cx=\"12\" cy=\"9\" r=\"2.5\"/>",
 products: "<path d=\"M3 7l9-4 9 4-9 4zM3 7v10l9 4 9-4V7M12 11v10\"/><path d=\"M7.5 5l9 4\"/>",
 shelfTasks: "<path d=\"M4 20V10M10 20V4M16 20v-7M22 20H2\"/>",
 shelfLife: "<rect x=\"4\" y=\"5\" width=\"16\" height=\"16\" rx=\"2\"/><path d=\"M4 10h16M9 3v4M15 3v4M12 13v3l2 1.5\"/>",
 documents: "<path d=\"M6 3h8l4 4v14H6z\"/><path d=\"M14 3v4h4M9 12h6M9 16h6\"/>",
 requests: "<path d=\"M9 6h11M9 12h11M9 18h11\"/><circle cx=\"4.5\" cy=\"6\" r=\"1\"/><circle cx=\"4.5\" cy=\"12\" r=\"1\"/><circle cx=\"4.5\" cy=\"18\" r=\"1\"/>",
 prices: "<path d=\"M3 12V4h8l10 10-8 8z\"/><circle cx=\"7.5\" cy=\"8.5\" r=\"1.3\"/>",
 pricingStores: "<path d=\"M3 9l1.5-5h15L21 9M4 9v11h16V9M3 9h18M9 20v-6h6v6\"/>",
 supplyRequests: "<path d=\"M4 6h16M4 12h16M4 18h10\"/><circle cx=\"19\" cy=\"18\" r=\"2\"/>",
 supplyItems: "<path d=\"M3 12V4h8l10 10-8 8z\"/><circle cx=\"7.5\" cy=\"8.5\" r=\"1.3\"/>",
 supplyKit: "<path d=\"M3 8l9-5 9 5v8l-9 5-9-5z\"/><path d=\"M3 8l9 5 9-5M12 13v8\"/>",
 supplySchedule: "<rect x=\"3\" y=\"5\" width=\"18\" height=\"16\" rx=\"2\"/><path d=\"M3 10h18M8 3v4M16 3v4\"/>",
} as const;
const glyphs = {
 shield: "<path d=\"M12 3 4 6v6c0 4 4 7 8 9 4-2 8-5 8-9V6Z\"/><circle cx=\"12\" cy=\"10\" r=\"2.5\"/><path d=\"M8 16c.6-2.7 7.4-2.7 8 0\"/>",
 target: "<circle cx=\"12\" cy=\"12\" r=\"9\"/><circle cx=\"12\" cy=\"12\" r=\"5\"/><circle cx=\"12\" cy=\"12\" r=\"1.3\"/>",
 // «Оборудование»: a refrigerator with a thermometer (the icon supplied for the app).
 equipment: "<rect x=\"3.5\" y=\"3\" width=\"11\" height=\"18\" rx=\"1.6\"/><path d=\"M3.5 10h11M6.5 6v1.6M6.5 13v3\"/><path d=\"M18.5 15V5.5a1.6 1.6 0 0 1 3.2 0V15a2.8 2.8 0 1 1-3.2 0z\"/>",
 home: "<path d=\"M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6\"/>",
 // «АРМ ТУ»: the map with the person (the map is cut out under the person).
 armTu: "<defs><mask id=\"arm-tu-cut\"><rect width=\"24\" height=\"24\" fill=\"#fff\" stroke=\"none\"/><circle cx=\"17\" cy=\"17\" r=\"5.6\" fill=\"#000\" stroke=\"none\"/></mask></defs><g mask=\"url(#arm-tu-cut)\"><path d=\"M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z\"/><path d=\"M9 4v14M15 6v5\"/></g><circle cx=\"17\" cy=\"15.2\" r=\"1.9\"/><path d=\"M13.6 21a3.4 3.4 0 0 1 6.8 0\"/>",
 // «АРМ товароведа»: a box with a magnifier.
 merchandiser: "<path d=\"M2.5 8L10 4l7.5 4v3\"/><path d=\"M2.5 8v8l7.5 4 2-1\"/><path d=\"M2.5 8l7.5 4 7.5-4M10 12v8\"/><circle cx=\"17\" cy=\"16.5\" r=\"3.3\"/><path d=\"M19.4 18.9L22 21.5\"/>",
 // «АРМ ценообразователя»: a price list with the price «99» (the icon supplied for the app).
 pricing: "<rect x=\"3\" y=\"4\" width=\"18\" height=\"16\" rx=\"2\"/><path d=\"M6.5 8h6\"/><text x=\"12.5\" y=\"17.6\" font-size=\"8.5\" font-weight=\"700\" fill=\"currentColor\" stroke=\"none\" text-anchor=\"middle\" font-family=\"Golos Text, Segoe UI, Arial, sans-serif\">99</text>",
 // «Хозснабжение» and the picking of its requests.
 supplies: "<path d=\"M8 21v-9l2-3h4l2 3v9z\"/><path d=\"M11 9V4h5l2 2M11 4H8\"/>",
 picking: "<path d=\"M3 8l9-5 9 5v8l-9 5-9-5z\"/><path d=\"M8.5 12.5l2.5 2.5 4.5-5\"/>",
 // «Заявки мастера»: a wrench.
 wrench: "<path d=\"M20.5 7.2a5 5 0 0 1-6.7 6.1L7 20.1a2.2 2.2 0 0 1-3.1-3.1l6.8-6.8a5 5 0 0 1 6.1-6.7l-2.9 2.9.6 2.9 2.9.6z\"/>",
 gear: "<path d=\"m9.5 3-.6 2.4-2 .9-2.2-.3-1.5 2.6 1.6 1.8v3.2l-1.6 1.8 1.5 2.6 2.2-.3 2 .9.6 2.4h5l.6-2.4 2-.9 2.2.3 1.5-2.6-1.6-1.8v-3.2l1.6-1.8-1.5-2.6-2.2.3-2-.9L14.5 3Z\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/>",
 out: "<path d=\"M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4\"/><path d=\"M10 17l5-5-5-5M15 12H3\"/>",
 sun: "<circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4\"/>",
 moon: "<path d=\"M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z\"/>",
 chevron: "<path d=\"M9 6l6 6-6 6\"/>",
 left: "<path d=\"M15 6l-6 6 6 6\"/>",
 menu: "<path d=\"M4 7h16M4 12h16M4 17h16\"/>",
 close: "<path d=\"M6 6l12 12M18 6L6 18\"/>",
} as const;
export type MenuKey = keyof typeof icons;
// The equipment sections live on /equipment and are chosen by ?section= (a store of «Оборудование» — by ?store=).
export const equipmentSections = ["stores", "temps", "equipmentRequests", "types", "models", "groups"] as const;
export type EquipmentSection = typeof equipmentSections[number];
// The sales plans live on /sales-plans: the table of a year (its journal of uploads opens by ?section=log), the motivation
// actions by ?section=motivation.
export const planSections = ["plans", "motivation"] as const;
export type PlanSection = typeof planSections[number];
// The administration lives on /admin: the users by default, the other sections by ?section= (as in the prototype: the
// access, the directories, the system).
export const adminSections = ["users", "positions", "roles", "executors", "tasks", "shops", "regions", "products", "files"] as const;
export type AdminSection = typeof adminSections[number];
// app: the application the roles open it by (admins open all; given to the roles in the administration); adminOnly: for
// admins only (the administration). RMS checks it too.
// group: the heading of the menu items from this one on (the administration: «Доступ», «Справочники», «Система»).
type Service = { key: string; name: string; note: string; color: string; icon: string; href: string; adminOnly?: boolean; app?: OfficeApp; items: { key: MenuKey; label: string; href: string; group?: string }[] };
// «В магазин»: the way back to the panel of the store, first in the dock of the services for the users of a store.
const storeService: Service = { key: "store", name: "В магазин", note: "Панель магазина", color: "#0F7A3D", icon: glyphs.home, href: "/", items: [] };
const services: Service[] = [
 { key: "stoppers", name: "Стопперы", note: "Акционные товары", color: "#C8641A", icon: icons.stoppers, href: "/stoppers", app: "stoppers", items: [{ key: "stoppers", label: "Управление стопперами", href: "/stoppers" }] },
 // «АРМ ТУ» (from the «АРМ территориального управляющего» prototype): the monitoring of the stores and their tasks, the schedules
 // with the timesheets of the sellers and the photo reports of the stores.
 { key: "territory", name: "АРМ ТУ", note: "Территориальный управляющий", color: "#1D5FA8", icon: glyphs.armTu, href: "/territory", app: "territory", items: [
  { key: "monitor", label: "Мониторинг магазинов", href: "/territory" }, { key: "storeTasks", label: "Задания магазинов", href: "/territory?section=tasks" },
  { key: "schedules", label: "Графики и табели", href: "/territory?section=schedules" }, { key: "photoReports", label: "Фотоотчёты", href: "/territory?section=photo" }] },
 { key: "equipment", name: "Оборудование", note: "Точки и справочники", color: "#5D6D74", icon: glyphs.equipment, href: "/equipment?section=stores", app: "equipment", items: [
  { key: "stores", label: "Оборудование", href: "/equipment?section=stores" }, { key: "temps", label: "Журналы температур", href: "/equipment?section=temps" }, { key: "equipmentRequests", label: "Заявки", href: "/equipment?section=equipmentRequests" },
  { key: "types", label: "Типы оборудования", href: "/equipment?section=types" },
  { key: "models", label: "Модели оборудования", href: "/equipment?section=models" }, { key: "groups", label: "Группы хранения", href: "/equipment?section=groups" }] },
 { key: "plans", name: "Планы продаж", note: "Планы и мотивация магазинов", color: "#2E7A4E", icon: glyphs.target, href: "/sales-plans", app: "sales-plans", items: [
  { key: "plans", label: "Планы по месяцам", href: "/sales-plans" },
  { key: "motivation", label: "Мотивационные акции", href: "/sales-plans?section=motivation" }] },
 // «АРМ товароведа» (from the «Уценки, возвраты, списания» prototype): the requests of the stores (their returns among them)
 // and «Сроки годности» — the shelf life, the rules of the network and the store tasks of its control.
 { key: "merchandiser", name: "АРМ товароведа", note: "Уценки, возвраты, списания", color: "#7B2FB0", icon: glyphs.merchandiser, href: "/merchandiser", app: "merchandiser", items: [
  { key: "requests", label: "Заявки", href: "/merchandiser" }, { key: "documents", label: "Документы", href: "/merchandiser?section=docs" }, { key: "shelfTasks", label: "Результаты заданий", href: "/merchandiser?section=shelf-tasks" }, { key: "shelfLife", label: "Правила и сроки", href: "/merchandiser?section=shelf-life" }] },
 // «АРМ УФ»: the manager of a franchise — the monitoring of «АРМ ТУ» of the stores of the owner given to the user.
 { key: "franchise", name: "АРМ УФ", note: "Управляющий франшизой", color: "#0E7C86", icon: glyphs.armTu, href: "/franchise", app: "franchise", items: [
  { key: "franchiseMonitor", label: "Мониторинг магазинов", href: "/franchise" }] },
 // «АРМ ценообразователя» (from the «АРМ ценообразователя» prototype), the operational version: the prices of 1C and the stores.
 { key: "pricing", name: "АРМ ценообразователя", note: "Цены и торговые точки", color: "#7B2FB0", icon: glyphs.pricing, href: "/pricing", app: "pricing", items: [
  { key: "prices", label: "Цены", href: "/pricing" }, { key: "pricingStores", label: "Торговые точки", href: "/pricing?section=stores" }] },
 // «Хозснабжение» (from the prototype of the requests for stationery and household goods); the pickers of the warehouse have
 // a page of their own (/picking).
 { key: "supplies", name: "Хозснабжение", note: "Канцелярия и хозтовары", color: "#8A5A12", icon: glyphs.supplies, href: "/supplies", app: "supplies", items: [
  { key: "supplyRequests", label: "Заявки магазинов", href: "/supplies" }, { key: "supplyItems", label: "Позиции", href: "/supplies?section=items" },
  { key: "supplyKit", label: "Типовой комплект", href: "/supplies?section=kit" }, { key: "supplySchedule", label: "График заявок", href: "/supplies?section=schedule" }] },
 { key: "admin", name: "Администрирование", note: "Пользователи, роли, справочники", color: "#5B4BB7", icon: glyphs.shield, href: "/admin", adminOnly: true, items: [
  { key: "users", label: "Пользователи", href: "/admin", group: "Доступ" }, { key: "positions", label: "Должности", href: "/admin?section=positions" },
  { key: "roles", label: "Роли", href: "/admin?section=roles" }, { key: "executors", label: "Исполнители", href: "/admin?section=executors" },
  { key: "tasks", label: "Задания", href: "/admin?section=tasks", group: "Справочники" }, { key: "shops", label: "Магазины", href: "/admin?section=shops" },
  { key: "regions", label: "Регионы", href: "/admin?section=regions" }, { key: "products", label: "Товары", href: "/admin?section=products" },
  { key: "files", label: "Файлы", href: "/admin?section=files", group: "Система" }] },
];
// The services the user opens: all for admins, the applications of the roles for the staff.
function officeServices(access: ReturnType<typeof useManagerAccess>) {
 return services.filter(s => !(s.app && HIDDEN_APPS.includes(s.app)) && serviceOpen(s, access.state, access.apps));
}

// The last service the user opened: the button of the services on the home page opens it again.
const lastServiceKey = "office-last-service";
function rememberService(key: string) {
 try { localStorage.setItem(lastServiceKey, JSON.stringify({ key, href: location.pathname + location.search })); } catch { /* the browser keeps nothing */ }
}
// /services has no page of its own: it opens the last service of the user or the first one open to them.
export function ServicesRedirect() {
 const access = useManagerAccess();
 const router = useRouter();
 const target = access.allowed ? serviceTarget(officeServices(access), localStorage.getItem(lastServiceKey)) : null;
 useEffect(() => { if (target) router.replace(target); }, [target, router]);
 return <div className="eq-app eq-redirect"><div className="eq-access">{access.state === "loading" || target ? <p className="eq-empty">Открываем приложение…</p>
  : access.allowed ? <section className="admin-panel"><h2>Нет доступных приложений</h2><p>Ролям вашей должности не открыто ни одно приложение.</p><p><Link href="/">В магазин</Link></p></section>
  : <AccessMessage access={access} />}</div></div>;
}
export function NavIcon({ markup }: { markup: string }) {
 // The markup is a constant of the icon set.
 return <svg viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: markup }} />;
}
const ServiceIcon = ({ service }: { service: Service }) => <span className="eq-sico" style={{ background: service.color }}><NavIcon markup={service.icon} /></span>;
// The icon of an office application as in the panel (the roles of the administration show them); "admin" — the
// administration.
export function OfficeAppIcon({ app }: { app: OfficeApp | "admin" | "store" | typeof PICKING_APP | typeof TECHNICIAN_APP }) {
 const service = app === "store" ? storeService : app === PICKING_APP ? { color: "#8A5A12", icon: glyphs.picking } : app === TECHNICIAN_APP ? { color: "#5D6D74", icon: glyphs.wrench } : services.find(s => app === "admin" ? s.key === "admin" : s.app === app);
 return service ? <span className="app-badge" style={{ background: service.color }} aria-hidden="true"><NavIcon markup={service.icon} /></span> : null;
}
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(v => v[0]?.toUpperCase() ?? "").join("") || "?";

// The collapsed panel is remembered in the browser.
const collapsedKey = "equipment-side-collapsed";
const collapsedEvent = "equipment-side-collapsed";
function subscribeCollapsed(changed: () => void) {
 window.addEventListener(collapsedEvent, changed);
 window.addEventListener("storage", changed);
 return () => { window.removeEventListener(collapsedEvent, changed); window.removeEventListener("storage", changed); };
}
function setCollapsedStored(value: boolean) {
 localStorage.setItem(collapsedKey, value ? "1" : "0");
 window.dispatchEvent(new Event(collapsedEvent));
}
const phone = () => window.matchMedia("(max-width:820px)").matches;

export function ManagerShell({ active, title, counts = {}, overdue, children }: { active: MenuKey; title: string; counts?: Partial<Record<MenuKey, number>>; overdue?: MenuKey | MenuKey[]; children: (access: ReturnType<typeof useManagerAccess>) => ReactNode }) {
 const access = useManagerAccess();
 const { isDark, toggleTheme } = useTheme();
 const collapsed = useSyncExternalStore(subscribeCollapsed, () => localStorage.getItem(collapsedKey) === "1", () => false);
 const [mobileOpen, setMobileOpen] = useState(false);
 // The profile popup with its place: next to the profile, upwards (on a phone — across the panel).
 const [profile, setProfile] = useState<CSSProperties | null>(null);
 const profileOpen = profile !== null;
 const [tip, setTip] = useState<{ text: string; x: number; y: number } | null>(null);
 const profileRef = useRef<HTMLButtonElement>(null);
 const popRef = useRef<HTMLDivElement>(null);
 const current = services.find(s => s.items.some(i => i.key === active)) ?? services[0];
 // A manager sees only the services open to the role; an admin-only page opened by a manager is refused.
 const available = officeServices(access);
 const refused = serviceRefused(current, access.state, access.apps);
 // The service opened last: the button of the services on the home page returns to it.
 useEffect(() => { if (access.allowed && !refused) rememberService(current.key); }, [access.allowed, refused, current.key, active]);
 const roleName = roleTitle(access.state, access.roleList);
 // The users of a store go back to the home page from the panel and open the settings of the home page from the profile.
 const storeUser = access.allowed && hasStoreAccess(getCurrentUser());
 const [settingsOpen, setSettingsOpen] = useState(false);
 const selectedStore = useSelectedStore();
 const { dismiss, notifications, notify } = usePageNotifications(8000);

 // The profile popup closes on a click elsewhere and on Escape; it opens next to the profile, upwards.
 useEffect(() => {
  if (!profileOpen) return;
  const click = (e: globalThis.MouseEvent) => { const t = e.target as Node; if (!popRef.current?.contains(t) && !profileRef.current?.contains(t)) setProfile(null); };
  const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setProfile(null); profileRef.current?.focus(); } };
  document.addEventListener("mousedown", click);
  document.addEventListener("keydown", key);
  popRef.current?.querySelector<HTMLElement>("button, a")?.focus();
  return () => { document.removeEventListener("mousedown", click); document.removeEventListener("keydown", key); };
 }, [profileOpen]);
 useEffect(() => {
  if (!mobileOpen) return;
  const key = (e: KeyboardEvent) => { if (e.key === "Escape") setMobileOpen(false); };
  document.addEventListener("keydown", key);
  return () => document.removeEventListener("keydown", key);
 }, [mobileOpen]);
 function toggleProfile() {
  setTip(null);
  if (profile) { setProfile(null); return; }
  const r = profileRef.current?.getBoundingClientRect();
  if (!r) return;
  setProfile(phone() ? { left: 12, width: 248, bottom: window.innerHeight - r.top + 8 } : { left: r.right + 10, bottom: Math.max(12, window.innerHeight - r.bottom) });
 }
 // Tooltips name the items of the collapsed panel.
 function showTip(e: MouseEvent<HTMLElement>) {
  const el = (e.target as HTMLElement).closest<HTMLElement>("[data-tip]");
  if (!el || !collapsed || profileOpen || phone()) { setTip(null); return; }
  const r = el.getBoundingClientRect();
  setTip(v => v && v.text === el.dataset.tip && v.y === r.top + r.height / 2 ? v : { text: el.dataset.tip ?? "", x: r.right + 10, y: r.top + r.height / 2 });
 }
 const toggleCollapsed = () => { setCollapsedStored(!collapsed); setTip(null); };
 const close = () => setMobileOpen(false);

 return <div className={`eq-app${collapsed ? " collapsed" : ""}${mobileOpen ? " open" : ""}`}>
  <aside className="eq-side" aria-label="Навигация" onMouseOver={showTip} onMouseLeave={() => setTip(null)}>
   <div className="eq-top">
    <div className="eq-cur" data-tip={current.name}><ServiceIcon service={current} /><span className="eq-st eq-lbl"><b>{current.name}</b><small>{current.note}</small></span></div>
    <button type="button" className="eq-ibtn eq-colbtn" aria-label={collapsed ? "Развернуть панель" : "Свернуть панель"} data-tip={collapsed ? "Развернуть панель" : "Свернуть панель"} onClick={toggleCollapsed}><NavIcon markup={collapsed ? glyphs.chevron : glyphs.left} /></button>
    <button type="button" className="eq-ibtn eq-mclose" aria-label="Закрыть меню" onClick={close}><NavIcon markup={glyphs.close} /></button>
   </div>
   <nav className="eq-nav" aria-label="Разделы">
    {!refused && current.items.map(item => [item.group && <div key={`g-${item.group}`} className="eq-nav-g eq-lbl">{item.group}</div>, <Link key={item.key} href={item.href} className={active === item.key ? "on" : ""} aria-current={active === item.key ? "page" : undefined} data-tip={item.label} onClick={close}>
     <NavIcon markup={icons[item.key]} /><span className="eq-lbl">{item.label}</span>{counts[item.key] !== undefined && <span className={`eq-cnt${[overdue].flat().includes(item.key) ? " c" : ""}`}>{counts[item.key]}</span>}
    </Link>])}
   </nav>
   <div className="eq-foot">
    <div className="eq-dock"><div className="eq-dock-h eq-lbl">Приложения</div>
     <div className="eq-dock-row">{[...(storeUser ? [storeService] : []), ...available].map((s, i) => <Link key={s.key} href={s.href} style={{ order: -i }} className={`eq-dk${s.key === current.key ? " on" : ""}`} aria-label={s.name} aria-current={s.key === current.key ? "true" : undefined} data-tip={s.name} title={collapsed ? undefined : s.name} onClick={close}><ServiceIcon service={s} /></Link>)}</div>
    </div>
    <div className="eq-sep" />
    <button ref={profileRef} type="button" className={`eq-me${profileOpen ? " open" : ""}`} aria-haspopup="menu" aria-expanded={profileOpen} data-tip={access.name || "Профиль"} onClick={toggleProfile}>
     <span className="eq-ava">{initials(access.name)}</span><span className="eq-st eq-lbl"><b>{access.name || "Пользователь"}</b><small>{roleName}</small></span><span className="eq-chev eq-lbl"><NavIcon markup={glyphs.chevron} /></span>
    </button>
   </div>
  </aside>
  {mobileOpen && <div className="eq-ovl eq-side-ovl" onClick={close} />}
  {profile && <div ref={popRef} className="eq-pop" role="menu" aria-label="Профиль" style={profile}>
   <div className="eq-ph"><span className="eq-ava big">{initials(access.name)}</span><div><b>{access.name || "Пользователь"}</b><small>{roleName}</small></div></div>
   <div className="eq-pb">
    <div className="eq-themerow"><span>Тема</span><div className="eq-seg" role="radiogroup" aria-label="Тема">
     <button type="button" role="radio" aria-checked={!isDark} className={isDark ? "" : "on"} onClick={() => { if (isDark) toggleTheme(); }}><NavIcon markup={glyphs.sun} />Светлая</button>
     <button type="button" role="radio" aria-checked={isDark} className={isDark ? "on" : ""} onClick={() => { if (!isDark) toggleTheme(); }}><NavIcon markup={glyphs.moon} />Тёмная</button>
    </div></div>
    <hr />
    {storeUser && <button type="button" className="eq-mi" role="menuitem" onClick={() => { setProfile(null); setSettingsOpen(true); }}><NavIcon markup={glyphs.gear} />Настройки</button>}
    {access.allowed && <button type="button" className="eq-mi danger" role="menuitem" disabled={access.leaving} onClick={() => { setProfile(null); void access.signOut(); }}><NavIcon markup={glyphs.out} />{access.leaving ? "Выход…" : "Выйти"}</button>}
   </div>
  </div>}
  {settingsOpen && <ScreenSettingsDialog store={<p className="text-sm">{selectedStore?.name ?? "Не выбран — выбирается на главной"}</p>} onClose={() => setSettingsOpen(false)} onSignalTest={() => testNotifications(notify)} />}
  <PageNotificationStack notifications={notifications} onClose={dismiss} />
  {tip && <div className="eq-tip" style={{ left: tip.x, top: tip.y }}>{tip.text}</div>}
  <main className="eq-main">
   <div className="eq-topbar"><button type="button" className="eq-ibtn" aria-label="Открыть меню" onClick={() => setMobileOpen(true)}><NavIcon markup={glyphs.menu} /></button><b>{title}</b></div>
   {refused ? <div className="eq-access"><section className="admin-panel"><h2>Доступ ограничен</h2><p>Раздел «{current.name}» {current.adminOnly ? "доступен только администраторам" : "вашей роли недоступен"}.</p>{available[0] && <p><Link href={available[0].href}>Перейти: {available[0].name}</Link></p>}</section></div>
    : access.allowed ? children(access) : <div className="eq-access"><AccessMessage access={access} /></div>}
  </main>
 </div>;
}
