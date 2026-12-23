"use client";

import { useCallback, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { deleteMarkdownScheme, loadShelfLifeSetup, loadShelfLifeTasks, saveMarkdownScheme, saveShelfLifeRule, saveShelfLifeSettings } from "@/entities/shelf-life/api";
import {
 acceptText, classColors, classOf, classRange, daysLabel, effectiveRule, groupIndex, isLateTask, markdownText, returnText, ruleParts, ruleSteps, ruleWarnings, schemeName, shelfLifeTree, stepsError,
 taskState, taskStateOrder, taskStates, taskText, unsetParts, writeoffText,
 type EffectiveRule, type MarkdownScheme, type MarkdownStep, type RulePart, type ShelfLifeClass, type ShelfLifeGroup, type ShelfLifeProduct, type ShelfLifeRule, type ShelfLifeSetup, type ShelfLifeTaskRow, type ShelfLifeTasks,
} from "@/entities/shelf-life/model";
import { classifierCounts, classifierMatch } from "@/entities/classifier/model";
import { ClassifierFilter } from "@/entities/classifier/ui";
import { displayName, formatDate, plural } from "@/entities/markdown/model";
import { Drawer } from "../equipment/drawer";
import { Help } from "../equipment/equipment-ui";
import "./shelf-life.css";

type View = "items" | "groups" | "schemes" | "tasks";
const views: [View, string][] = [["items", "Товары"], ["groups", "Правила групп"], ["schemes", "Схемы уценки"], ["tasks", "Контроль заданий"]];
const SHOWN = 300;

function useToast() {
 const [toast, setToast] = useState("");
 useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 2600); return () => clearTimeout(t); }, [toast]);
 return [toast, setToast] as const;
}

// «АРМ товароведа» → «Сроки годности» (from the prototype «АРМ товароведа — сроки годности»): the shelf life of the
// producer and the rules of the network by the groups of the own product hierarchy (loaded in the administration) and the products, the schemes of the
// markdown, and how the stores do the task «Контроль сроков годности».
export function ShelfLifePage() {
 const [view, setView] = useState<View>("items");
 const [setup, setSetup] = useState<ShelfLifeSetup | null>(null);
 const [error, setError] = useState("");
 const [version, setVersion] = useState(0);
 const [toast, setToast] = useToast();
 const reload = useCallback(() => setVersion(v => v + 1), []);
 useEffect(() => {
  let alive = true;
  loadShelfLifeSetup().then(v => { if (alive) { setSetup(v); setError(""); } }).catch((e: Error) => { if (alive) setError(e.message); });
  return () => { alive = false; };
 }, [version]);
 return <div className="sl-page">
  <div className="eq-head"><div><h1>Сроки годности <Help>
   <p><b>Срок годности</b>, установленный производителем, задаётся у товара. Товар без срока в задание магазину не попадает.</p>
   <p><b>Правила сети</b> — когда принимать товар, когда включать в задание магазину, когда возвращать, уценивать и списывать — задаются по категориям, товарным группам и подгруппам своей иерархии (файл, загруженный в Администрировании → Товары). Товар попадает в группу по своему коду и берёт правило ближайшей группы выше, его можно переопределить у самого товара: <b>жирным</b> — своё значение, <span className="dim">серым</span> — из группы.</p>
   <p><b>Контроль заданий</b> — как магазины выполняют задание «Контроль сроков годности»: статус, начало и окончание, проверенные позиции, найденная просрочка и заявки.</p>
  </Help></h1><p>Правила по группам и товарам, схемы уценки, задания магазинов</p></div>
   <span className="sp" /><button type="button" className="eq-btn" onClick={reload}>Обновить</button></div>
  <div className="eq-seg sl-views" role="tablist" aria-label="Раздел">{views.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={view === k} className={view === k ? "on" : ""} onClick={() => setView(k)}>{l}
   {setup && k === "items" && <span className="num dim">{setup.products.length}</span>}{setup && k === "groups" && <span className="num dim">{setup.groups.length}</span>}{setup && k === "schemes" && <span className="num dim">{setup.schemes.length}</span>}</button>)}</div>
  {error && <p role="alert" className="eq-error">{error}</p>}
  {view === "tasks" ? <TasksView onToast={setToast} /> : !setup ? !error && <p role="status" className="eq-empty">Загрузка…</p>
   : view === "items" ? <ItemsView setup={setup} onSaved={reload} onToast={setToast} />
   : view === "groups" ? <GroupsView setup={setup} onSaved={reload} onToast={setToast} />
   : <SchemesView setup={setup} onSaved={reload} onToast={setToast} />}
  {toast && <div className="eq-toast" role="status">{toast}</div>}
 </div>;
}

// A cell of a part of the rules: own — bold with a mark, from a group — grey, nowhere — «не задано».
function RuleCell({ eff, part, text }: { eff: EffectiveRule; part: RulePart; text: string }) {
 const from = eff.from[part];
 if (!from) return <span className="dim">не задано</span>;
 return from === "own" ? <span className="sl-own">{text}<i className="sl-ovr" title="Своё значение товара" /></span> : <span className="sl-inh" title={`Из группы «${from}»`}>{text}</span>;
}
function LifeChip({ days, classes, named }: { days: number | null; classes: ShelfLifeClass[]; named?: boolean }) {
 if (days === null) return <span className="sl-nolife">не задан</span>;
 const k = classOf(days, classes);
 return <span className="sl-lc" style={{ "--c": classColors[k] ?? "var(--muted)" } as CSSProperties} title={k >= 0 ? `${classes[k].name}: ${classRange(k, classes)}` : ""}>{daysLabel(days)}{named && k >= 0 && <small>{classes[k].name}</small>}</span>;
}

