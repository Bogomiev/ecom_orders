import { formatMoney, plural, type GoodsKind } from "../markdown/model";

// «Правила и сроки» → «Типовые причины» and «Автосогласование» (from the prototype «АРМ товароведа»): the reasons a store
// chooses in a request and the rules by which RMS approves the requests itself. Until the office turns the rules on
// (on) the stores choose no reason and any markdown is approved 20 minutes after it is sent, as before.
export type RequestReason = { id: number; kind: GoodsKind; name: string; enabled: boolean; other: boolean; requests: number };
export type ReasonInput = { kind: GoodsKind; name: string; enabled: boolean };
// life: "" — any, "item" — by the rule of the product, "days" — days left (a markdown — at most, a return — at least).
export type RuleInput = {
 kind: GoodsKind; enabled: boolean; default: boolean; reasons: number[]; life: "" | "item" | "days"; days: number | null; photo: boolean; max_sum: number | null;
 discount: number | null; review: boolean; delay: number;
};
// hits, undone — the approvals of the last 7 days and those of them the office cancelled; used — it has ever approved.
export type RequestRule = RuleInput & { id: number; code: string; hits: number; undone: number; used: boolean };
export type DiscountVariant = { name: string; percent: number; on: boolean };
export type DiscountVariants = { list: DiscountVariant[]; default: number };
export type RequestRules = { on: boolean; reasons: RequestReason[]; rules: RequestRule[]; discounts: DiscountVariants };
// What the form of a store offers: required — a reason must be chosen (the rules are on).
export type StoreReasons = { required: boolean; reasons: RequestReason[] };
export type RuleCheck = { kind: "reason" | "life" | "photo" | "sum"; ok: boolean };
export type RuleVerdict = { rule: RequestRule | null; blocked: "" | "unset" | "office" | "off" | "none" | "manual" | "judged"; checks: RuleCheck[] };

// The order of the kinds in the section, as in the prototype.
export const ruleKinds: GoodsKind[] = ["markdown", "writeoff", "return"];
export const maxReasonName = 100, maxDelay = 1440, maxVariantName = 40;

export const emptyDiscounts: DiscountVariants = { list: [
 { name: "Небольшая", percent: 20, on: true }, { name: "Стандартная", percent: 30, on: true }, { name: "Большая", percent: 50, on: true }, { name: "Максимальная", percent: 70, on: true }, { name: "Последний день", percent: 80, on: false },
], default: 1 };
// The discounts offered: those in use by their percent; the one of a rule not in use any more stays among them (keep).
export const offeredDiscounts = (d: DiscountVariants, keep?: number | null) => d.list.filter(v => v.on || v.percent === keep).sort((a, b) => a.percent - b.percent);
export const defaultDiscountOf = (d: DiscountVariants) => d.list[d.default]?.percent ?? 30;
export function discountsError(d: DiscountVariants) {
 if (d.list.some(v => !v.name.trim())) return "У каждого варианта уценки должно быть название";
 if (d.list.some(v => !Number.isInteger(v.percent) || v.percent < 1 || v.percent > 99)) return "Скидка — от 1 до 99%";
 if (new Set(d.list.map(v => v.percent)).size < d.list.length) return "Скидки вариантов не должны повторяться";
 return d.list[d.default]?.on ? "" : "Основной вариант уценки должен использоваться";
}

export const reasonName = (id: number, reasons: RequestReason[]) => reasons.find(r => r.id === id)?.name ?? "удалена";
export const defaultRule = (kind: GoodsKind, rules: RequestRule[]) => rules.find(r => r.kind === kind && r.default) ?? null;
// The rule of a product or a group with the automatic approval: the one chosen, else the default one of the kind.
export const ruleInForce = (kind: GoodsKind, chosen: number | undefined, rules: RequestRule[]) => (chosen ? rules.find(r => r.id === chosen && r.kind === kind) : undefined) ?? defaultRule(kind, rules);

const days = (n: number) => `${n} ${plural(n, "дня", "дней", "дней")}`;
export function lifeText(r: Pick<RuleInput, "kind" | "life" | "days">) {
 if (r.life === "item") return r.kind === "markdown" ? "Уценка уже разрешена правилом товара" : r.kind === "return" ? "Возврат ещё разрешён правилом товара" : "Срок годности истёк";
 if (r.life === "days") return `До конца срока не ${r.kind === "return" ? "меньше" : "больше"} ${days(r.days ?? 0)}`;
 return "";
}
// The conditions of a rule but the reason.
export const ruleConditions = (r: Pick<RuleInput, "kind" | "life" | "days" | "photo" | "max_sum">) =>
 [lifeText(r), r.photo ? "Есть фото" : "", r.max_sum !== null ? `Сумма не больше ${formatMoney(r.max_sum)}` : ""].filter(Boolean);
export const ruleDecision = (r: Pick<RuleInput, "kind" | "discount">) => r.kind === "markdown" ? `Уценка −${r.discount}%` : r.kind === "return" ? "Возврат, ждёт документа" : "Списание, ждёт документа";
export const ruleDelay = (r: Pick<RuleInput, "delay">) => r.delay ? `через ${r.delay} мин.` : "сразу";
export const ruleReasons = (r: Pick<RuleInput, "reasons">, reasons: RequestReason[]) => r.reasons.map(id => reasonName(id, reasons));
// A check of a request in words (the rule has the conditions checked).
export function checkText(c: RuleCheck, r: RequestRule, reasons: RequestReason[]) {
 if (c.kind === "reason") return `Причина — «${ruleReasons(r, reasons).join("» или «")}»`;
 return c.kind === "life" ? lifeText(r) : c.kind === "photo" ? "Есть фото" : `Сумма не больше ${formatMoney(r.max_sum ?? 0)}`;
}
// Why RMS does not approve a pending request by itself ("" — nothing stops it but the conditions).
export const blockedTexts: Record<RuleVerdict["blocked"], string> = {
 "": "", unset: "Для товара это правило не установлено ни у него самого, ни в классификаторе — решает товаровед.", office: "По правилу товара заявку согласует офис — решает товаровед.",
 off: "Правило выключено — решает товаровед.", none: "Правил автосогласования для этого вида заявок нет — решает товаровед.", manual: "Автосогласование остановлено — решает товаровед.",
 judged: "Заявка уже проверена правилами и оставлена товароведу.",
};

export const newRule = (kind: GoodsKind, d: DiscountVariants, reasons: number[] = []): RuleInput =>
 ({ kind, enabled: true, default: false, reasons, life: "", days: null, photo: true, max_sum: null, discount: kind === "markdown" ? defaultDiscountOf(d) : null, review: true, delay: 15 });
// The rule as RMS takes it: only the fields of the input, the first rule of a kind — the default one.
export function ruleInput(r: RuleInput, rules: RequestRule[], id = 0): RuleInput {
 const first = !rules.some(x => x.kind === r.kind && x.id !== id);
 return { kind: r.kind, enabled: r.enabled, default: r.default || first, reasons: r.reasons, life: r.life, days: r.life === "days" ? r.days : null, photo: r.photo, max_sum: r.max_sum, discount: r.kind === "markdown" ? r.discount : null, review: r.review, delay: r.delay };
}
export function ruleError(r: RuleInput) {
 if (!r.reasons.length) return "Отметьте хотя бы одну причину";
 if (r.life === "days" && r.days === null) return "Укажите число дней до конца срока";
 if (r.max_sum !== null && !(r.max_sum > 0)) return "Сумма заявки — больше нуля";
 if (r.kind === "markdown" && !r.discount) return "Выберите скидку";
 return "";
}
