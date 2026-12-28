"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { deleteMarkdownScheme, loadShelfLifeSetup, saveMarkdownScheme, saveShelfLifeRule, saveShelfLifeSettings } from "@/entities/shelf-life/api";
import {
 SCHEMES_SHOWN, acceptText, classColors, classOf, classRange, daysLabel, effectiveRule, groupIndex, markdownText, returnText, ruleParts, ruleSteps, ruleWarnings, schemeName, shelfLifeTree, stepsError,
 taskText, unsetParts, writeoffText,
 type EffectiveRule, type MarkdownScheme, type MarkdownStep, type RuleCodes, type RulePart, type ShelfLifeClass, type ShelfLifeGroup, type ShelfLifeProduct, type ShelfLifeRule, type ShelfLifeSetup, type WriteoffRule,
} from "@/entities/shelf-life/model";
import { loadRequestRules, saveDiscounts } from "@/entities/request-rule/api";
import { blockedTexts, defaultRule, discountsError, maxVariantName, ruleConditions, ruleDecision, ruleDelay, ruleInForce, ruleReasons, type DiscountVariants, type RequestRules } from "@/entities/request-rule/model";
import { classifierCounts, classifierMatch, classifierPath } from "@/entities/classifier/model";
import { ClassifierFilter } from "@/entities/classifier/ui";
import { levelName, nodeName } from "@/entities/storage-group/model";
import { displayName, plural, type GoodsKind } from "@/entities/markdown/model";
import { Drawer } from "../equipment/drawer";
import { Help } from "../equipment/equipment-ui";
import { DefaultRules, ReasonsView, RuleDrawer, RulesView, type OpenRule } from "./request-rules";
import { BulkDrawer } from "./bulk-rules";
import { EXAMPLE_LIFE, PartEditor, defaults, num, partTitles } from "./rule-editor";
import "./shelf-life.css";

type View = "items" | "groups" | "schemes" | "reasons" | "rules";
const views = ([["items", "Товары"], ["groups", "Классификатор"], ["schemes", "Схемы уценки"], ["reasons", "Типовые причины"], ["rules", "Автосогласование"]] as [View, string][]).filter(v => SCHEMES_SHOWN || v[0] !== "schemes");
const SHOWN = 300;
// A product or a level of the classifier whose rules are open.
type Opened = { kind: "groups" | "products"; id: string } | null;
type ViewProps = { setup: ShelfLifeSetup; rules: RequestRules | null; onOpen: (v: Opened) => void; opened: Opened };
// The parts the requests of the stores are approved by; a product without one of them is decided by the office.
const approvalParts: GoodsKind[] = ["return", "markdown", "writeoff"];
const codesOf = (rules: RequestRules | null): RuleCodes => new Map((rules?.rules ?? []).map(r => [r.id, r.code]));

function useToast() {
 const [toast, setToast] = useState("");
 useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 2600); return () => clearTimeout(t); }, [toast]);
 return [toast, setToast] as const;
}