function ClassBar({ setup, lives, value, onChange, onSettings }: { setup: ShelfLifeSetup; lives: (number | null)[]; value: number | "all" | "none"; onChange: (v: number | "all" | "none") => void; onSettings: () => void }) {
 const known = lives.filter((d): d is number => d !== null);
 return <div className="sl-lcbar" role="group" aria-label="Фильтр по сроку годности">
  <button type="button" className={value === "all" ? "on" : ""} onClick={() => onChange("all")}><span>все</span><b>{lives.length}</b></button>
  {setup.classes.map((c, k) => c.on && <button key={k} type="button" className={value === k ? "on" : ""} style={{ "--c": classColors[k] } as CSSProperties} title={classRange(k, setup.classes)} onClick={() => onChange(k)}><i /><span>{c.name}</span><b>{known.filter(d => classOf(d, setup.classes) === k).length}</b></button>)}
  <button type="button" className={value === "none" ? "on" : ""} onClick={() => onChange("none")}><span>без срока</span><b>{lives.length - known.length}</b></button>
  <button type="button" className="sl-gear" aria-label="Классификация по сроку годности и время задания" title="Классификация по сроку годности и время задания" onClick={onSettings}>⚙</button>
 </div>;
}

function ItemsView({ setup, onSaved, onToast }: { setup: ShelfLifeSetup; onSaved: () => void; onToast: (t: string) => void }) {
 const [query, setQuery] = useState("");
 const [node, setNode] = useState("");
 // Which rules the products have: all of them, those a part is set nowhere for (any or one), those with their own.
 const [rules, setRules] = useState<"all" | "unset" | "own" | RulePart>("all");
 const [cls, setCls] = useState<number | "all" | "none">("all");
 const [openID, setOpenID] = useState<string | null>(null);
 const [settings, setSettings] = useState(false);
 const groups = useMemo(() => groupIndex(setup.groups), [setup.groups]);
 const tree = useMemo(() => shelfLifeTree(setup.groups), [setup.groups]);
 const unset = useMemo(() => new Map(setup.products.map(p => [p.id, unsetParts(p, groups)])), [setup.products, groups]);
 const isUnset = (p: ShelfLifeProduct, part?: RulePart) => { const v = unset.get(p.id) ?? []; return part ? v.includes(part) : v.length > 0; };
 const counts = useMemo(() => classifierCounts(setup.products.map(p => p.parent_id), tree), [setup.products, tree]);
 const unsetCounts = useMemo(() => classifierCounts(setup.products.filter(p => unset.get(p.id)?.length).map(p => p.parent_id), tree), [setup.products, unset, tree]);
 const inNode = useMemo(() => classifierMatch(node, tree), [node, tree]);
 const q = query.trim().toLowerCase();
 const own = (p: ShelfLifeProduct) => Object.keys(p.rule).length > 0;
 const base = setup.products.filter(p => (!q || displayName(p.name).toLowerCase().includes(q) || p.code.toLowerCase().includes(q))
  && inNode(p.parent_id) && (rules === "all" || (rules === "own" ? own(p) : isUnset(p, rules === "unset" ? undefined : rules))));
 const list = base.filter(p => cls === "all" || cls === "none" && p.shelf_life === null || typeof cls === "number" && p.shelf_life !== null && classOf(p.shelf_life, setup.classes) === cls);
 const open = openID ? setup.products.find(p => p.id === openID) ?? null : null;
 const partCounts = ruleParts.map(k => [k, setup.products.filter(p => isUnset(p, k)).length] as const).filter(v => v[1] > 0);
 return <>
  <div className="eq-toolbar">
   <ClassifierFilter index={tree} counts={counts} warn={unsetCounts} warnTitle="Товаров, у которых установлены не все правила" value={node} onChange={setNode} />
   <input type="search" className="eq-inp eq-search" placeholder="Найти товар: название или код" aria-label="Найти товар" value={query} onChange={e => setQuery(e.target.value)} />
   <select className="eq-inp" aria-label="Правила" value={rules} onChange={e => setRules(e.target.value as typeof rules)}><option value="all">Все правила</option><option value="unset">Не установлено · {setup.products.filter(p => isUnset(p)).length}</option>
    {partCounts.map(([k, n]) => <option key={k} value={k}>{"\u00a0\u00a0\u00a0"}не установлено: {partTitles[k][0].toLowerCase()} · {n}</option>)}<option value="own">Свои правила у товара · {setup.products.filter(own).length}</option></select>
  </div>
  <ClassBar setup={setup} lives={base.map(p => p.shelf_life)} value={cls} onChange={setCls} onSettings={() => setSettings(true)} />
  <div className="eq-card"><div className="eq-tw"><table className="eq-t sl-t">
   <thead><tr><th>Товар</th><th>Срок годности<small>производителя</small></th><th>Приёмка<small>мин. остаток срока</small></th><th>В задание<small>магазину</small></th><th>Возврат<small>не позднее до окончания</small></th><th>Уценка<small>схема</small></th><th>Списание</th></tr></thead>
   <tbody>{list.slice(0, SHOWN).map(p => { const eff = effectiveRule(p.rule, p.parent_id, groups);
    return <tr key={p.id} className={`row${openID === p.id ? " selrow" : ""}`} tabIndex={0} onClick={() => setOpenID(p.id)} onKeyDown={e => { if (e.key === "Enter") setOpenID(p.id); }}>
     <td className="nm sl-wrap"><b>{displayName(p.name)}</b><small><span className="num">{p.code}</span>{p.storage_group && ` · ${p.storage_group}`}{p.parent_id && groups.get(p.parent_id) ? ` · ${groups.get(p.parent_id)!.name}` : ""}</small></td>
     <td><LifeChip days={p.shelf_life} classes={setup.classes} named /></td>
     <td><RuleCell eff={eff} part="accept" text={acceptText(eff.rule.accept, p.shelf_life)} /></td>
     <td><RuleCell eff={eff} part="task" text={taskText(eff.rule.task)} /></td>
     <td className="sl-wrap"><RuleCell eff={eff} part="return" text={returnText(eff.rule.return)} /></td>
     <td className="sl-wrap"><RuleCell eff={eff} part="markdown" text={markdownText(eff.rule.markdown, setup.schemes)} /></td>
     <td className="sl-wrap"><RuleCell eff={eff} part="writeoff" text={writeoffText(eff.rule.writeoff)} /></td>
    </tr>; })}</tbody>
  </table>
  {!list.length ? <p className="eq-empty">Ничего не найдено</p> : list.length > SHOWN && <p className="eq-empty">Показаны первые {SHOWN} из {list.length} — уточните поиск или выберите группу в классификаторе</p>}</div></div>
  {open && <RuleDrawer key={open.id} kind="products" id={open.id} title={displayName(open.name)} sub={[open.code, open.storage_group].filter(Boolean).join(" · ")} life={open.shelf_life} own={open.rule} parent={open.parent_id} setup={setup} groups={groups}
   onClose={() => setOpenID(null)} onSaved={() => { setOpenID(null); onSaved(); onToast("Правила товара сохранены"); }} />}
  {settings && <SettingsDrawer setup={setup} onClose={() => setSettings(false)} onSaved={() => { setSettings(false); onSaved(); onToast("Настройки сохранены"); }} />}
 </>;
}

