"use client";

import { useMemo, useState, type CSSProperties } from "react";
import { saveShelfLifeRules } from "@/entities/shelf-life/api";
import { acceptText, changedParts, changeWarnings, effectiveRule, markdownText, returnText, ruleParts, shelfLifeTree, taskText, writeoffText,
 type RuleCodes, type RulePart, type RulesChange, type ShelfLifeGroup, type ShelfLifeProduct, type ShelfLifeRule, type ShelfLifeSetup } from "@/entities/shelf-life/model";
import type { RequestRules } from "@/entities/request-rule/model";
import { displayName, plural } from "@/entities/markdown/model";
import { nodeName } from "@/entities/storage-group/model";
import { Drawer } from "../equipment/drawer";
import { PartEditor, defaults, partTitles, type SetPart } from "./rule-editor";

const goods = (n: number) => `${n} ${plural(n, "товара", "товаров", "товаров")}`;
const partName = (k: RulePart) => partTitles[k][0].toLowerCase();
// The products with contradicting terms and the chosen ones listed in the drawer.
const WARNED = 5, LISTED = 100;

// The rules of the products chosen in the list (as in the prototype «АРМ товароведа»): only the parts opened here change —
// set for all of them or inherited from the classifier again. A part is written whole, its first values are of the first
// product.
export function BulkDrawer({ products, setup, rules, groups, codes, onRemove, onClose, onSaved }: {
 products: ShelfLifeProduct[]; setup: ShelfLifeSetup; rules: RequestRules | null; groups: Map<string, ShelfLifeGroup>; codes: RuleCodes; onRemove: (id: string) => void; onClose: () => void; onSaved: (text: string) => void;
}) {
 const [change, setChange] = useState<RulesChange>({ set: {}, clear: [] });
 const [busy, setBusy] = useState(false);
 const [error, setError] = useState("");
 const tree = useMemo(() => shelfLifeTree(setup.groups), [setup.groups]);
 const warned = useMemo(() => changeWarnings(products, change, groups), [products, change, groups]);
 const parts = changedParts(change), example = Math.max(0, ...products.map(p => p.shelf_life ?? 0)) || undefined;
 const owners = (k: RulePart) => products.filter(p => p.rule[k]).length;
 const set: SetPart = (k, v) => setChange(c => ({ set: { ...c.set, [k]: v }, clear: c.clear.filter(x => x !== k) }));
 const open = (k: RulePart) => set(k, effectiveRule(products[0].rule, products[0].parent_id, groups).rule[k] ?? defaults[k]);
 const without = (r: ShelfLifeRule, k: RulePart) => { const n = { ...r }; delete n[k]; return n; };
 const inherit = (k: RulePart) => setChange(c => ({ set: without(c.set, k), clear: [...c.clear.filter(x => x !== k), k] }));
 const skip = (k: RulePart) => setChange(c => ({ set: without(c.set, k), clear: c.clear.filter(x => x !== k) }));
 const text = (k: RulePart, r: ShelfLifeRule) => k === "accept" ? acceptText(r.accept, null) : k === "task" ? taskText(r.task) : k === "return" ? returnText(r.return, codes) : k === "markdown" ? markdownText(r.markdown, setup.schemes, codes) : writeoffText(r.writeoff, codes);
 async function save() {
  setBusy(true); setError("");
  try { await saveShelfLifeRules(products.map(p => p.id), change); onSaved(`Правила изменены у ${goods(products.length)}: ${parts.map(partName).join(", ")}`); }
  catch (e) { setError((e as Error).message); setBusy(false); }
 }
 // The values the products have now, or will have by the classifier, with the number of the products.
 function current(k: RulePart, inherited: boolean) {
  const values = new Map<string, number>();
  for (const p of products) { const v = text(k, effectiveRule(inherited ? without(p.rule, k) : p.rule, p.parent_id, groups).rule); values.set(v, (values.get(v) ?? 0) + 1); }
  const list = [...values].sort((a, b) => b[1] - a[1]);
  return <div className="sl-bkv"><small className="dim">{inherited ? "Станет по классификатору" : "Сейчас"}{list.length > 1 && ", значения разные"}:</small>
   {list.map(([v, n]) => <div key={v}>{v || <span className="sl-unset">не установлено</span>}{list.length > 1 && <b className="num">× {n}</b>}</div>)}</div>;
 }
 function tag(k: RulePart) {
  const n = owners(k), link = (label: string, on: () => void) => <button type="button" className="sl-lnk" disabled={busy} aria-label={`${partTitles[k][0]}: ${label}`} onClick={on}>{label}</button>;
  if (change.set[k]) return <><span className="sl-tag own">изменится у всех</span>{n > 0 && <small className="dim">своё заменится у {goods(n)}</small>}{link("не менять", () => skip(k))}</>;
  if (change.clear.includes(k)) return <><span className="sl-tag own">будет наследовать</span>{link("не менять", () => skip(k))}</>;
  return <><span className="sl-tag">не меняется</span>{link("изменить", () => open(k))}{n > 0 && link("наследовать", () => inherit(k))}</>;
 }
 return <Drawer title={`Изменить правила у ${goods(products.length)}`} label="Изменить правила товаров" busy={busy} onClose={onClose} head={<div className="sl-dsub">Меняются только те области, которые вы откроете</div>}
  footer={<>{products.some(p => ruleParts.some(k => p.rule[k])) && <button type="button" className="eq-btn danger" disabled={busy} title="Все свои правила выбранных товаров заменятся правилами классификатора" onClick={() => setChange({ set: {}, clear: ruleParts.filter(owners) })}>Наследовать всё</button>}
   <span className="sp" /><button type="button" className="eq-btn" disabled={busy} onClick={onClose}>Отмена</button>
   <button type="button" className="eq-btn pri" disabled={busy || !parts.length} title={parts.length ? undefined : "Откройте хотя бы одну область"} onClick={() => void save()}>{busy ? "Сохранение…" : "Сохранить"}</button></>}>
  <div className="eq-db-form sl-card">
   <div className="eq-sec"><span className="eq-sec-t">Правила</span>
    <div className="sl-rrows">{ruleParts.map(k => { const [t, s, c] = partTitles[k], own = Boolean(change.set[k]);
     return <div key={k} className={`sl-rrow${own ? "" : " sl-kept"}`} style={{ "--c": c } as CSSProperties}><div className="sl-rt"><b>{t}</b><small>{s}</small></div>
      <div className="sl-rb">{own ? <PartEditor part={k} name="bulk" rule={change.set} set={set} setup={setup} rules={rules} life={null} exampleLife={example} /> : current(k, change.clear.includes(k))}</div><div className="sl-rtag sl-btag">{tag(k)}</div></div>; })}</div>
    {warned.length > 0 && <div className="sl-note w"><b>Проверьте сроки у {goods(warned.length)}:</b>{warned.slice(0, WARNED).map(v => <div key={v.product.id}>• {displayName(v.product.name)}{v.product.shelf_life !== null && ` (${v.product.shelf_life} дн.)`}: {v.texts.join("; ")}</div>)}{warned.length > WARNED && <div>и ещё {warned.length - WARNED}</div>}</div>}
   </div>
   <div className="eq-sec"><span className="eq-sec-t">Выбранные товары</span>
    <div className="sl-chosen">{products.slice(0, LISTED).map(p => { const own = ruleParts.filter(k => p.rule[k]), level = p.parent_id ? tree.byID.get(p.parent_id) : undefined;
     return <div key={p.id}><span>{displayName(p.name)}<small>{p.shelf_life !== null ? `${p.shelf_life} дн.` : "без срока"} · {level ? nodeName(level) : "без классификатора"}</small></span>
      {own.length > 0 && <span className="sl-ownchip">свои: {own.map(partName).join(", ")}</span>}
      <button type="button" className="eq-btn ghost" disabled={busy} title="Убрать из выбранных" aria-label={`Убрать из выбранных: ${displayName(p.name)}`} onClick={() => { if (products.length === 1) onClose(); onRemove(p.id); }}>✕</button></div>; })}</div>
    {products.length > LISTED && <small className="dim">Показаны первые {LISTED} из {products.length}</small>}</div>
   {error && <p role="alert" className="eq-error">{error}</p>}
  </div>
 </Drawer>;
}