// «АРМ товароведа» → «Правила и сроки» (from the prototype «АРМ товароведа»): the shelf life of the producer and the rules
// of the network by the levels of the own product hierarchy (loaded in the administration) and the products, the typical
// reasons of the requests and the rules of their automatic approval.
export function ShelfLifePage() {
 const [view, setView] = useState<View>("items");
 const [setup, setSetup] = useState<ShelfLifeSetup | null>(null);
 const [rules, setRules] = useState<RequestRules | null>(null);
 const [error, setError] = useState("");
 const [rulesError, setRulesError] = useState("");
 const [version, setVersion] = useState(0);
 const [opened, setOpened] = useState<Opened>(null);
 const [openRule, setOpenRule] = useState<OpenRule | null>(null);
 const [toast, setToast] = useToast();
 const reload = useCallback(() => setVersion(v => v + 1), []);
 useEffect(() => {
  let alive = true;
  loadShelfLifeSetup().then(v => { if (alive) { setSetup(v); setError(""); } }).catch((e: Error) => { if (alive) setError(e.message); });
  // Apart: the rules of the products are shown without them when they fail.
  loadRequestRules().then(v => { if (alive) { setRules(v); setRulesError(""); } }).catch((e: Error) => { if (alive) setRulesError(e.message); });
  return () => { alive = false; };
 }, [version]);
 const groups = useMemo(() => groupIndex(setup?.groups ?? []), [setup]);
 const unset = useMemo(() => setup ? setup.products.filter(p => { const u = unsetParts(p, groups); return approvalParts.some(k => u.includes(k)); }).length : null, [setup, groups]);
 const counts: Partial<Record<View, number>> = { items: setup?.products.length, groups: setup?.groups.length, schemes: setup?.schemes.length, reasons: rules?.reasons.length, rules: rules?.rules.length };
 const openCode = (id: number) => setOpenRule({ id }), newRule = (kind: GoodsKind, reasons: number[]) => setOpenRule({ kind, reasons });
 const level = opened?.kind === "groups" ? groups.get(opened.id) : undefined, product = opened?.kind === "products" ? setup?.products.find(p => p.id === opened.id) : undefined;
 const levelCount = (id: string) => productCount(classifierCounts(setup!.products.map(p => p.parent_id), shelfLifeTree(setup!.groups)).get(id) ?? 0);
 const props = setup && { setup, rules, opened, onOpen: setOpened };
 return <div className="sl-page">
  <div className="eq-head"><div><h1>Правила и сроки годности <Help>
   <p>Срок годности, установленный производителем, и правила сети: с каким остаточным сроком принимать товар, когда включать его в задание магазину, когда допускаются возврат и уценка, как списывать. Товар без срока годности в задание магазину не попадает.</p>
   <p><b>Типовые причины</b> — список, из которого магазин выбирает причину уценки, списания или возврата. «Другое» есть всегда: магазин пишет причину сам, такую заявку решает товаровед.</p>
   <p><b>Автосогласование</b> — при каких причинах и условиях заявка согласуется без товароведа. Для каждого вида заявок одно правило стоит по умолчанию, у товара или уровня классификатора можно выбрать другое. Если условия не выполнены, заявку решает товаровед. Заявка согласуется не сразу, а через задержку, заданную в правиле. Причины и правила начинают работать, когда включён новый порядок на вкладке «Автосогласование».</p>
   <p>Правила задаются по классификатору — своей иерархии из Администрирования → Товары: <b>категория → группа → подгруппа</b>. Нижний уровень наследует правило от ближайшего верхнего, где оно задано; у товара его можно переопределить. <b>Жирным</b> — задано на этом уровне, <span className="dim">серым</span> — унаследовано (откуда — в подсказке), <span className="sl-unset">не установлено</span> — не задано ни на одном уровне.</p>
   <p><b>Приёмка</b> — партию с меньшим остатком срока магазин не принимает.</p>
  </Help></h1><p>Правила по классификатору и товарам, типовые причины, автосогласование заявок</p></div>
   <span className="sp" /><button type="button" className="eq-btn" onClick={reload}>Обновить</button></div>
  <div className="eq-seg sl-views" role="tablist" aria-label="Раздел">{views.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={view === k} className={view === k ? "on" : ""} onClick={() => setView(k)}>{l}{counts[k] !== undefined && <span className="num dim">{counts[k]}</span>}</button>)}</div>
  {error && <p role="alert" className="eq-error">{error}</p>}
  {rulesError && <p role="alert" className="eq-error">Причины и правила автосогласования не загрузились: {rulesError}</p>}
  {view === "reasons" ? rules && <ReasonsView rules={rules} onRules={setRules} onToast={setToast} onOpenRule={openCode} onNewRule={newRule} />
   : view === "rules" ? rules && <RulesView rules={rules} setup={setup} unset={unset} onRules={setRules} onToast={setToast} onOpenRule={openCode} onNewRule={newRule} />
   : !props ? !error && <p role="status" className="eq-empty">Загрузка…</p>
   : view === "items" ? <ItemsView {...props} unset={unset ?? 0} onSaved={reload} onRules={setRules} onToast={setToast} />
   : view === "groups" ? <GroupsView {...props} onOpenRule={openCode} />
   : <SchemesView setup={props.setup} onSaved={reload} onToast={setToast} />}
  {(view === "reasons" || view === "rules") && !rules && !rulesError && <p role="status" className="eq-empty">Загрузка…</p>}
  {setup && product && <LevelDrawer key={product.id} kind="products" id={product.id} title={displayName(product.name)} sub={[product.code, product.storage_group].filter(Boolean).join(" · ")} life={product.shelf_life} own={product.rule} parent={product.parent_id} setup={setup} rules={rules} groups={groups}
   onOpen={setOpened} onClose={() => setOpened(null)} onSaved={() => { setOpened(null); reload(); setToast("Правила товара сохранены"); }} />}
  {setup && level && <LevelDrawer key={level.id} kind="groups" id={level.id} title={level.name} sub={levelCount(level.id)} life={null} own={level.rule} parent={level.parent_id} setup={setup} rules={rules} groups={groups}
   onOpen={setOpened} onClose={() => setOpened(null)} onSaved={() => { setOpened(null); reload(); setToast("Правила уровня классификатора сохранены"); }} />}
  {rules && openRule && <RuleDrawer key={"id" in openRule ? openRule.id : "new"} open={openRule} rules={rules} setup={setup} onClose={() => setOpenRule(null)} onDone={(v, text) => { setOpenRule(null); setRules(v); setToast(text); }} />}
  {toast && <div className="eq-toast" role="status">{toast}</div>}
 </div>;
}

