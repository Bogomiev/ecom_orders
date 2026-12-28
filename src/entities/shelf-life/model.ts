import { daysBetween, plural } from "../markdown/model";
import { hierarchyIndex } from "../storage-group/model";

// «Сроки годности» (from the prototypes «АРМ товароведа — сроки годности» and «Задание магазина — контроль сроков
// годности»): the shelf life of the producer is set by the office per product, the rules of the network per group of
// the own product hierarchy (loaded in the administration) with the product overriding any part.

export type AcceptRule = { mode: "pct" | "days"; value: number };
export type TaskRule = { mode: "always" | "left" | "manual"; days?: number };
// rule — the rule of the automatic approval of the requests chosen here (none — the default one of the kind).
export type ReturnRule = { mode: "none" | "approve" | "auto"; days?: number; rule?: number };
export type MarkdownRule = { mode: "none" | "approve" | "auto"; scheme?: number; days?: number; rule?: number };
// mode: none — by the approval of the office (the rules saved before it was asked).
export type WriteoffRule = { utilization: "store" | "hand"; result: "store" | "office"; compensation: number; mode?: "approve" | "auto"; rule?: number };
export type ShelfLifeRule = { accept?: AcceptRule; task?: TaskRule; return?: ReturnRule; markdown?: MarkdownRule; writeoff?: WriteoffRule };
export type RulePart = keyof ShelfLifeRule;
export const ruleParts: RulePart[] = ["accept", "task", "return", "markdown", "writeoff"];

// The schemes of the markdown are hidden for now (as in the prototype): a rule has the mode and the days only, the
// discount is given by the approval. The schemes already chosen are kept and work in the store task.
export const SCHEMES_SHOWN: boolean = false;
export type MarkdownStep = { days?: number; percent: number };
export type MarkdownScheme = { id: number; steps: MarkdownStep[] };
export type ShelfLifeClass = { name: string; days?: number; on: boolean };
export type ShelfLifeSettings = { classes: ShelfLifeClass[]; task_due: string };
export type ShelfLifeGroup = { id: string; parent_id: string | null; code: string; name: string; level: number; rule: ShelfLifeRule };
export type ShelfLifeProduct = { id: string; parent_id: string | null; code: string; name: string; is_weight: boolean; storage_group: string; shelf_life: number | null; rule: ShelfLifeRule };
export type ShelfLifeSetup = ShelfLifeSettings & { schemes: MarkdownScheme[]; groups: ShelfLifeGroup[]; products: ShelfLifeProduct[] };
export type ShelfLifeRuleInput = { shelf_life: number | null; rule: ShelfLifeRule };

export type LotAction = "markdown" | "return" | "writeoff";
export type ShelfLifeItemLot = { produced: string; quantity: number; action?: LotAction; markdown_id?: number };
export type ShelfLifeRequest = { id: number; kind: LotAction; status: string; quantity: number; produced: string; created: string; discount: number | null };
export type ShelfLifeTaskItem = {
 product_id: string; code: string; name: string; is_weight: boolean; marked: boolean; barcode: string; storage_group: string; stock: number | null; sales_week: number; price: number | null;
 shelf_life: number; return: ReturnRule | null; markdown: MarkdownRule | null; steps: MarkdownStep[]; source: string;
 last: { date: string; produced: string; quantity: number } | null; lots: ShelfLifeItemLot[]; checked_at: string; requests: ShelfLifeRequest[];
};
export type ShelfLifeTask = { task_id: number; status: "new" | "in_progress" | "completed" | "cancelled"; start: string; due: string; today: string; store_id: string; store_name: string; store_address: string; items: ShelfLifeTaskItem[] };
export type ShelfLifeTaskRow = {
 task_id: number; store_id: string; store_code: string; store_name: string; date: string; manual: boolean; status: string; started: string; finished: string;
 items: number; checked: number; expired: number; return: number; markdown: number; writeoff: number;
};
export type ShelfLifeTasks = { today: string; task_due: string; tasks: ShelfLifeTaskRow[] };

export const daysLabel = (n: number) => `${n} ${plural(n, "день", "дня", "дней")}`;
export const schemeName = (s: Pick<MarkdownScheme, "steps"> | undefined) => s ? s.steps.map(v => `${v.percent}%`).join(" → ") : "";

