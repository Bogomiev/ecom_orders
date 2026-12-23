"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { nodeName, nodePath, type HierarchyIndex } from "../storage-group/model";
import { ALL, OUTSIDE, classifierHit, classifierPath, classifierRows } from "./model";
import "./classifier.css";

// The filter by a classifier of the prototype «АРМ товароведа» («Правила и сроки»), one for every page.
type TreeProps = {
 index: HierarchyIndex; value: string; onChange: (id: string) => void;
 // The products of the nodes (ALL and OUTSIDE too); warn — those of them that need attention (red), warnTitle — why.
 counts: Map<string, number>; warn?: Map<string, number>; warnTitle?: string;
 allName?: string; outsideName?: string;
};

function Found({ name, query }: { name: string; query: string }) {
 const hit = classifierHit(name, query);
 return hit ? <>{name.slice(0, hit[0])}<mark>{name.slice(hit[0], hit[1])}</mark>{name.slice(hit[1])}</> : name;
}
const turned = (set: Set<string>, id: string) => { const next = new Set(set); if (next.has(id)) next.delete(id); else next.add(id); return next; };

// The tree with its search: the arrow opens a level, the name chooses it with everything below. The arrow keys move over
// the rows (up from the first one — to the search), left and right close and open.
export function ClassifierTree({ index, value, onChange, counts, warn, warnTitle, allName = "Весь классификатор", outsideName = "Без классификатора", expanded, onExpanded, autoFocus }: TreeProps & {
 expanded: Set<string>; onExpanded: (v: Set<string>) => void; autoFocus?: boolean;
}) {
 const [query, setQuery] = useState("");
 const [flipped, setFlipped] = useState<Set<string>>(new Set());
 const box = useRef<HTMLDivElement>(null);
 const searching = query.trim() !== "";
 const rows = useMemo(() => classifierRows(index, query, searching ? flipped : expanded), [index, query, searching, flipped, expanded]);
 const toggle = (id: string) => { if (searching) setFlipped(turned(flipped, id)); else onExpanded(turned(expanded, id)); };
 useEffect(() => { if (autoFocus) box.current?.querySelector(".clf-row.on")?.scrollIntoView({ block: "nearest" }); }, [autoFocus]);
 function keys(e: KeyboardEvent<HTMLDivElement>) {
  const items = [...e.currentTarget.querySelectorAll<HTMLButtonElement>(".clf-i")], at = items.indexOf(document.activeElement as HTMLButtonElement);
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
   e.preventDefault();
   const next = at + (e.key === "ArrowDown" ? 1 : -1);
   if (next < 0) e.currentTarget.querySelector<HTMLInputElement>(".clf-q")?.focus(); else items[Math.min(next, items.length - 1)]?.focus();
  } else if (at >= 0 && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
   const open = items[at].getAttribute("aria-expanded");
   if (open === null) return;
   e.preventDefault();
   if ((open === "true") !== (e.key === "ArrowRight")) toggle(items[at].dataset.id!);
  }
 }
 const item = (id: string, name: string, depth: number, branch = false, open = false, marked = false) => {
  const n = counts.get(id) ?? 0, w = warn?.get(id) ?? 0;
  return <div key={id} className={`clf-row${depth ? "" : " root"}${value === id ? " on" : ""}${marked ? " off" : ""}${n ? "" : " none"}`} style={{ "--depth": depth } as CSSProperties}>
   {branch ? <button type="button" className={`clf-x${open ? " open" : ""}`} tabIndex={-1} aria-label={`${open ? "Свернуть" : "Развернуть"}: ${name}`} onClick={() => toggle(id)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg></button> : <span className="clf-x" />}
   <button type="button" className="clf-i" role="treeitem" aria-level={depth + 1} aria-selected={value === id} aria-expanded={branch ? open : undefined} data-id={id} title={marked ? "Помечена на удаление в 1С" : undefined} onClick={() => onChange(id)}>
    <span><Found name={name} query={query} /></span>{w > 0 && <i title={warnTitle && `${warnTitle}: ${w}`}>{w}</i>}<b>{n}</b></button>
  </div>;
 };
 const outside = (counts.get(OUTSIDE) ?? 0) > 0 && (!searching || classifierHit(outsideName, query) !== null);
 return <div ref={box} className="clf-tree" onKeyDown={keys}>
  <input type="search" className="clf-q" placeholder="Найти категорию, группу, подгруппу" aria-label="Найти в классификаторе" autoComplete="off" autoFocus={autoFocus} value={query} onChange={e => { setQuery(e.target.value); setFlipped(new Set()); }} />
  <div className="clf-list" role="tree" aria-label="Классификатор">
   {!searching && item(ALL, allName, 0)}
   {rows.map(r => item(r.node.id, nodeName(r.node), r.depth, r.branch, r.open, r.node.marked))}
   {outside && item(OUTSIDE, outsideName, 0)}
   {searching && !rows.length && !outside && <p className="clf-empty">Ничего не найдено</p>}
  </div>
 </div>;
}

// The button of a toolbar with the tree in a popover; ✕ takes the choice off.
export function ClassifierFilter(props: TreeProps) {
 const { index, value, onChange, allName = "Весь классификатор", outsideName = "Без классификатора" } = props;
 const [open, setOpen] = useState(false);
 const [expanded, setExpanded] = useState<Set<string>>(new Set());
 const box = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null);
 useEffect(() => {
  if (!open) return;
  const outside = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
  const close = () => setOpen(false);
  document.addEventListener("pointerdown", outside);
  window.addEventListener("blur", close);
  return () => { document.removeEventListener("pointerdown", outside); window.removeEventListener("blur", close); };
 }, [open]);
 function show() {
  // The levels above the chosen one are open, so it is seen.
  if (!open && value !== ALL) setExpanded(new Set([...expanded, ...classifierPath(value, index).map(n => n.id)]));
  setOpen(!open);
 }
 const choose = (id: string) => { setOpen(false); onChange(id); button.current?.focus(); };
 const node = index.byID.get(value), name = value === ALL ? allName : value === OUTSIDE ? outsideName : node ? nodeName(node) : allName;
 return <div ref={box} className="clf" onKeyDown={e => { if (open && e.key === "Escape") { e.stopPropagation(); setOpen(false); button.current?.focus(); } }}
  onBlur={e => { if (open && e.relatedTarget && !box.current?.contains(e.relatedTarget)) setOpen(false); }}>
  <button ref={button} type="button" className={`clf-b${value === ALL ? "" : " on"}`} aria-haspopup="tree" aria-expanded={open} title={node ? nodePath(value, index) : value === OUTSIDE ? outsideName : "Выбрать категорию, группу или подгруппу"} onClick={show}>
   <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="7" height="5" rx="1.2" /><rect x="14" y="9.5" width="7" height="5" rx="1.2" /><rect x="14" y="16.5" width="7" height="5" rx="1.2" /><path d="M6.5 8v11H14M6.5 12H14" /></svg><span>{name}</span></button>
  {value !== ALL && <button type="button" className="clf-c" title="Показать весь классификатор" aria-label="Сбросить выбор классификатора" onClick={() => choose(ALL)}>✕</button>}
  {open && <div className="clf-pop" role="dialog" aria-label="Классификатор товаров"><ClassifierTree {...props} onChange={choose} expanded={expanded} onExpanded={setExpanded} autoFocus /></div>}
 </div>;
}