// A cell of a part of the rules: own — bold with a mark, from a level above — grey, nowhere — «не установлено».
function RuleCell({ eff, part, text }: { eff: EffectiveRule; part: RulePart; text: string }) {
 const from = eff.from[part];
 if (!from) return <span className="sl-unset">не установлено</span>;
 return from === "own" ? <span className="sl-own">{text}<i className="sl-ovr" title="Задано здесь" /></span> : <span className="sl-inh" title={`Из группы «${from}»`}>{text}</span>;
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
  <button type="button" className="sl-gear" aria-label="Настройки: классификация по сроку, время задания, варианты уценки" title="Настройки: классификация по сроку, время задания, варианты уценки" onClick={onSettings}>⚙</button>
 </div>;
}

function ItemsView({ setup, rules: approval, opened, onOpen, unset: undecided, onSaved, onRules, onToast }: ViewProps & { unset: number; onSaved: () => void; onRules: (v: RequestRules) => void; onToast: (t: string) => void }) {
 const [query, setQuery] = useState("");
 const [node, setNode] = useState("");
 // Which rules the products have: all of them, those a part is set nowhere for (any, one, a part of the requests), those
 // with their own.
 const [rules, setRules] = useState<"all" | "unset" | "requests" | "own" | RulePart>("all");
 const [cls, setCls] = useState<number | "all" | "none">("all");
 const [settings, setSettings] = useState(false);
 const groups = useMemo(() => groupIndex(setup.groups), [setup.groups]);
 const tree = useMemo(() => shelfLifeTree(setup.groups), [setup.groups]);
 const unset = useMemo(() => new Map(setup.products.map(p => [p.id, unsetParts(p, groups)])), [setup.products, groups]);
 const isUnset = (p: ShelfLifeProduct, part?: RulePart) => { const v = unset.get(p.id) ?? []; return part ? v.includes(part) : v.length > 0; };
 const noRequests = (p: ShelfLifeProduct) => approvalParts.some(k => isUnset(p, k));
 const counts = useMemo(() => classifierCounts(setup.products.map(p => p.parent_id), tree), [setup.products, tree]);
 const unsetCounts = useMemo(() => classifierCounts(setup.products.filter(p => unset.get(p.id)?.length).map(p => p.parent_id), tree), [setup.products, unset, tree]);
 const inNode = useMemo(() => classifierMatch(node, tree), [node, tree]);
 const q = query.trim().toLowerCase();
 const own = (p: ShelfLifeProduct) => Object.keys(p.rule).length > 0;
 const passes = (p: ShelfLifeProduct) => (!q || displayName(p.name).toLowerCase().includes(q) || p.code.toLowerCase().includes(q))
  && inNode(p.parent_id) && (rules === "all" || (rules === "own" ? own(p) : rules === "requests" ? noRequests(p) : isUnset(p, rules === "unset" ? undefined : rules)));
 const inClass = (p: ShelfLifeProduct) => cls === "all" || cls === "none" && p.shelf_life === null || typeof cls === "number" && p.shelf_life !== null && classOf(p.shelf_life, setup.classes) === cls;
 const sorted = useMemo(() => [...setup.products].sort((a, b) => displayName(a.name).localeCompare(displayName(b.name), "ru", { numeric: true })), [setup.products]);
 const list = sorted.filter(p => passes(p) && inClass(p));
 // The products chosen to change the rules of together: they stay chosen when the filters hide them.
 const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
 const [bulk, setBulk] = useState(false);
 const chosen = sorted.filter(p => picked.has(p.id)), chosenShown = list.filter(p => picked.has(p.id)).length;
 const pick = (ids: string[], on: boolean) => setPicked(v => { const n = new Set(v); for (const id of ids) if (on) n.add(id); else n.delete(id); return n; });
 const headBox = useRef<HTMLInputElement>(null), partly = chosenShown > 0 && chosenShown < list.length;
 useEffect(() => { if (headBox.current) headBox.current.indeterminate = partly; }, [partly]);
 const codes = codesOf(approval);
 const partCounts = ruleParts.map(k => [k, setup.products.filter(p => isUnset(p, k)).length] as const).filter(v => v[1] > 0);
 return <>
  <div className="eq-toolbar">
   <ClassifierFilter index={tree} counts={counts} warn={unsetCounts} warnTitle="Товаров, у которых установлены не все правила" value={node} onChange={setNode} />
   <input type="search" className="eq-inp eq-search" placeholder="Найти товар: название или код" aria-label="Найти товар" value={query} onChange={e => setQuery(e.target.value)} />
   <select className="eq-inp" aria-label="Правила" value={rules} onChange={e => setRules(e.target.value as typeof rules)}><option value="all">Все правила</option><option value="unset">Не установлено · {setup.products.filter(p => isUnset(p)).length}</option>
    {partCounts.map(([k, n]) => <option key={k} value={k}>{"\u00a0\u00a0\u00a0"}не установлено: {partTitles[k][0].toLowerCase()} · {n}</option>)}{undecided > 0 && <option value="requests">{"\u00a0\u00a0\u00a0"}не установлено для заявок · {undecided}</option>}<option value="own">Свои правила у товара · {setup.products.filter(own).length}</option></select>
  </div>
  {undecided > 0 && <p className="sl-note w sl-row"><span>У {undecided} {plural(undecided, "товара", "товаров", "товаров")} режим возврата, уценки или списания не установлен ни на одном уровне классификатора — {approval && !approval.on ? "когда включите согласование по правилам, такие заявки будет решать товаровед" : "такие заявки решает товаровед"}.</span>
   {rules !== "requests" && <button type="button" className="eq-btn ghost sl-add" onClick={() => setRules("requests")}>Показать</button>}</p>}
  <ClassBar setup={setup} lives={setup.products.filter(passes).map(p => p.shelf_life)} value={cls} onChange={setCls} onSettings={() => setSettings(true)} />
  <div className="eq-card"><div className="eq-tw"><table className="eq-t sl-t">
   <thead><tr><th className="ck"><input ref={headBox} type="checkbox" aria-label="Выбрать все товары в списке" title={`Выбрать все товары в списке: ${list.length}`} disabled={!list.length} checked={list.length > 0 && chosenShown === list.length} onChange={e => pick(list.map(p => p.id), e.target.checked)} /></th><th>Товар</th><th>Срок годности<small>производителя</small></th><th>Приёмка<small>мин. остаток срока</small></th><th>В задание<small>магазину</small></th><th>Возврат<small>не позднее до окончания</small></th><th>Уценка<small>{SCHEMES_SHOWN ? "схема" : "не раньше до окончания"}</small></th><th>Списание<small>после окончания срока</small></th></tr></thead>
   <tbody>{list.slice(0, SHOWN).map(p => { const eff = effectiveRule(p.rule, p.parent_id, groups), level = p.parent_id ? tree.byID.get(p.parent_id) : undefined, open = () => onOpen({ kind: "products", id: p.id });
    return <tr key={p.id} className={`row${opened?.id === p.id || picked.has(p.id) ? " selrow" : ""}`} tabIndex={0} onClick={open} onKeyDown={e => { if (e.key === "Enter") open(); }}>
     <td className="ck" onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}><label><input type="checkbox" aria-label={`Выбрать: ${displayName(p.name)}`} checked={picked.has(p.id)} onChange={e => pick([p.id], e.target.checked)} /></label></td>
     <td className="nm sl-wrap"><b>{displayName(p.name)}</b><small title={level && [...classifierPath(level.id, tree), level].map(nodeName).join(" › ")}><span className="num">{p.code}</span> · {level ? nodeName(level) : "без классификатора"}</small></td>
     <td><LifeChip days={p.shelf_life} classes={setup.classes} named /></td>
     <td><RuleCell eff={eff} part="accept" text={acceptText(eff.rule.accept, p.shelf_life)} /></td>
     <RuleCells eff={eff} setup={setup} codes={codes} />
    </tr>; })}</tbody>
  </table>
  {!list.length ? <p className="eq-empty">Ничего не найдено</p> : list.length > SHOWN && <p className="eq-empty">Показаны первые {SHOWN} из {list.length} — уточните поиск или выберите уровень в классификаторе</p>}</div>
  {chosen.length > 0 && <div className="mr-selbar" role="region" aria-label="Действия с выбранными товарами"><span>Выбрано: <b className="num">{chosen.length}</b>{chosen.length > chosenShown && <span className="dim"> · из них не видно из-за отбора: {chosen.length - chosenShown}</span>}</span><span className="sp" />
   <button type="button" className="eq-btn" onClick={() => setPicked(new Set())}>Снять выбор</button><button type="button" className="eq-btn pri" onClick={() => setBulk(true)}>Изменить правила</button></div>}</div>
  {bulk && chosen.length > 0 && <BulkDrawer products={chosen} setup={setup} rules={approval} groups={groups} codes={codes} onRemove={id => pick([id], false)} onClose={() => setBulk(false)}
   onSaved={text => { setBulk(false); setPicked(new Set()); onSaved(); onToast(text); }} />}
  {settings && <SettingsDrawer setup={setup} rules={approval} onClose={() => setSettings(false)} onRules={onRules} onSaved={() => { setSettings(false); onSaved(); onToast("Настройки сохранены"); }} />}
 </>;
}
function RuleCells({ eff, setup, codes }: { eff: EffectiveRule; setup: ShelfLifeSetup; codes: RuleCodes }) {
 return <><td><RuleCell eff={eff} part="task" text={taskText(eff.rule.task)} /></td>
  <td className="sl-wrap"><RuleCell eff={eff} part="return" text={returnText(eff.rule.return, codes)} /></td>
  <td className="sl-wrap"><RuleCell eff={eff} part="markdown" text={markdownText(eff.rule.markdown, setup.schemes, codes)} /></td>
  <td className="sl-wrap"><RuleCell eff={eff} part="writeoff" text={writeoffText(eff.rule.writeoff, codes)} /></td></>;
}