// The rules in force of a group (its own parts, the rest from the groups above) or of a product (its own parts, the
// rest from its group): every part with where it comes from — "own", the name of the group, or "" when nowhere.
export type EffectiveRule = { rule: ShelfLifeRule; from: Partial<Record<RulePart, string>> };
export function effectiveRule(own: ShelfLifeRule, parent: string | null, groups: Map<string, ShelfLifeGroup>): EffectiveRule {
 const rule: ShelfLifeRule = {}, from: EffectiveRule["from"] = {};
 const take = (r: ShelfLifeRule, source: string) => { for (const k of ruleParts) if (r[k] && !rule[k]) { (rule as Record<RulePart, unknown>)[k] = r[k]; from[k] = source; } };
 take(own, "own");
 const seen = new Set<string>();
 for (let id = parent; id && !seen.has(id); id = groups.get(id)?.parent_id ?? null) {
  seen.add(id);
  const g = groups.get(id);
  if (!g) break;
  take(g.rule, g.name);
 }
 return { rule, from };
}
// The parts of the rules a product has nowhere: neither its own nor from the groups above it.
export const unsetParts = (p: Pick<ShelfLifeProduct, "rule" | "parent_id">, groups: Map<string, ShelfLifeGroup>) => {
 const { from } = effectiveRule(p.rule, p.parent_id, groups);
 return ruleParts.filter(k => !from[k]);
};
// The groups as the tree of the classifier.
export const shelfLifeTree = (groups: ShelfLifeGroup[]) => hierarchyIndex(groups.map(g => ({ id: g.id, parent_id: g.parent_id, code: g.code, name: g.name, level: g.level, marked: false, storage_group_id: null })), true);
export const groupIndex = (groups: ShelfLifeGroup[]) => new Map(groups.map(g => [g.id, g]));

// The class of a shelf life: the first class on whose days it does not exceed (the last one on takes the rest); a class
// not on gives its range to the next one on.
export function classOf(days: number, classes: ShelfLifeClass[]) {
 const on = classes.map((c, i) => ({ c, i })).filter(v => v.c.on);
 for (const [k, v] of on.entries()) if (k === on.length - 1 || v.c.days !== undefined && days <= v.c.days) return v.i;
 return -1;
}
export function classRange(i: number, classes: ShelfLifeClass[]) {
 const on = classes.map((c, k) => ({ c, k })).filter(v => v.c.on), j = on.findIndex(v => v.k === i);
 if (j < 0) return "не используется";
 const prev = j ? on[j - 1].c.days : undefined, last = j === on.length - 1;
 if (last) return prev === undefined ? "любой срок" : `больше ${prev} дн.`;
 return prev === undefined ? `до ${classes[i].days} дн.` : `${prev + 1}–${classes[i].days} дн.`;
}
export const classColors = ["var(--crit)", "#c2410c", "var(--info, #1466b8)", "var(--accent)", "#6d28d9"];

// The markdown is allowed by the rule of the product: it has begun and the shelf life is not over.
export const markdownDue = (rule: MarkdownRule | null | undefined, left: number) => Boolean(rule) && rule!.mode !== "none" && left >= 0 && left <= (rule!.days ?? 0);
// The markdown by the rule: from Days before the expiry the first step of the scheme, then each next step from its days.
export function markdownPercent(rule: MarkdownRule | null | undefined, steps: MarkdownStep[], left: number): number | null {
 if (!markdownDue(rule, left) || !steps.length) return null;
 let percent = steps[0].percent;
 for (const s of steps.slice(1)) if (s.days !== undefined && left <= s.days) percent = s.percent;
 return percent;
}
export const ruleSteps = (rule: MarkdownRule | undefined, schemes: MarkdownScheme[]) => schemes.find(s => s.id === rule?.scheme)?.steps ?? [];

// The text of every part of the rules for the tables.
export function acceptText(r: AcceptRule | undefined, life: number | null) {
 if (!r) return "";
 if (r.mode === "pct") return `≥ ${r.value}%${life ? ` · ${Math.ceil(life * r.value / 100)} дн.` : ""}`;
 return `≥ ${r.value} дн.${life ? ` · ${Math.round(Math.min(r.value, life) / life * 100)}%` : ""}`;
}
export function taskText(r: TaskRule | undefined) {
 if (!r) return "";
 return r.mode === "always" ? "постоянно" : r.mode === "manual" ? "по запросу" : `если осталось < ${r.days} дн.`;
}
// codes — the codes of the rules of the approval: the one chosen here is named.
export type RuleCodes = ReadonlyMap<number, string>;
const chosenRule = (r: { mode?: string; rule?: number }, codes?: RuleCodes) => r.mode === "auto" && r.rule && codes?.get(r.rule) ? ` · правило ${codes.get(r.rule)}` : "";
export function returnText(r: ReturnRule | undefined, codes?: RuleCodes) {
 if (!r) return "";
 return r.mode === "none" ? "не принимается" : `${r.mode === "auto" ? "согл. автоматически" : "по согласованию"}, за ${r.days} дн.${chosenRule(r, codes)}`;
}
export function markdownText(r: MarkdownRule | undefined, schemes: MarkdownScheme[], codes?: RuleCodes) {
 if (!r) return "";
 if (r.mode === "none") return "не уценивается";
 return `${r.mode === "auto" ? "согл. автоматически" : "по согласованию"}, за ${r.days} дн.${SCHEMES_SHOWN ? ` · ${schemeName(schemes.find(s => s.id === r.scheme)) || "схема не выбрана"}` : ""}${chosenRule(r, codes)}`;
}
export function writeoffText(r: WriteoffRule | undefined, codes?: RuleCodes) {
 if (!r) return "";
 return `${r.mode === "auto" ? "согл. автоматически" : "по согласованию"}${chosenRule(r, codes)} · ${r.utilization === "hand" ? "сдаётся на утилизацию" : "утилизирует магазин"} · финрез ${r.result === "office" ? "офиса" : "магазина"}${r.compensation ? ` · компенсация ${r.compensation}%` : ""}`;
}