function GroupsView({ setup, onSaved, onToast }: { setup: ShelfLifeSetup; onSaved: () => void; onToast: (t: string) => void }) {
 const [query, setQuery] = useState("");
 const [openID, setOpenID] = useState<string | null>(null);
 const groups = useMemo(() => groupIndex(setup.groups), [setup.groups]);
 // The tree in order: every group after its parent, the siblings by name.
 const rows = useMemo(() => {
  const children = new Map<string, ShelfLifeGroup[]>();
  for (const g of setup.groups) { const p = g.parent_id && groups.has(g.parent_id) ? g.parent_id : ""; children.set(p, [...(children.get(p) ?? []), g]); }
  const out: { g: ShelfLifeGroup; depth: number }[] = [], seen = new Set<string>();
  const walk = (p: string, depth: number) => { for (const g of [...(children.get(p) ?? [])].sort((a, b) => a.name.localeCompare(b.name, "ru", { numeric: true }))) { if (seen.has(g.id)) continue; seen.add(g.id); out.push({ g, depth }); walk(g.id, depth + 1); } };
  walk("", 0);
  return out;
 }, [setup.groups, groups]);
 const counts = useMemo(() => { const m = new Map<string, number>(); for (const p of setup.products) if (p.parent_id) m.set(p.parent_id, (m.get(p.parent_id) ?? 0) + 1); return m; }, [setup.products]);
 const q = query.trim().toLowerCase();
 const list = rows.filter(({ g }) => !q || g.name.toLowerCase().includes(q));
 const open = openID ? groups.get(openID) ?? null : null;
 return <>
  <div className="eq-toolbar"><input type="search" className="eq-inp eq-search" placeholder="Найти группу" aria-label="Найти группу" value={query} onChange={e => setQuery(e.target.value)} />
   <span className="dim small">Правило группы действует на все товары под ней, пока у подгруппы или товара нет своего</span></div>
  <div className="eq-card"><div className="eq-tw"><table className="eq-t sl-t">
   <thead><tr><th>Группа</th><th>Приёмка</th><th>В задание</th><th>Возврат</th><th>Уценка</th><th>Списание</th></tr></thead>
   <tbody>{list.map(({ g, depth }) => { const eff = effectiveRule(g.rule, g.parent_id, groups), n = counts.get(g.id) ?? 0;
    return <tr key={g.id} className={`row${openID === g.id ? " selrow" : ""}`} tabIndex={0} onClick={() => setOpenID(g.id)} onKeyDown={e => { if (e.key === "Enter") setOpenID(g.id); }}>
     <td className="nm sl-wrap"><b style={{ paddingLeft: q ? 0 : depth * 18 }} className={depth ? "" : "sl-root"}>{g.name}{Object.keys(g.rule).length > 0 && <i className="sl-ovr" title="Свои правила" />}</b><small style={{ paddingLeft: q ? 0 : depth * 18 }}>{n ? `${n} ${plural(n, "товар", "товара", "товаров")}` : "без товаров напрямую"}</small></td>
     <td><RuleCell eff={eff} part="accept" text={acceptText(eff.rule.accept, null)} /></td>
     <td><RuleCell eff={eff} part="task" text={taskText(eff.rule.task)} /></td>
     <td className="sl-wrap"><RuleCell eff={eff} part="return" text={returnText(eff.rule.return)} /></td>
     <td className="sl-wrap"><RuleCell eff={eff} part="markdown" text={markdownText(eff.rule.markdown, setup.schemes)} /></td>
     <td className="sl-wrap"><RuleCell eff={eff} part="writeoff" text={writeoffText(eff.rule.writeoff)} /></td>
    </tr>; })}</tbody>
  </table>{!list.length && <p className="eq-empty">{setup.groups.length ? "Ничего не найдено" : "Своя иерархия не загружена: загрузите файл в Администрировании → Товары"}</p>}</div></div>
  {open && <RuleDrawer key={open.id} kind="groups" id={open.id} title={`Группа «${open.name}»`} sub={`${counts.get(open.id) ?? 0} ${plural(counts.get(open.id) ?? 0, "товар", "товара", "товаров")} напрямую`} life={null} own={open.rule} parent={open.parent_id} setup={setup} groups={groups}
   onClose={() => setOpenID(null)} onSaved={() => { setOpenID(null); onSaved(); onToast("Правила группы сохранены"); }} />}
 </>;
}

const partTitles: Record<RulePart, [string, string, string]> = {
 accept: ["Приёмка", "мин. остаток срока", "var(--accent)"], task: ["В задание", "контроль магазином", "var(--sl-task)"], return: ["Возврат", "поставщику", "var(--sl-info)"],
 markdown: ["Уценка", "по схеме", "var(--warn)"], writeoff: ["Списание", "по окончании срока", "var(--crit)"],
};
const defaults: Required<ShelfLifeRule> = {
 accept: { mode: "pct", value: 70 }, task: { mode: "left", days: 14 }, return: { mode: "approve", days: 10 }, markdown: { mode: "approve", scheme: 0, days: 7 }, writeoff: { utilization: "store", result: "store", compensation: 0 },
};
const num = (v: string, min: number, max: number) => { const n = parseInt(v.replace(/\D/g, ""), 10); return Number.isNaN(n) ? min : Math.min(max, Math.max(min, n)); };
// The shelf life the bar and the acceptance of a group are shown on (every product has its own).
const EXAMPLE_LIFE = 60;