// The levels of the classifier as a tree with their rules.
function GroupsView({ setup, rules, opened, onOpen, onOpenRule }: ViewProps & { onOpenRule: (id: number) => void }) {
 const [query, setQuery] = useState("");
 const groups = useMemo(() => groupIndex(setup.groups), [setup.groups]);
 const tree = useMemo(() => shelfLifeTree(setup.groups), [setup.groups]);
 const rows = useMemo(() => {
  const out: { g: ShelfLifeGroup; depth: number }[] = [], seen = new Set<string>();
  const walk = (p: string | null, depth: number) => { for (const n of tree.children.get(p) ?? []) { const g = groups.get(n.id); if (!g || seen.has(n.id)) continue; seen.add(n.id); out.push({ g, depth }); walk(n.id, depth + 1); } };
  walk(null, 0);
  return out;
 }, [groups, tree]);
 const counts = useMemo(() => classifierCounts(setup.products.map(p => p.parent_id), tree), [setup.products, tree]);
 const bare = useMemo(() => classifierCounts(setup.products.filter(p => unsetParts(p, groups).length).map(p => p.parent_id), tree), [setup.products, groups, tree]);
 const codes = codesOf(rules), q = query.trim().toLowerCase();
 const list = rows.filter(({ g }) => !q || g.name.toLowerCase().includes(q));
 return <>
  <div className="eq-toolbar"><input type="search" className="eq-inp eq-search" placeholder="Найти категорию, группу, подгруппу" aria-label="Найти в классификаторе" value={query} onChange={e => setQuery(e.target.value)} />
   <span className="dim small">Правило действует на всё, что ниже по классификатору, пока у подгруппы или товара нет своего</span></div>
  {rules && <DefaultRules rules={rules} onOpen={onOpenRule} />}
  <div className="eq-card"><div className="eq-tw"><table className="eq-t sl-t">
   <thead><tr><th>Категория → группа → подгруппа</th><th>Приёмка<small>мин. остаток срока</small></th><th>В задание<small>магазину</small></th><th>Возврат<small>не позднее до окончания</small></th><th>Уценка<small>{SCHEMES_SHOWN ? "схема" : "не раньше до окончания"}</small></th><th>Списание<small>после окончания срока</small></th></tr></thead>
   <tbody>{list.map(({ g, depth }) => { const eff = effectiveRule(g.rule, g.parent_id, groups), n = counts.get(g.id) ?? 0, none = bare.get(g.id) ?? 0, pad = { paddingLeft: q ? 0 : depth * 18 };
    return <tr key={g.id} className={`row${opened?.id === g.id ? " selrow" : ""}`} tabIndex={0} onClick={() => onOpen({ kind: "groups", id: g.id })} onKeyDown={e => { if (e.key === "Enter") onOpen({ kind: "groups", id: g.id }); }}>
     <td className="nm sl-wrap"><b style={pad} className={depth ? "" : "sl-root"}>{g.name}{Object.keys(g.rule).length > 0 && <i className="sl-ovr" title="Заданы свои правила" />}</b><small style={pad}>{levelName(depth)} · {productCount(n)}{none > 0 && <> · <span className="sl-unset">без правил {none}</span></>}</small></td>
     <td><RuleCell eff={eff} part="accept" text={acceptText(eff.rule.accept, null)} /></td>
     <RuleCells eff={eff} setup={setup} codes={codes} />
    </tr>; })}</tbody>
  </table>{!list.length && <p className="eq-empty">{setup.groups.length ? "Ничего не найдено" : "Своя иерархия не загружена: загрузите файл в Администрировании → Товары"}</p>}</div></div>
 </>;
}
const productCount = (n: number) => `${n} ${plural(n, "товар", "товара", "товаров")}`;

