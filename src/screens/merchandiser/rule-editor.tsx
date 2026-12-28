"use client";

import type { ReactNode } from "react";
import { SCHEMES_SHOWN, daysLabel, ruleSteps, schemeName, type MarkdownStep, type RulePart, type ShelfLifeRule, type ShelfLifeSetup, type WriteoffRule } from "@/entities/shelf-life/model";
import { blockedTexts, defaultRule, ruleConditions, ruleDecision, ruleDelay, ruleInForce, ruleReasons, type RequestRules } from "@/entities/request-rule/model";
import type { GoodsKind } from "@/entities/markdown/model";

export const partTitles: Record<RulePart, [string, string, string]> = {
 accept: ["Приёмка", "мин. остаток срока", "var(--accent)"], task: ["В задание", "контроль магазином", "var(--sl-task)"], return: ["Возврат", "поставщику", "var(--sl-info)"],
 markdown: ["Уценка", SCHEMES_SHOWN ? "по схеме" : "до окончания срока", "var(--warn)"], writeoff: ["Списание", "после окончания срока", "var(--crit)"],
};
export const defaults: Required<ShelfLifeRule> = {
 accept: { mode: "pct", value: 70 }, task: { mode: "left", days: 14 }, return: { mode: "approve", days: 10 }, markdown: { mode: "approve", days: 7 }, writeoff: { mode: "approve", utilization: "store", result: "store", compensation: 0 },
};
export const num = (v: string, min: number, max: number) => { const n = parseInt(v.replace(/\D/g, ""), 10); return Number.isNaN(n) ? min : Math.min(max, Math.max(min, n)); };
// The shelf life the bar and the acceptance of a group are shown on (every product has its own).
export const EXAMPLE_LIFE = 60;
const stepsText = (steps: MarkdownStep[], start: number) => steps.map((s, i) => `за ${i ? s.days : start} дн. −${s.percent}%`).join(" → ");