// The rules of a group or a product (as in the prototype): every part with all its options at once — the one in force
// is marked; a part changed here becomes its own («своё»), the rest are as in the group above.
function RuleDrawer({ kind, id, title, sub, life, own, parent, setup, groups, onClose, onSaved }: {
 kind: "groups" | "products"; id: string; title: string; sub: string; life: number | null; own: ShelfLifeRule; parent: string | null; setup: ShelfLifeSetup; groups: Map<string, ShelfLifeGroup>; onClose: () => void; onSaved: () => void;
}) {
 const [rule, setRule] = useState<ShelfLifeRule>(own);
 const [days, setDays] = useState(life === null ? "" : String(life));
 const [busy, setBusy] = useState(false);
 const [error, setError] = useState("");
 const above = useMemo(() => effectiveRule({}, parent, groups), [parent, groups]);
 const eff = effectiveRule(rule, parent, groups), shown = eff.rule;
 const lifeN = days ? num(days, 1, 9999) : null, ex = lifeN ?? EXAMPLE_LIFE;
 const set = <K extends RulePart>(k: K, v: ShelfLifeRule[K] | undefined) => setRule(r => { const n = { ...r }; if (v === undefined) delete n[k]; else n[k] = v; return n; });
 const scheme0 = setup.schemes[0]?.id ?? 0;
 const warnings = ruleWarnings(shown, lifeN);
 const invalid = rule.markdown && rule.markdown.mode !== "none" && !setup.schemes.some(s => s.id === rule.markdown!.scheme);
 async function save(clear = false) {
  setBusy(true); setError("");
  try { await saveShelfLifeRule(kind, id, clear ? { shelf_life: kind === "products" ? lifeN : null, rule: {} } : { shelf_life: kind === "products" ? lifeN : null, rule }); onSaved(); }
  catch (e) { setError((e as Error).message); setBusy(false); }
 }
 const numIn = (value: number | undefined, on: (n: number) => void, min = 0, max = 9999, label = "дней") => <input className="eq-inp sl-n" inputMode="numeric" aria-label={label} value={value ?? ""} onChange={e => on(num(e.target.value, min, max))} />;
 // An option of a part: the radio with its text, the fields of the option on the right.
 const opt = (name: string, value: string, current: string | undefined, text: ReactNode, pick: () => void, fields?: ReactNode) =>
  <label className={`sl-lk${current === value ? " on" : ""}`}><input type="radio" name={`${id}-${name}`} checked={current === value} onChange={pick} /><span className="sl-lkt">{text}</span>{fields && <span className="sl-lkd">{fields}</span>}</label>;
 function editor(k: RulePart) {
  if (k === "accept") {
   const a = shown.accept, pct = a ? (a.mode === "pct" ? a.value : Math.round(Math.min(a.value, ex) / ex * 100)) : defaults.accept.value, dd = a ? (a.mode === "days" ? a.value : Math.ceil(ex * a.value / 100)) : Math.ceil(ex * defaults.accept.value / 100);
   return <><div className="sl-lnk2">
    <label className={`sl-lk${a?.mode === "pct" ? " on" : ""}`}><input type="radio" name={`${id}-acc`} aria-label="Определять в процентах" checked={a?.mode === "pct"} onChange={() => set("accept", { mode: "pct", value: pct })} />не менее {numIn(pct, n => set("accept", { mode: "pct", value: n }), 1, 100, "процентов")} %</label>
    <span className="sl-eq" aria-hidden="true">⇄</span>
    <label className={`sl-lk${a?.mode === "days" ? " on" : ""}`}><input type="radio" name={`${id}-acc`} aria-label="Определять в днях" checked={a?.mode === "days"} onChange={() => set("accept", { mode: "days", value: dd })} />{numIn(dd, n => set("accept", { mode: "days", value: n }), 1)} дн.</label></div>
    <small className="dim">Определяет {a?.mode === "days" ? "количество дней" : "процент"} (отмечено), второе поле пересчитывается {lifeN !== null ? `от срока ${lifeN} дн.` : kind === "groups" ? `от срока каждого товара; здесь — для примера в ${EXAMPLE_LIFE} дн.` : `для примера от ${EXAMPLE_LIFE} дн. — срок товара не задан`}. Партию с меньшим остатком срока магазин не принимает.</small></>;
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
    {opt("ret", "auto", v?.mode, "согласуется автоматически", () => set("return", { mode: "auto", days: d("auto") }), <>не позднее чем за {numIn(d("auto"), n => set("return", { mode: "auto", days: n }))} дн.</>)}</div>;
  }
  if (k === "markdown") {
   const m = shown.markdown, d = m?.days ?? defaults.markdown.days, sc = m?.scheme || scheme0;
   const sel = (mode: "approve" | "auto") => <select className="eq-inp sl-sel" aria-label="Схема уценки" value={m?.mode === mode ? m.scheme ?? 0 : sc} onChange={e => set("markdown", { mode, days: d, scheme: Number(e.target.value) })}>
    {!setup.schemes.some(s => s.id === (m?.mode === mode ? m.scheme : sc)) && <option value={0}>выберите схему</option>}{setup.schemes.map(s => <option key={s.id} value={s.id}>{schemeName(s)}</option>)}</select>;
   const field = (mode: "approve" | "auto") => <>за {numIn(m?.mode === mode ? m.days : d, n => set("markdown", { mode, days: n, scheme: m?.mode === mode ? m.scheme : sc }))} дн. {sel(mode)}</>;
   return <><div className="sl-tmodes">{opt("mk", "none", m?.mode, "не уценивается", () => set("markdown", { mode: "none" }))}
    {opt("mk", "approve", m?.mode, "по согласованию с офисом", () => set("markdown", { mode: "approve", days: d, scheme: sc }), field("approve"))}
    {opt("mk", "auto", m?.mode, "согласуется автоматически", () => set("markdown", { mode: "auto", days: d, scheme: sc }), field("auto"))}</div>
    {m && m.mode !== "none" && <small className="dim">{stepsText(ruleSteps(m, setup.schemes), m.days ?? 0)}</small>}</>;
  }
  const w = shown.writeoff, base = w ?? defaults.writeoff;
  const grp = (title: string, name: string, current: string | undefined, opts: [string, ReactNode, () => void, ReactNode?][]) =>
   <div className="sl-wog"><span className="sl-wogt">{title}</span><div className="sl-tmodes">{opts.map(([v, t, pick, f]) => <span key={v} className="sl-wol">{opt(name, v, current, t, pick, f)}</span>)}</div></div>;
  return <div className="sl-wogs">
   {grp("Утилизация", "wu", w?.utilization, [["store", "утилизирует магазин", () => set("writeoff", { ...base, utilization: "store" })], ["hand", "сдаётся на утилизацию", () => set("writeoff", { ...base, utilization: "hand" })]])}
   {grp("Финансовый результат", "wr", w?.result, [["store", "магазина", () => set("writeoff", { ...base, result: "store" })], ["office", "офиса", () => set("writeoff", { ...base, result: "office" })]])}
   {grp("Компенсация поставщика", "wc", w ? (w.compensation ? "1" : "0") : undefined, [["0", "нет", () => set("writeoff", { ...base, compensation: 0 })],
    ["1", "есть", () => set("writeoff", { ...base, compensation: base.compensation || 100 }), <>{numIn(base.compensation || 100, n => set("writeoff", { ...base, compensation: n }), 1, 100, "процентов")} %</>]])}</div>;
 }
 // Where a part comes from: own (can be given back to the group), from a group above, or nowhere.
 const tag = (k: RulePart) => {
  const from = eff.from[k];
  if (from === "own") return <span className="sl-tag own">{kind === "groups" ? "задано здесь" : "своё"}<button type="button" title={above.from[k] ? `Вернуть как в группе «${above.from[k]}»` : "Убрать — правило не задано"} aria-label="Вернуть как в группе" onClick={() => set(k, undefined)}>↺</button></span>;
  return from ? <span className="sl-tag" title={`Из группы «${from}»`}>{kind === "groups" ? `как в «${from}»` : "как в группе"}</span> : <span className="sl-tag none">{k === "task" ? "не задано — в задание не попадает" : "не задано"}</span>;
 };
 return <Drawer title={title} label={title} busy={busy} onClose={onClose} head={<div className="sl-dsub">{sub}</div>}
  footer={<>{Object.keys(own).length > 0 && <button type="button" className="eq-btn danger" disabled={busy} onClick={() => void save(true)}>{kind === "groups" ? "Сбросить правила группы" : "Вернуть правила группы"}</button>}
   <span className="sp" /><button type="button" className="eq-btn" disabled={busy} onClick={onClose}>Отмена</button>
   <button type="button" className="eq-btn pri" disabled={busy || Boolean(invalid)} onClick={() => void save()}>{busy ? "Сохранение…" : kind === "groups" ? "Сохранить для группы" : "Сохранить"}</button></>}>
  <div className="eq-db-form sl-card">
   <div className="sl-kv"><span>Срок годности</span>{kind === "products"
    ? <span className="sl-kvv"><input className="eq-inp sl-n" inputMode="numeric" aria-label="Срок годности, дней" placeholder="—" value={days} onChange={e => { const v = e.target.value.replace(/\D/g, "").slice(0, 4); setDays(v === "0" ? "" : v); }} /> дн.
     {lifeN !== null && <LifeChip days={lifeN} classes={setup.classes} named />}<span className="dim">{lifeN !== null ? "— установлен производителем" : "не задан — без срока товар в задание не попадает"}</span></span>
    : <span className="dim">у каждого товара свой — шкала для примера на <b>{EXAMPLE_LIFE} днях</b></span>}</div>
   {(kind === "groups" || lifeN !== null) && <LifeBar life={ex} rule={shown} schemes={setup.schemes} />}
   <div className="eq-sec"><span className="eq-sec-t">{kind === "groups" ? "Правила группы" : "Правила"}</span>
    <div className="sl-rrows">{ruleParts.map(k => { const [t, s, c] = partTitles[k];
     return <div key={k} className="sl-rrow" style={{ "--c": c } as CSSProperties}><div className="sl-rt"><b>{t}</b><small>{s}</small></div><div className="sl-rb">{editor(k)}</div><div className="sl-rtag">{tag(k)}</div></div>; })}</div>
    {warnings.length > 0 && <div className="sl-note w">{warnings.map(w => <div key={w}>• {w}</div>)}</div>}
    {invalid && <p className="eq-error">Выберите схему уценки</p>}
   </div>
   {error && <p role="alert" className="eq-error">{error}</p>}
  </div>
 </Drawer>;
}
const stepsText = (steps: MarkdownStep[], start: number) => steps.map((s, i) => `за ${i ? s.days : start} дн. −${s.percent}%`).join(" → ");