// The products listed in the drawer of a level.
const INSIDE = 50;

// The rules of a group or a product (as in the prototype): every part with all its options at once — the one in force
// is marked; a part changed here becomes its own («своё»), the rest are as in the level above.
function LevelDrawer({ kind, id, title, sub, life, own, parent, setup, rules, groups, onOpen, onClose, onSaved }: {
 kind: "groups" | "products"; id: string; title: string; sub: string; life: number | null; own: ShelfLifeRule; parent: string | null; setup: ShelfLifeSetup; rules: RequestRules | null; groups: Map<string, ShelfLifeGroup>;
 onOpen: (v: Opened) => void; onClose: () => void; onSaved: () => void;
}) {
 const [rule, setRule] = useState<ShelfLifeRule>(own);
 const [days, setDays] = useState(life === null ? "" : String(life));
 const [busy, setBusy] = useState(false);
 const [error, setError] = useState("");
 const above = useMemo(() => effectiveRule({}, parent, groups), [parent, groups]);
 const tree = useMemo(() => shelfLifeTree(setup.groups), [setup.groups]);
 const eff = effectiveRule(rule, parent, groups), shown = eff.rule;
 const lifeN = days ? num(days, 1, 9999) : null, ex = lifeN ?? EXAMPLE_LIFE;
 const set = <K extends RulePart>(k: K, v: ShelfLifeRule[K] | undefined) => setRule(r => { const n = { ...r }; if (v === undefined) delete n[k]; else n[k] = v; return n; });
 const warnings = ruleWarnings(shown, lifeN);
 const unset = kind === "products" ? approvalParts.filter(k => !eff.from[k]) : [];
 const dirty = JSON.stringify(rule) !== JSON.stringify(own) || days !== (life === null ? "" : String(life));
 const invalid = SCHEMES_SHOWN && rule.markdown && rule.markdown.mode !== "none" && !setup.schemes.some(s => s.id === rule.markdown!.scheme);
 async function save(clear = false) {
  setBusy(true); setError("");
  try { await saveShelfLifeRule(kind, id, clear ? { shelf_life: kind === "products" ? lifeN : null, rule: {} } : { shelf_life: kind === "products" ? lifeN : null, rule }); onSaved(); }
  catch (e) { setError((e as Error).message); setBusy(false); }
 }
 // Where a part comes from: own (can be given back to the group), from a group above, or nowhere.
 const tag = (k: RulePart) => {
  const from = eff.from[k];
  if (from === "own") return <span className="sl-tag own">{kind === "groups" ? "задано здесь" : "своё"}<button type="button" title={above.from[k] ? `Вернуть как в группе «${above.from[k]}»` : "Убрать — правило будет не установлено"} aria-label="Вернуть как в группе" onClick={() => set(k, undefined)}>↺</button></span>;
  return from ? <span className="sl-tag" title={`Из группы «${from}»`}>{kind === "groups" ? `как в «${from}»` : "как в группе"}</span> : <span className="sl-tag none">{k === "task" ? "не установлено — в задание не попадает" : "не установлено"}</span>;
 };
 const inside = kind === "groups" ? { levels: setup.groups.filter(g => g.parent_id === id).sort((a, b) => a.name.localeCompare(b.name, "ru", { numeric: true })), products: setup.products.filter(p => p.parent_id === id) } : null;
 const path = parent && groups.get(parent) ? [...classifierPath(parent, tree), tree.byID.get(parent)!].map(nodeName).join(" › ") : "";
 return <Drawer title={title} label={title} busy={busy} onClose={onClose} head={<div className="sl-dsub">{[sub, path].filter(Boolean).join(" · ") || "Верхний уровень классификатора"}</div>}
  footer={<>{Object.keys(own).length > 0 && <button type="button" className="eq-btn danger" disabled={busy} onClick={() => void save(true)}>{kind === "groups" ? "Сбросить свои правила" : "Вернуть как в классификаторе"}</button>}
   <span className="sp" /><button type="button" className="eq-btn" disabled={busy} onClick={onClose}>Отмена</button>
   <button type="button" className="eq-btn pri" disabled={busy || Boolean(invalid)} onClick={() => void save()}>{busy ? "Сохранение…" : "Сохранить"}</button></>}>
  <div className="eq-db-form sl-card">
   <div className="sl-kv"><span>Срок годности</span>{kind === "products"
    ? <span className="sl-kvv"><input className="eq-inp sl-n" inputMode="numeric" aria-label="Срок годности, дней" placeholder="—" value={days} onChange={e => { const v = e.target.value.replace(/\D/g, "").slice(0, 4); setDays(v === "0" ? "" : v); }} /> дн.
     {lifeN !== null && <LifeChip days={lifeN} classes={setup.classes} named />}<span className="dim">{lifeN !== null ? "— установлен производителем" : "не задан — без срока товар в задание не попадает"}</span></span>
    : <span className="dim">у каждого товара свой — шкала для примера на <b>{EXAMPLE_LIFE} днях</b></span>}</div>
   {(kind === "groups" || lifeN !== null) && <LifeBar life={ex} rule={shown} schemes={setup.schemes} />}
   <div className="eq-sec"><span className="eq-sec-t">{kind === "groups" ? "Правила уровня" : "Правила"}</span>
    <div className="sl-rrows">{ruleParts.map(k => { const [t, s, c] = partTitles[k];
     return <div key={k} className="sl-rrow" style={{ "--c": c } as CSSProperties}><div className="sl-rt"><b>{t}</b><small>{s}</small></div><div className="sl-rb"><PartEditor part={k} name={id} rule={shown} set={set} setup={setup} rules={rules} life={lifeN} example={kind === "products" ? `для примера от ${daysLabel(EXAMPLE_LIFE)} — срок товара не задан` : undefined} /></div><div className="sl-rtag">{tag(k)}</div></div>; })}</div>
    {warnings.length > 0 && <div className="sl-note w">{warnings.map(w => <div key={w}>• {w}</div>)}</div>}
    {unset.length > 0 && <div className="sl-note w">Не установлено ни на одном уровне: {unset.map(k => partTitles[k][0].toLowerCase()).join(", ")} — такие заявки по товару решает товаровед.</div>}
    {invalid && <p className="eq-error">Выберите схему уценки</p>}
   </div>
   {inside && inside.levels.length + inside.products.length > 0 && <div className="eq-sec"><span className="eq-sec-t">Ниже по классификатору</span>{dirty && <small className="dim">Сохраните или отмените изменения, чтобы перейти</small>}
    <div className="sl-inside">{inside.levels.map(g => <button key={g.id} type="button" disabled={dirty || busy} onClick={() => onOpen({ kind: "groups", id: g.id })}><b>{g.name}</b>{Object.keys(g.rule).length > 0 && <i className="sl-ovr" title="Заданы свои правила" />}</button>)}
     {inside.products.slice(0, INSIDE).map(p => <button key={p.id} type="button" disabled={dirty || busy} onClick={() => onOpen({ kind: "products", id: p.id })}><span>{displayName(p.name)}</span>{Object.keys(p.rule).length > 0 && <i className="sl-ovr" title="Свои правила товара" />}<small className="num">{p.code}</small></button>)}</div>
    {inside.products.length > INSIDE && <small className="dim">Показаны первые {INSIDE} товаров из {inside.products.length} — остальные на вкладке «Товары»</small>}</div>}
   {error && <p role="alert" className="eq-error">{error}</p>}
  </div>
 </Drawer>;
}