// The warnings of a set of rules: a return closing after the markdown starts, a product coming to the task after it.
export function ruleWarnings(r: ShelfLifeRule, life: number | null) {
 const out: string[] = [], start = r.markdown && r.markdown.mode !== "none" ? r.markdown.days ?? 0 : 0;
 if (start && r.return && r.return.mode !== "none" && (r.return.days ?? 0) < start) out.push(`возврат закрывается (${r.return.days} дн.) позже начала уценки (${start} дн.) — магазин может уценить товар, который ещё можно вернуть`);
 if (start && r.task?.mode === "left" && (r.task.days ?? 0) < start) out.push(`товар попадёт в задание (${r.task.days} дн.) позже начала уценки (${start} дн.)`);
 if (life && start >= life) out.push("уценка начинается сразу после производства — срок уценки не меньше срока годности");
 return out;
}

// The rules of many products are changed at once by parts: set — written to all of them, clear — inherited again, the other
// parts stay as they are.
export type RulesChange = { set: ShelfLifeRule; clear: RulePart[] };
export const changedParts = (c: RulesChange) => ruleParts.filter(k => c.set[k] || c.clear.includes(k));
export function changedRule(own: ShelfLifeRule, c: RulesChange): ShelfLifeRule {
 const out = { ...own };
 for (const k of c.clear) delete out[k];
 return { ...out, ...c.set };
}
// The products whose rules start to contradict after the change, with the new warnings only.
export function changeWarnings(products: ShelfLifeProduct[], c: RulesChange, groups: Map<string, ShelfLifeGroup>) {
 if (!changedParts(c).length) return [];
 const warnings = (p: ShelfLifeProduct, rule: ShelfLifeRule) => ruleWarnings(effectiveRule(rule, p.parent_id, groups).rule, p.shelf_life);
 return products.map(p => { const before = warnings(p, p.rule); return { product: p, texts: warnings(p, changedRule(p.rule, c)).filter(t => !before.includes(t)) }; }).filter(v => v.texts.length > 0);
}

// The steps of a scheme are valid: one to four, the first without days, then fewer days and a greater percent each.
export function stepsError(steps: MarkdownStep[]) {
 if (!steps.length || steps.length > 4) return "От одного до четырёх шагов";
 for (const [i, s] of steps.entries()) {
  if (!Number.isInteger(s.percent) || s.percent < 1 || s.percent > 99) return "Скидка — от 1 до 99%";
  if (i === 0) continue;
  if (s.days === undefined || !Number.isInteger(s.days) || s.days < 0) return "Укажите, за сколько дней до окончания срока шаг начинается";
  if (s.percent <= steps[i - 1].percent) return "Каждый следующий шаг — с большей скидкой";
  if (i > 1 && s.days >= (steps[i - 1].days ?? 0)) return "Каждый следующий шаг — ближе к окончанию срока";
 }
 return "";
}

// The dates of the store task.
export function addDays(date: string, n: number) {
 const d = new Date(`${date}T00:00:00Z`);
 d.setUTCDate(d.getUTCDate() + n);
 return d.toISOString().slice(0, 10);
}
export const expiryOf = (produced: string, life: number) => addDays(produced, life);
export const leftOf = (today: string, produced: string, life: number) => daysBetween(today, expiryOf(produced, life));
export type Tone = "exp" | "crit" | "warn" | "ok";
export const toneOf = (left: number): Tone => left <= 0 ? "exp" : left <= 3 ? "crit" : left <= 14 ? "warn" : "ok";
export function termText(left: number) {
 if (left < 0) return { big: daysLabel(-left), small: "просрочен" };
 if (left === 0) return { big: "Сегодня", small: "последний день" };
 return { big: daysLabel(left), small: "осталось" };
}