// The life of a batch from the production to the expiry (as in the prototype): the sale at the full price and the steps
// of the markdown on the bar; under it the days the acceptance and the return end and the task starts — each label on a
// line of its own when it would run into another; what has no day on the bar (impossible, or from the first day) is said
// in the legend.
type LifeMark = { at: number; color: string; top: string; bottom: string; solid?: boolean };
const LABEL_WIDTH = 20; // the width of a label, % of the bar
function LifeBar({ life, rule, schemes }: { life: number; rule: ShelfLifeRule; schemes: MarkdownScheme[] }) {
 const m = rule.markdown && rule.markdown.mode !== "none" ? rule.markdown : null, steps = m ? ruleSteps(m, schemes) : [];
 const marks = steps.map((s, i) => ({ d: Math.min(life, i ? s.days ?? 0 : m!.days ?? 0), p: s.percent })).filter((s, i, a) => i === 0 || s.d < a[0].d);
 const colors = ["var(--warn)", "var(--sl-promo)", "var(--crit)", "var(--crit)"], sale = life - (marks[0]?.d ?? 0);
 const zones: [number, string, string][] = [[sale, "var(--good)", "продажа"], ...marks.map((s, i) => [s.d - (marks[i + 1]?.d ?? 0), colors[i], `−${s.p}%`] as [number, string, string])];
 const legend: [string, string][] = [];
 if (sale > 0) legend.push(["var(--good)", `продажа по полной цене · ${daysLabel(sale)}`]);
 marks.forEach((s, i) => legend.push([colors[i], `уценка −${s.p}% · ${daysLabel(s.d - (marks[i + 1]?.d ?? 0))}`]));
 if (!marks.length) legend.push(["var(--muted)", "без уценки"]);
 legend.push(["var(--crit)", "списание — по окончании срока"]);
 const list: LifeMark[] = [{ at: 0, color: "var(--text)", top: "дата", bottom: "производства", solid: true }];
 if (rule.accept) {
  const need = Math.min(life, rule.accept.mode === "pct" ? Math.ceil(life * rule.accept.value / 100) : rule.accept.value), acc = life - need;
  if (acc > 0) list.push({ at: acc, color: "var(--accent)", top: "приёмка до", bottom: `${acc}-го дня` });
  else legend.push(["var(--accent)", "приёмка — только в день производства"]);
 }
 if (rule.return && rule.return.mode !== "none") {
  const before = rule.return.days ?? 0, ret = life - before;
  if (ret > 0) list.push({ at: ret, color: "var(--sl-info)", top: "возврат до", bottom: `${ret}-го дня` });
  else legend.push(["var(--sl-info)", ret === 0 ? "возврат — только в день производства" : `возврат невозможен — срок короче ${before} дн.`]);
 }
 if (rule.task?.mode === "left") {
  const task = life - (rule.task.days ?? 0);
  if (task > 0) list.push({ at: task, color: "var(--sl-task)", top: "в задание с", bottom: `${task}-го дня` });
  else legend.push(["var(--sl-task)", "в задание — сразу после поступления"]);
 }
 if (rule.task?.mode === "always") legend.push(["var(--sl-task)", "в задание — постоянно"]);
 if (rule.task?.mode === "manual") legend.push(["var(--sl-task)", "в задание — по запросу"]);
 // A label goes right of its line, near the end of the bar — left of it; a label running into one on a line goes lower.
 const placed: { m: LifeMark; p: number; right: boolean; lane: number }[] = [];
 for (const mk of [...list].sort((a, b) => a.at - b.at)) {
  const p = Math.max(0, Math.min(100, mk.at / life * 100)), right = p > 100 - LABEL_WIDTH, from = right ? p - LABEL_WIDTH : p, to = right ? p : p + LABEL_WIDTH;
  let lane = 0;
  while (placed.some(o => o.lane === lane && (o.right ? o.p - LABEL_WIDTH : o.p) < to && (o.right ? o.p : o.p + LABEL_WIDTH) > from)) lane++;
  placed.push({ m: mk, p, right, lane });
 }
 const lanes = Math.max(0, ...placed.map(o => o.lane)) + 1;
 return <div className="sl-lc">
  <div className="sl-lct">{zones.filter(z => z[0] > 0).map((z, i) => <i key={i} style={{ width: `${z[0] / life * 100}%`, background: z[1] }} title={z[2]}>{z[0] / life > .12 ? z[2] : ""}</i>)}</div>
  <div className="sl-lcx" style={{ height: lanes * 30 }}>{placed.map(o => <div key={o.m.top} className={`sl-lcm${o.right ? " right" : ""}${o.m.solid ? " solid" : ""}`} style={{ left: `${o.p}%`, height: (o.lane + 1) * 30 + 6, color: o.m.color }}>
   <span>{o.m.top}<b>{o.m.bottom}</b></span></div>)}</div>
  <div className="sl-lcl">{legend.map(([c, t]) => <span key={t} style={{ "--c": c } as CSSProperties}>{t}</span>)}</div>
 </div>;
}