// The life of a batch from the production to the expiry (as in the prototype): the sale at the full price and the steps
// of the markdown on the bar; under it the days the acceptance and the return end and the task starts — each label on a
// line of its own when it would run into another; what has no day on the bar (impossible, or from the first day) is said
// in the legend.
type LifeMark = { at: number; color: string; top: string; bottom: string; solid?: boolean };
const LABEL_WIDTH = 20; // the width of a label, % of the bar
function LifeBar({ life, rule, schemes }: { life: number; rule: ShelfLifeRule; schemes: MarkdownScheme[] }) {
 const m = rule.markdown && rule.markdown.mode !== "none" ? rule.markdown : null, steps = m ? ruleSteps(m, schemes) : [];
 // Without a scheme the markdown is one zone: its discount is given by the approval.
 const marks = (steps.length || !m ? steps.map(s => ({ days: s.days, percent: s.percent as number | null })) : [{ days: undefined, percent: null }]).map((s, i) => ({ d: Math.min(life, i ? s.days ?? 0 : m!.days ?? 0), p: s.percent })).filter((s, i, a) => i === 0 || s.d < a[0].d);
 const colors = ["var(--warn)", "var(--sl-promo)", "var(--crit)", "var(--crit)"], sale = life - (marks[0]?.d ?? 0);
 const zones: [number, string, string][] = [[sale, "var(--good)", "продажа"], ...marks.map((s, i) => [s.d - (marks[i + 1]?.d ?? 0), colors[i], s.p === null ? "уценка" : `−${s.p}%`] as [number, string, string])];
 const legend: [string, string][] = [];
 if (sale > 0) legend.push(["var(--good)", `продажа по полной цене · ${daysLabel(sale)}`]);
 marks.forEach((s, i) => legend.push([colors[i], `уценка${s.p === null ? "" : ` −${s.p}%`} · ${daysLabel(s.d - (marks[i + 1]?.d ?? 0))}`]));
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
 return <div className="sl-lcb">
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

// The classes of the shelf life (five, the last without days), the time the store task is due by and the variants of the
// discount the office and the rules choose from.
function SettingsDrawer({ setup, rules, onClose, onRules, onSaved }: { setup: ShelfLifeSetup; rules: RequestRules | null; onClose: () => void; onRules: (v: RequestRules) => void; onSaved: () => void }) {
 const [classes, setClasses] = useState<ShelfLifeClass[]>(setup.classes);
 const [due, setDue] = useState(setup.task_due);
 const [discounts, setDiscounts] = useState<DiscountVariants | null>(rules?.discounts ?? null);
 const variant = (i: number, v: Partial<DiscountVariants["list"][number]>) => setDiscounts(d => d && { ...d, list: d.list.map((x, k) => k === i ? { ...x, ...v } : x) });
 const [busy, setBusy] = useState(false);
 const [error, setError] = useState("");
 const patch = (i: number, v: Partial<ShelfLifeClass>) => setClasses(c => c.map((x, k) => k === i ? { ...x, ...v } : x));
 const problem = classes.some(c => !c.name.trim()) ? "У каждой категории должно быть название" : classes.some((c, i) => i < 4 && (!c.days || i > 0 && c.days <= (classes[i - 1].days ?? 0))) ? "Границы должны расти" : !classes.some(c => c.on) ? "Нужна хотя бы одна категория" : !/^\d\d:\d\d$/.test(due) ? "Укажите время" : discounts ? discountsError(discounts) : "";
 async function save() {
  setBusy(true); setError("");
  try {
   // The discounts are checked by RMS more strictly, so they go first.
   if (discounts && JSON.stringify(discounts) !== JSON.stringify(rules?.discounts)) onRules(await saveDiscounts({ ...discounts, list: discounts.list.map(v => ({ ...v, name: v.name.trim() })) }));
   await saveShelfLifeSettings({ classes, task_due: due }); onSaved(); } catch (e) { setError((e as Error).message); setBusy(false); } }
 return <Drawer title="Настройки" label="Настройки правил и сроков" busy={busy} onClose={onClose}
  footer={<><span className="sp" /><button type="button" className="eq-btn" disabled={busy} onClick={onClose}>Отмена</button><button type="button" className="eq-btn pri" disabled={busy || Boolean(problem)} onClick={() => void save()}>{busy ? "Сохранение…" : "Сохранить"}</button></>}>
  <div className="eq-db-form">
   <span className="eq-sec-t">Классификация по сроку годности</span>
   <p className="dim small">Категории по сроку годности производителя — для фильтров и отчётов. Неиспользуемая категория отдаёт свой диапазон следующей.</p>
   {classes.map((c, i) => <div key={i} className="sl-crow" style={{ "--c": classColors[i] } as CSSProperties}><i />
    <input className="eq-inp" aria-label="Название" maxLength={40} value={c.name} onChange={e => patch(i, { name: e.target.value })} />
    {i < 4 ? <label className="eq-fl sl-inl"><span>до, дн.</span><input className="eq-inp sl-n" inputMode="numeric" value={c.days ?? ""} onChange={e => patch(i, { days: num(e.target.value, 1, 9999) })} /></label> : <span className="dim small">остальные</span>}
    <label className="sl-here"><input type="checkbox" checked={c.on} onChange={e => patch(i, { on: e.target.checked })} />используется</label>
    <small className="dim">{classRange(i, classes)}</small></div>)}
   <label className="eq-fl"><span>Задание магазина нужно выполнить до</span><input className="eq-inp sl-time" type="time" value={due} onChange={e => setDue(e.target.value)} /></label>
   {discounts && rules && <><span className="eq-sec-t">Варианты уценки</span>
    <p className="dim small">Из них товаровед выбирает скидку в заявке и в правиле автосогласования. «По умолчанию» отмечен в заявке сразу и применяется при согласовании нескольких заявок. Новая скидка подставится в правила, где стоит этот вариант; уже согласованные заявки не изменятся.</p>
    {discounts.list.map((v, i) => { const used = rules.rules.filter(r => r.kind === "markdown" && r.discount === rules.discounts.list[i]?.percent), main = discounts.default === i;
     return <div key={i} className={`sl-crow${v.on ? "" : " sl-off"}`} style={{ "--c": "var(--warn)" } as CSSProperties}><i />
      <input className="eq-inp" aria-label="Название варианта" maxLength={maxVariantName} value={v.name} onChange={e => variant(i, { name: e.target.value })} />
      <label className="eq-fl sl-inl"><span>скидка, %</span><input className="eq-inp sl-n" inputMode="numeric" value={v.percent} onChange={e => variant(i, { percent: num(e.target.value, 0, 99) })} /></label>
      <label className="sl-here" title={main ? "Вариант по умолчанию нельзя скрыть" : ""}><input type="checkbox" checked={v.on} disabled={main} onChange={e => variant(i, { on: e.target.checked })} />используется</label>
      <small className="dim"><label className="sl-here"><input type="radio" name="discount-default" checked={main} disabled={!v.on} onChange={() => setDiscounts({ ...discounts, default: i })} />по умолчанию</label>{used.length > 0 && ` · в правилах: ${used.map(r => r.code).join(", ")}`}</small></div>; })}</>}
   {problem && <p className="eq-error">{problem}</p>}
   {error && <p role="alert" className="eq-error">{error}</p>}
  </div>
 </Drawer>;
}