// The earliest date of a position now: of the dates saved still on sale (no request or a markdown), else of the last
// control; null — not known.
export function earliestOf(item: ShelfLifeTaskItem) {
 if (item.checked_at) {
  const on = item.lots.filter(l => l.quantity > 0 && (!l.action || l.action === "markdown")).sort((a, b) => a.produced.localeCompare(b.produced));
  return on.length ? { produced: on[0].produced, quantity: on.filter(l => l.produced === on[0].produced).reduce((s, l) => s + l.quantity, 0) } : null;
 }
 return item.last ? { produced: item.last.produced, quantity: item.last.quantity } : null;
}

// Why an action is not available for a date (left — days to the expiry); "" — available.
export function actionBlock(item: Pick<ShelfLifeTaskItem, "return" | "markdown">, action: LotAction, left: number) {
 if (action === "markdown") {
  if (!item.markdown || item.markdown.mode === "none") return "уценка для товара не предусмотрена";
  if (left < 0) return "просрочен — уценка недопустима";
  return "";
 }
 if (action === "return") {
  if (!item.return || item.return.mode === "none") return "поставщик не принимает возврат";
  if (left < (item.return.days ?? 0)) return `возврат — не позднее чем за ${daysLabel(item.return.days ?? 0)} до окончания срока`;
 }
 return "";
}

// The recommendation for a date: expired or the last day — a write-off; within the markdown of the rule — the markdown
// with its percent (without one when the rule has no scheme); more than a month left and more than four weeks of sales with the date — a return, if allowed.
export function recommend(item: ShelfLifeTaskItem, left: number, quantity: number | null): { action: LotAction | null; text: string } {
 if (left <= 0) return { action: "writeoff", text: "списание" };
 const percent = markdownPercent(item.markdown, item.steps, left);
 if (markdownDue(item.markdown, left)) return { action: "markdown", text: percent !== null ? `уценка ${percent}%` : "уценка" };
 if (left > 30 && quantity !== null && quantity > item.sales_week * 4 && !actionBlock(item, "return", left)) return { action: "return", text: "возврат поставщику" };
 return { action: null, text: "" };
}

// The forecast of a date: the sales of a day by the days left (with the last one) against the quantity with it.
export function forecast(item: ShelfLifeTaskItem, left: number, quantity: number) {
 if (left < 0) return { tone: "exp" as Tone, text: "Срок истёк — товар нужно снять с продажи" };
 const sold = item.sales_week / 7 * (left + 1);
 if (quantity <= 0) return null;
 if (sold >= quantity) return { tone: "ok" as Tone, text: `Успеет продаться: за ${daysLabel(left + 1)} обычно продают ≈ ${Math.round(sold * 10) / 10}` };
 return { tone: "warn" as Tone, text: `Не успеет продаться: за ${daysLabel(left + 1)} обычно продают ≈ ${Math.round(sold * 10) / 10} из ${quantity}` };
}

// The errors of the dates of a position before saving: a date given, not after today, not twice; a quantity from 0.
export type LotDraft = { produced: string; quantity: string; action?: LotAction; markdown_id?: number; fixed?: boolean; dated?: boolean };
export function lotErrors(lots: LotDraft[], today: string, weighed: boolean) {
 const seen = new Set<string>();
 for (const l of lots) {
  if (!l.produced) return "Укажите дату производства в каждой строке";
  if (l.produced > today) return "Дата производства не может быть позже сегодняшней";
  if (seen.has(l.produced)) return "Даты не должны повторяться";
  seen.add(l.produced);
  const q = parseAmount(l.quantity, weighed);
  if (q === null) return weighed ? "Укажите вес — до трёх знаков после запятой" : "Укажите количество — целое число";
 }
 return "";
}
export function parseAmount(v: string, weighed: boolean) {
 const s = v.trim().replace(",", ".");
 if (!/^\d+(\.\d{1,3})?$/.test(s)) return null;
 const n = Number(s);
 return !weighed && !Number.isInteger(n) ? null : n;
}

// The state of a store task for «Контроль заданий»: today new — assigned, started — running; completed (late when after
// the due time), cancelled; a day passed without the end — not completed in full.
export type TaskState = "assigned" | "running" | "done" | "part" | "cancel";
export const taskStates: Record<TaskState, [string, string]> = { assigned: ["Назначено", ""], running: ["Выполняется", "a"], done: ["Выполнено", "g"], part: ["Завершено не полностью", "w"], cancel: ["Отменено", "c"] };
export function taskState(row: ShelfLifeTaskRow, today: string): TaskState {
 if (row.status === "completed") return "done";
 if (row.status === "cancelled") return "cancel";
 if (row.date < today) return "part";
 return row.status === "in_progress" ? "running" : "assigned";
}
export const isLateTask = (row: ShelfLifeTaskRow, due: string) => row.status === "completed" && row.finished > `${row.date}T${due}`;
export const taskStateOrder: Record<TaskState, number> = { part: 0, cancel: 1, assigned: 2, running: 3, done: 4 };