function SchemesView({ setup, onSaved, onToast }: { setup: ShelfLifeSetup; onSaved: () => void; onToast: (t: string) => void }) {
 const [open, setOpen] = useState<MarkdownScheme | null>(null);
 const groups = useMemo(() => groupIndex(setup.groups), [setup.groups]);
 const use = (id: number) => ({ g: setup.groups.filter(g => g.rule.markdown?.scheme === id).length, p: setup.products.filter(p => p.rule.markdown?.scheme === id).length,
  all: setup.products.filter(p => effectiveRule(p.rule, p.parent_id, groups).rule.markdown?.scheme === id).length });
 return <>
  <div className="eq-toolbar"><span className="dim small">Когда начинать уценку — задаётся в правиле группы или товара; следующие шаги — за сколько дней до окончания срока</span><span className="sp" /><button type="button" className="eq-btn pri" onClick={() => setOpen({ id: 0, steps: [{ percent: 20 }] })}>+ Новая схема</button></div>
  <div className="eq-card"><div className="eq-tw"><table className="eq-t sl-t">
   <thead><tr><th>Схема</th><th>Шаги</th><th className="r">Групп</th><th className="r">Товаров<small>своё правило</small></th><th className="r">Действует<small>на товары</small></th></tr></thead>
   <tbody>{setup.schemes.map(s => { const u = use(s.id);
    return <tr key={s.id} className="row" tabIndex={0} onClick={() => setOpen(s)} onKeyDown={e => { if (e.key === "Enter") setOpen(s); }}>
     <td className="nm"><b className="num">{schemeName(s)}</b><small>{s.steps.length} {plural(s.steps.length, "шаг", "шага", "шагов")}</small></td>
     <td className="sl-wrap"><div className="sl-steps">{s.steps.map((st, i) => <span key={i} className="sl-stp" style={{ "--c": ["var(--warn)", "#c2410c", "var(--crit)", "var(--crit)"][i] } as CSSProperties}>{i ? `за ${st.days} дн.` : "с начала уценки"} <b>−{st.percent}%</b></span>)}</div></td>
     <td className="r num">{u.g}</td><td className="r num">{u.p}</td><td className="r num">{u.all}</td></tr>; })}</tbody>
  </table>{!setup.schemes.length && <p className="eq-empty">Схем нет</p>}</div></div>
  {open && <SchemeDrawer key={open.id} scheme={open} used={open.id ? use(open.id).g + use(open.id).p : 0} onClose={() => setOpen(null)} onSaved={text => { setOpen(null); onSaved(); onToast(text); }} />}
 </>;
}

