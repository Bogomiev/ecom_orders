import { rmsRequest } from "../task/api";
import type { MarkdownScheme, RulesChange, ShelfLifeItemLot, ShelfLifeRuleInput, ShelfLifeSettings, ShelfLifeSetup, ShelfLifeTask, ShelfLifeTasks } from "./model";

// «АРМ товароведа» → «Сроки годности» (RMS checks the application of the roles).
export const loadShelfLifeSetup = () => rmsRequest<ShelfLifeSetup>("shelf_life");
export const saveShelfLifeSettings = (v: ShelfLifeSettings) => rmsRequest<unknown>("shelf_life/settings", "PUT", v);
export const saveMarkdownScheme = (v: MarkdownScheme) => v.id ? rmsRequest<MarkdownScheme>(`shelf_life/schemes/${v.id}`, "PUT", v) : rmsRequest<MarkdownScheme>("shelf_life/schemes", "POST", v);
export const deleteMarkdownScheme = (id: number) => rmsRequest<unknown>(`shelf_life/schemes/${id}`, "DELETE");
// The rules of a group of the own hierarchy or of a product (with its shelf life); none — removed.
export const saveShelfLifeRule = (kind: "groups" | "products", id: string, v: ShelfLifeRuleInput) => rmsRequest<unknown>(`shelf_life/${kind}/${id}`, "PUT", v);
// Some parts of the rules of many products at once: of all of them or, when refused, of none.
export const saveShelfLifeRules = (products: string[], v: RulesChange) => rmsRequest<unknown>("shelf_life/products", "PUT", { products, ...v });
// The store tasks «Контроль сроков годности» of today and the days before.
export const loadShelfLifeTasks = (days = 7) => rmsRequest<ShelfLifeTasks>(`shelf_life/tasks?${new URLSearchParams({ days: String(days) })}`);

// The store task «Контроль сроков годности».
export const loadShelfLifeTask = (task: number) => rmsRequest<ShelfLifeTask>(`tasks/${task}/shelf_life`);
export const saveShelfLifeItem = (task: number, product: string, lots: ShelfLifeItemLot[]) => rmsRequest<{ status: string }>(`tasks/${task}/shelf_life/${product}`, "PUT", { lots });
export const startShelfLifeTask = (task: number) => rmsRequest<unknown>(`tasks/${task}/start`, "POST");
export const completeShelfLifeTask = (task: number) => rmsRequest<unknown>(`tasks/${task}/complete`, "POST");