export type SetPart = <K extends RulePart>(k: K, v: ShelfLifeRule[K] | undefined) => void;
// A part of the rules with all its options at once — the one in force is marked. name — of the radios (one drawer has one),
// life — the days the acceptance is recounted from (null — the example, told by example).
export function PartEditor({ part: k, name, rule: shown, set, setup, rules, life, exampleLife = EXAMPLE_LIFE, example }: {
 part: RulePart; name: string; rule: ShelfLifeRule; set: SetPart; setup: ShelfLifeSetup; rules: RequestRules | null; life: number | null; exampleLife?: number; example?: string;
}) {
 const ex = life ?? exampleLife, scheme0 = setup.schemes[0]?.id ?? 0;
 const numIn = (value: number | undefined, on: (n: number) => void, min = 0, max = 9999, label = "дней") => <input className="eq-inp sl-n" inputMode="numeric" aria-label={label} value={value ?? ""} onChange={e => on(num(e.target.value, min, max))} />;
 // An option of a part: the radio with its text, the fields of the option on the right.
 const opt = (field: string, value: string, current: string | undefined, text: ReactNode, pick: () => void, fields?: ReactNode) =>
  <label className={`sl-lk${current === value ? " on" : ""}`}><input type="radio" name={`${name}-${field}`} checked={current === value} onChange={pick} /><span className="sl-lkt">{text}</span>{fields && <span className="sl-lkd">{fields}</span>}</label>;
 // The rule the requests are approved by, when a part is approved automatically: the default one or one chosen here.
 const approval = (k: GoodsKind, chosen: number | undefined, pick: (id: number | undefined) => void) => {
  if (!rules) return null;
  const r = ruleInForce(k, chosen, rules.rules), first = defaultRule(k, rules.rules);
  return <div className="sl-appr"><label>Правило автосогласования <select className="eq-inp" value={chosen ?? 0} onChange={e => pick(Number(e.target.value) || undefined)}><option value={0}>по умолчанию{first ? ` — ${first.code}` : ""}</option>
   {rules.rules.filter(x => x.kind === k).map(x => <option key={x.id} value={x.id}>{x.code} · {ruleReasons(x, rules.reasons).join(", ")}</option>)}</select></label>
   {r ? <small className="dim">{!r.enabled && <span className="sl-unset">Правило выключено, заявки согласует товаровед. </span>}Причина: {ruleReasons(r, rules.reasons).join(" или ")}. Условия: {ruleConditions(r).join("; ") || "нет"}. {ruleDecision(r)}, {ruleDelay(r)}{!rules.on && " (правила пока не включены)"}</small> : <small className="sl-unset">{blockedTexts.none}</small>}</div>;
 };
 if (k === "accept") {
  const a = shown.accept, pct = a ? (a.mode === "pct" ? a.value : Math.round(Math.min(a.value, ex) / ex * 100)) : defaults.accept.value, dd = a ? (a.mode === "days" ? a.value : Math.ceil(ex * a.value / 100)) : Math.ceil(ex * defaults.accept.value / 100);
  return <><div className="sl-lnk2">
   <label className={`sl-lk${a?.mode === "pct" ? " on" : ""}`}><input type="radio" name={`${name}-acc`} aria-label="Определять в процентах" checked={a?.mode === "pct"} onChange={() => set("accept", { mode: "pct", value: pct })} />не менее {numIn(pct, n => set("accept", { mode: "pct", value: n }), 1, 100, "процентов")} %</label>
   <span className="sl-eq" aria-hidden="true">⇄</span>
   <label className={`sl-lk${a?.mode === "days" ? " on" : ""}`}><input type="radio" name={`${name}-acc`} aria-label="Определять в днях" checked={a?.mode === "days"} onChange={() => set("accept", { mode: "days", value: dd })} />{numIn(dd, n => set("accept", { mode: "days", value: n }), 1)} дн.</label></div>
   <small className="dim">Определяет {a?.mode === "days" ? "количество дней" : "процент"} (отмечено), второе поле пересчитывается {life !== null ? `от срока в ${daysLabel(life)}` : example ?? `от срока каждого товара; здесь — для примера в ${daysLabel(ex)}`}. Партию с меньшим остатком срока магазин не принимает.</small></>;
 }
 if (k === "task") {
  const t = shown.task;
  return <div className="sl-tmodes">{opt("task", "always", t?.mode, "постоянно", () => set("task", { mode: "always" }))}
   {opt("task", "left", t?.mode, "если остаточный срок менее", () => set("task", { mode: "left", days: t?.days ?? defaults.task.days }), <>{numIn(t?.mode === "left" ? t.days : defaults.task.days, n => set("task", { mode: "left", days: n }), 1)} дн.</>)}
   {opt("task", "manual", t?.mode, "по запросу — добавляет офис или магазин", () => set("task", { mode: "manual" }))}</div>;
 }
 if (k === "return") {
  const v = shown.return, d = (mode: "approve" | "auto") => v?.mode === mode ? v.days : mode === "approve" ? 10 : 30;
  return <div className="sl-tmodes">{opt("ret", "none", v?.mode, "не принимается", () => set("return", { mode: "none" }))}
   {opt("ret", "approve", v?.mode, "по согласованию с офисом", () => set("return", { mode: "approve", days: d("approve") }), <>не позднее чем за {numIn(d("approve"), n => set("return", { mode: "approve", days: n }))} дн.</>)}
   {opt("ret", "auto", v?.mode, "согласуется автоматически", () => set("return", { mode: "auto", days: d("auto") }), <>не позднее чем за {numIn(d("auto"), n => set("return", { ...(v?.mode === "auto" ? v : {}), mode: "auto", days: n }))} дн.</>)}
   {v?.mode === "auto" && approval("return", v.rule, r => set("return", { mode: "auto", days: v.days, ...(r ? { rule: r } : {}) }))}</div>;
 }
 if (k === "markdown") {
  const m = shown.markdown, d = m?.days ?? defaults.markdown.days, sc = m?.scheme || (SCHEMES_SHOWN ? scheme0 : 0);
  // A scheme chosen before is kept, though it is not shown.
  const make = (mode: "approve" | "auto", days: number | undefined, scheme = sc, r = m?.mode === "auto" ? m.rule : undefined): ShelfLifeRule["markdown"] => ({ mode, days, ...(scheme ? { scheme } : {}), ...(mode === "auto" && r ? { rule: r } : {}) });
  const sel = (mode: "approve" | "auto") => SCHEMES_SHOWN && <select className="eq-inp sl-sel" aria-label="Схема уценки" value={sc} onChange={e => set("markdown", make(mode, d, Number(e.target.value)))}>
   {!setup.schemes.some(s => s.id === sc) && <option value={0}>выберите схему</option>}{setup.schemes.map(s => <option key={s.id} value={s.id}>{schemeName(s)}</option>)}</select>;
  const field = (mode: "approve" | "auto") => <>не раньше чем за {numIn(d, n => set("markdown", make(mode, n)))} дн. {sel(mode)}</>;
  const steps = ruleSteps(m, setup.schemes);
  return <><div className="sl-tmodes">{opt("mk", "none", m?.mode, "не уценивается", () => set("markdown", { mode: "none" }))}
   {opt("mk", "approve", m?.mode, "по согласованию с офисом", () => set("markdown", make("approve", d)), field("approve"))}
   {opt("mk", "auto", m?.mode, "согласуется автоматически", () => set("markdown", make("auto", d)), field("auto"))}
   {m?.mode === "auto" && approval("markdown", m.rule, r => set("markdown", { ...make("auto", m.days, sc, 0), ...(r ? { rule: r } : {}) } as ShelfLifeRule["markdown"]))}</div>
   {m && m.mode !== "none" && steps.length > 0 && <small className="dim">В задании магазину предлагается: {stepsText(steps, m.days ?? 0)}</small>}</>;
 }
 const w = shown.writeoff, base = w ?? defaults.writeoff, mode = w && (w.mode ?? "approve");
 const judged = (m: "approve" | "auto", r?: number): WriteoffRule => ({ utilization: base.utilization, result: base.result, compensation: base.compensation, mode: m, ...(r ? { rule: r } : {}) });
 const grp = (title: string, field: string, current: string | undefined, opts: [string, ReactNode, () => void, ReactNode?][]) =>
  <div className="sl-wog"><span className="sl-wogt">{title}</span><div className="sl-tmodes">{opts.map(([v, t, pick, f]) => <span key={v} className="sl-wol">{opt(field, v, current, t, pick, f)}</span>)}</div></div>;
 return <><div className="sl-tmodes">{opt("wm", "approve", mode, "по согласованию с офисом", () => set("writeoff", judged("approve")))}{opt("wm", "auto", mode, "согласуется автоматически", () => set("writeoff", judged("auto")))}
   {mode === "auto" && approval("writeoff", w?.rule, r => set("writeoff", judged("auto", r)))}</div>
  <div className="sl-wogs">
  {grp("Утилизация", "wu", w?.utilization, [["store", "утилизирует магазин", () => set("writeoff", { ...base, utilization: "store" })], ["hand", "сдаётся на утилизацию", () => set("writeoff", { ...base, utilization: "hand" })]])}
  {grp("Финансовый результат", "wr", w?.result, [["store", "магазина", () => set("writeoff", { ...base, result: "store" })], ["office", "офиса", () => set("writeoff", { ...base, result: "office" })]])}
  {grp("Компенсация поставщика", "wc", w ? (w.compensation ? "1" : "0") : undefined, [["0", "нет", () => set("writeoff", { ...base, compensation: 0 })],
   ["1", "есть", () => set("writeoff", { ...base, compensation: base.compensation || 100 }), <>{numIn(base.compensation || 100, n => set("writeoff", { ...base, compensation: n }), 1, 100, "процентов")} %</>]])}</div></>;
}