function SchemeDrawer({ scheme, used, onClose, onSaved }: { scheme: MarkdownScheme; used: number; onClose: () => void; onSaved: (text: string) => void }) {
 const [steps, setSteps] = useState<MarkdownStep[]>(scheme.steps);
 const [busy, setBusy] = useState(false);
 const [error, setError] = useState("");
 const problem = stepsError(steps);
 const patch = (i: number, v: Partial<MarkdownStep>) => setSteps(s => s.map((x, k) => k === i ? { ...x, ...v } : x));
 async function run(fn: () => Promise<unknown>, text: string) { setBusy(true); setError(""); try { await fn(); onSaved(text); } catch (e) { setError((e as Error).message); setBusy(false); } }
 return <Drawer title={scheme.id ? `Схема ${schemeName(scheme)}` : "Новая схема уценки"} label="Схема уценки" busy={busy} onClose={onClose}
  footer={<>{scheme.id > 0 && <button type="button" className="eq-btn danger" disabled={busy || used > 0} title={used ? "Схема используется в правилах — сначала замените её там" : ""} onClick={() => void run(() => deleteMarkdownScheme(scheme.id), "Схема удалена")}>Удалить</button>}
   <span className="sp" /><button type="button" className="eq-btn" disabled={busy} onClick={onClose}>Отмена</button>
   <button type="button" className="eq-btn pri" disabled={busy || Boolean(problem)} onClick={() => void run(() => saveMarkdownScheme({ id: scheme.id, steps }), "Схема сохранена")}>{busy ? "Сохранение…" : "Сохранить"}</button></>}>
  <div className="eq-db-form">
   <p className="dim small">Название схемы — проценты её шагов. Первый шаг действует с начала уценки (срок задаётся в правиле), следующие — за указанное число дней до окончания срока.</p>
   {steps.map((s, i) => <div key={i} className="sl-srow"><b>{i + 1}.</b>
    {i ? <label className="eq-fl"><span>за дней до окончания</span><input className="eq-inp sl-n" inputMode="numeric" value={s.days ?? ""} onChange={e => patch(i, { days: num(e.target.value, 0, 9999) })} /></label> : <span className="dim small sl-first">с начала уценки</span>}
    <label className="eq-fl"><span>скидка, %</span><input className="eq-inp sl-n" inputMode="numeric" value={s.percent} onChange={e => patch(i, { percent: num(e.target.value, 1, 99) })} /></label>
    {i > 0 && <button type="button" className="eq-btn ghost" aria-label="Убрать шаг" onClick={() => setSteps(v => v.filter((_, k) => k !== i))}>✕</button>}</div>)}
   {steps.length < 4 && <button type="button" className="eq-btn" onClick={() => setSteps(v => [...v, { days: Math.max(0, (v.at(-1)?.days ?? 10) - 3), percent: Math.min(99, (v.at(-1)?.percent ?? 20) + 10) }])}>+ Шаг</button>}
   {problem ? <p className="eq-error">{problem}</p> : <p className="sl-note">Схема: <b>{schemeName({ steps })}</b></p>}
   {used > 0 && <p className="dim small">Используется в правилах: {used}. Изменения применятся ко всем товарам с этой схемой.</p>}
   {error && <p role="alert" className="eq-error">{error}</p>}
  </div>
 </Drawer>;
}

// The classes of the shelf life (five, the last without days) and the time the store task is due by.
function SettingsDrawer({ setup, onClose, onSaved }: { setup: ShelfLifeSetup; onClose: () => void; onSaved: () => void }) {
 const [classes, setClasses] = useState<ShelfLifeClass[]>(setup.classes);
 const [due, setDue] = useState(setup.task_due);
 const [busy, setBusy] = useState(false);
 const [error, setError] = useState("");
 const patch = (i: number, v: Partial<ShelfLifeClass>) => setClasses(c => c.map((x, k) => k === i ? { ...x, ...v } : x));
 const problem = classes.some(c => !c.name.trim()) ? "У каждой категории должно быть название" : classes.some((c, i) => i < 4 && (!c.days || i > 0 && c.days <= (classes[i - 1].days ?? 0))) ? "Границы должны расти" : !classes.some(c => c.on) ? "Нужна хотя бы одна категория" : !/^\d\d:\d\d$/.test(due) ? "Укажите время" : "";
 async function save() { setBusy(true); setError(""); try { await saveShelfLifeSettings({ classes, task_due: due }); onSaved(); } catch (e) { setError((e as Error).message); setBusy(false); } }
 return <Drawer title="Классификация по сроку годности" label="Классификация по сроку годности" busy={busy} onClose={onClose}
  footer={<><span className="sp" /><button type="button" className="eq-btn" disabled={busy} onClick={onClose}>Отмена</button><button type="button" className="eq-btn pri" disabled={busy || Boolean(problem)} onClick={() => void save()}>{busy ? "Сохранение…" : "Сохранить"}</button></>}>
  <div className="eq-db-form">
   <p className="dim small">Категории по сроку годности производителя — для фильтров и отчётов. Неиспользуемая категория отдаёт свой диапазон следующей.</p>
   {classes.map((c, i) => <div key={i} className="sl-crow" style={{ "--c": classColors[i] } as CSSProperties}><i />
    <input className="eq-inp" aria-label="Название" maxLength={40} value={c.name} onChange={e => patch(i, { name: e.target.value })} />
    {i < 4 ? <label className="eq-fl sl-inl"><span>до, дн.</span><input className="eq-inp sl-n" inputMode="numeric" value={c.days ?? ""} onChange={e => patch(i, { days: num(e.target.value, 1, 9999) })} /></label> : <span className="dim small">остальные</span>}
    <label className="sl-here"><input type="checkbox" checked={c.on} onChange={e => patch(i, { on: e.target.checked })} />используется</label>
    <small className="dim">{classRange(i, classes)}</small></div>)}
   <label className="eq-fl"><span>Задание магазина нужно выполнить до</span><input className="eq-inp sl-time" type="time" value={due} onChange={e => setDue(e.target.value)} /></label>
   {problem && <p className="eq-error">{problem}</p>}
   {error && <p role="alert" className="eq-error">{error}</p>}
  </div>
 </Drawer>;
}

const periods: [number, string][] = [[0, "Сегодня"], [6, "Неделя"], [29, "Месяц"]];

// «Контроль заданий»: the last task of every store with its status and results; a store opens its tasks of the period.
function TasksView({ onToast }: { onToast: (t: string) => void }) {
 const [days, setDays] = useState(6);
 const [data, setData] = useState<ShelfLifeTasks | null>(null);
 const [error, setError] = useState("");
 const [query, setQuery] = useState("");
 const [openStore, setOpenStore] = useState<string | null>(null);
 useEffect(() => {
  let alive = true;
  loadShelfLifeTasks(days).then(v => { if (alive) { setData(v); setError(""); } }).catch((e: Error) => { if (alive) { setError(e.message); onToast(e.message); } });
  return () => { alive = false; };
 }, [days, onToast]);
 const tasks = useMemo(() => data?.tasks ?? [], [data]);
 const today = data?.today ?? "", due = data?.task_due ?? "12:00";
 const last = useMemo(() => { const m = new Map<string, ShelfLifeTaskRow>(); for (const t of tasks) if (!m.has(t.store_id)) m.set(t.store_id, t); return [...m.values()]; }, [tasks]);
 const q = query.trim().toLowerCase();
 const rows = last.filter(t => !q || `${t.store_code} ${t.store_name}`.toLowerCase().includes(q)).sort((a, b) => taskStateOrder[taskState(a, today)] - taskStateOrder[taskState(b, today)] || a.store_name.localeCompare(b.store_name, "ru"));
 const sum = (k: "items" | "checked" | "expired" | "return" | "markdown" | "writeoff") => tasks.reduce((s, t) => s + t[k], 0);
 const done = tasks.filter(t => t.status === "completed"), ontime = done.filter(t => !isLateTask(t, due));
 const open = openStore ? tasks.filter(t => t.store_id === openStore) : [];
 return <>
  <div className="eq-toolbar"><div className="eq-seg" role="radiogroup" aria-label="Период">{periods.map(([d, l]) => <button key={d} type="button" role="radio" aria-checked={days === d} className={days === d ? "on" : ""} onClick={() => setDays(d)}>{l}</button>)}</div>
   <input type="search" className="eq-inp eq-search" placeholder="Найти магазин" aria-label="Найти магазин" value={query} onChange={e => setQuery(e.target.value)} /></div>
  {error && <p role="alert" className="eq-error">{error}</p>}
  {data && <div className="eq-tiles">
   <div className={`eq-tile${done.length < tasks.length ? " w" : ""}`}><span className="l">Заданий выполнено</span><span className="v">{done.length} / {tasks.length}</span><span className="s">в срок до {due} — {ontime.length}{tasks.length ? ` (${Math.round(ontime.length / tasks.length * 100)}%)` : ""}</span></div>
   <div className="eq-tile"><span className="l">Позиций проверено</span><span className="v">{sum("checked")}</span><span className="s">из {sum("items")} в заданиях</span></div>
   <div className={`eq-tile${sum("expired") ? " c" : ""}`}><span className="l">Просрочка на полке</span><span className="v">{sum("expired")}</span><span className="s">дат с истёкшим сроком</span></div>
   <div className="eq-tile"><span className="l">Заявки из заданий</span><span className="v">{sum("return") + sum("markdown") + sum("writeoff")}</span><span className="s">возврат {sum("return")} · уценка {sum("markdown")} · списание {sum("writeoff")}</span></div>
  </div>}
  <div className="eq-card"><div className="eq-tw"><table className="eq-t sl-t">
   <thead><tr><th>Магазин</th><th>Последнее задание</th><th>Статус</th><th className="r">Начало</th><th className="r">Окончание</th><th className="r">Проверено</th><th className="r">Просрочка</th><th className="r">К возврату</th><th className="r">На уценку</th><th className="r">К списанию</th></tr></thead>
   <tbody>{rows.map(t => <tr key={t.task_id} className={`row${openStore === t.store_id ? " selrow" : ""}`} tabIndex={0} onClick={() => setOpenStore(t.store_id)} onKeyDown={e => { if (e.key === "Enter") setOpenStore(t.store_id); }}>
    <td className="nm"><b>{t.store_code}</b><small>{t.store_name}</small></td>
    <td className="nm"><b className="num">{formatDate(t.date)}</b><small>{t.manual ? "вне графика" : "по графику"}</small></td>
    <td className="nm"><StateChip t={t} today={today} due={due} /></td>
    <TaskCells t={t} />
   </tr>)}</tbody>
  </table>{data === null && !error ? <p role="status" className="eq-empty">Загрузка…</p> : data && !rows.length && <p className="eq-empty">{q ? "Магазин не найден" : "Заданий «Контроль сроков годности» за период нет — задайте расписание типа задания в администрировании"}</p>}</div></div>
  {openStore && open.length > 0 && <Drawer title={open[0].store_name} label="Задания магазина" onClose={() => setOpenStore(null)} head={<div className="sl-dsub">{open[0].store_code} · заданий за период: {open.length}</div>}>
   <table className="eq-t sl-t"><thead><tr><th>День</th><th>Статус</th><th className="r">Начало</th><th className="r">Окончание</th><th className="r">Проверено</th><th className="r">Просрочка</th><th className="r">Возврат</th><th className="r">Уценка</th><th className="r">Списание</th></tr></thead>
    <tbody>{open.map(t => <tr key={t.task_id}><td className="nm"><b className="num">{formatDate(t.date)}</b><small>{t.manual ? "вне графика" : "по графику"}</small></td><td className="nm"><StateChip t={t} today={today} due={due} /></td><TaskCells t={t} /></tr>)}</tbody></table>
  </Drawer>}
 </>;
}
function StateChip({ t, today, due }: { t: ShelfLifeTaskRow; today: string; due: string }) {
 const s = taskState(t, today), [label, cls] = taskStates[s];
 return <><span className={`eq-chip ${cls}`}>{label}</span>{isLateTask(t, due) && <small className="warn">после {due}</small>}</>;
}
function TaskCells({ t }: { t: ShelfLifeTaskRow }) {
 const v = (n: number) => n || <span className="dim">—</span>;
 return <>
  <td className="r num">{t.started || "—"}</td><td className="r num">{t.finished ? t.finished.slice(11) : "—"}</td>
  <td className="r num">{t.checked} / {t.items}</td><td className={`r num${t.expired ? " crit" : ""}`}>{v(t.expired)}</td>
  <td className="r num">{v(t.return)}</td><td className="r num">{v(t.markdown)}</td><td className="r num">{v(t.writeoff)}</td>
 </>;
}
