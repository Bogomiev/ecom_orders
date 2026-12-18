"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { loadCatalogGroups, loadCatalogProducts, loadCategories, saveCategories } from "@/entities/product-catalog/api";
import { categoryTree, inCategories, levelCounts, readCategorySheet, type CategoryCatalog, type CategorySheet } from "@/entities/product-catalog/categories";
import { allFlags, barcodeOrder, catalogIndex, catalogProducts, groupCounts, isMarkingCode, markingName, ungroupedNode, type CatalogBarcode, type CatalogGroup, type CatalogProduct, type FlagFilter, type ProductFlagsFilter } from "@/entities/product-catalog/model";
import { readXlsxSheets } from "@/entities/sales-plan/xlsx";
import { branchIDs, hierarchyIndex, nodeName, nodePath, plural, treeRows } from "@/entities/storage-group/model";
import { RefreshButton } from "./admin-controls";
import "./store-directory.css";
import "./product-catalog.css";

const pageSize = 200;
// The hierarchy the page shows: the product hierarchy of 1C or the own one from a file (the choice kept in the browser).
type Mode = "1c" | "own";
const modeKey = "admin.products.hierarchy";
// The section opens after the access check, in the browser only.
const savedMode = (): Mode => { try { return typeof window !== "undefined" && window.localStorage.getItem(modeKey) === "own" ? "own" : "1c"; } catch { return "1c"; } };
// The filters of the flags: their names and the choices.
const flagFilters: [keyof ProductFlagsFilter, string, [FlagFilter, string][]][] = [
 ["inactive", "Активность", [["all", "Все"], ["no", "Активные"], ["yes", "Не активные"]]],
 ["archived", "Архив", [["all", "Все"], ["no", "Без архива"], ["yes", "Архив"]]],
];
const loadedAt = (v: string | null) => v ? new Date(v).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";
// A file read for a load: its name, the sheet of the catalog and how many of its products 1C has.
type Draft = CategorySheet & { file: string; known: number };

// The goods directory of the administration: the products of 1C in one of two hierarchies — the product hierarchy of 1C
// (read-only, from 1C) or the own one (Категория → Группа → Подгруппа from a file of Excel loaded here; a product is
// found in it by its code). A node shows its products with the nodes below it; «Без группы иерархии» — the products
// outside the hierarchy.
// A barcode of a product: the code (a long code of the marking — cut to a line, whole when the list is open), its unit
// with the ratio and «основной».
function Barcode({ b, full }: { b: CatalogBarcode; full: boolean }) {
 const mark = isMarkingCode(b);
 const unit = [b.unit, b.ratio !== 1 && `×${b.ratio}`].filter(Boolean).join(" ");
 return <div className={`pc-bc${mark ? " mark" : ""}${full ? " full" : ""}`}>
  <span className="pc-bc-v" title={b.barcode}>{b.barcode}</span>
  {full && <small>{[mark ? "код маркировки" : "", unit, b.isBase ? "основной" : ""].filter(Boolean).join(" · ")}</small>}
 </div>;
}

export function ProductCatalog() {
 const [mode, setMode] = useState<Mode>(savedMode);
 const [categories, setCategories] = useState<CategoryCatalog | null>(null);
 const [draft, setDraft] = useState<Draft | null>(null);
 const [busy, setBusy] = useState(false);
 const [notice, setNotice] = useState("");
 const input = useRef<HTMLInputElement>(null);
 const [products, setProducts] = useState<CatalogProduct[]>([]);
 const [groups, setGroups] = useState<CatalogGroup[]>([]);
 const [loading, setLoading] = useState(true);
 const [error, setError] = useState("");
 const [version, setVersion] = useState(0);
 const [open, setOpen] = useState<Set<string>>(new Set());
 const [group, setGroup] = useState("");
 const [query, setQuery] = useState("");
 const [flags, setFlags] = useState<ProductFlagsFilter>(allFlags);
 const [shown, setShown] = useState(pageSize);
 // The products whose barcodes are shown all.
 const [expanded, setExpanded] = useState<Set<string>>(new Set());
 // The list of the codes of the file that 1C has no product with (by the tile).
 const [showMissing, setShowMissing] = useState(false);
 const [copied, setCopied] = useState(false);
 const expand = (id: string) => setExpanded(v => { const next = new Set(v); if (next.has(id)) next.delete(id); else next.add(id); return next; });

 useEffect(() => {
  let active = true;
  Promise.all([loadCatalogProducts(), loadCatalogGroups(), loadCategories().catch(() => null)])
   .then(([p, g, c]) => { if (active) { setProducts(p); setGroups(g); setCategories(c); setError(""); } })
   .catch((e: Error) => { if (active) setError(e.message); })
   .finally(() => { if (active) setLoading(false); });
  return () => { active = false; };
 }, [version]);

 const own = mode === "own";
 const tree = useMemo(() => categoryTree(categories?.items ?? []), [categories]);
 const index = useMemo(() => own ? hierarchyIndex(tree.nodes) : catalogIndex(groups), [own, tree, groups]);
 const placed = useMemo(() => own ? inCategories(products, tree.leafOf) : products, [own, products, tree]);
 const counts = useMemo(() => groupCounts(placed, index), [placed, index]);
 const list = useMemo(() => catalogProducts(placed, index, group, query, flags), [placed, index, group, query, flags]);
 const inactive = useMemo(() => products.filter(p => p.inactive).length, [products]);
 const archived = useMemo(() => products.filter(p => p.archived).length, [products]);
 const filterFlags = (next: ProductFlagsFilter) => { setFlags(next); setShown(pageSize); };
 const levels = levelCounts(tree.nodes);
 const codes = useMemo(() => new Set(products.map(p => p.code)), [products]);
 const missingItems = useMemo(() => (categories?.items ?? []).filter(c => !codes.has(c.code)).sort((a, b) => a.code.localeCompare(b.code, "ru", { numeric: true })), [categories, codes]);
 const missing = missingItems.length;
 async function copyMissing() {
  try { await navigator.clipboard.writeText(missingItems.map(c => c.code).join("\n")); setCopied(true); window.setTimeout(() => setCopied(false), 2000); }
  catch { setError("Не удалось скопировать коды: браузер не дал доступ к буферу обмена"); }
 }
 const visible = list.slice(0, shown);
 const outside = counts.get(ungroupedNode) ?? 0;
 const outsideName = "Без группы иерархии";
 const choose = (id: string) => { setGroup(id); setShown(pageSize); };
 const toggle = (id: string) => setOpen(v => { const next = new Set(v); if (next.has(id)) next.delete(id); else next.add(id); return next; });
 const switchTo = (next: Mode) => { setMode(next); setGroup(""); setOpen(new Set()); setShown(pageSize); try { localStorage.setItem(modeKey, next); } catch { /* the choice is not kept */ } };
 const title = group === "" ? "Все товары" : group === ungroupedNode ? outsideName : nodePath(group, index);

 // A file of Excel: its sheet of the hierarchy is read and shown before it replaces the own hierarchy.
 async function read(file: File) {
  setNotice(""); setError("");
  try {
   const sheet = readCategorySheet(await readXlsxSheets(new Uint8Array(await file.arrayBuffer())));
   if (!sheet) throw new Error("в файле нет листа с колонками «Категория», «Группа», «Подгруппа» и «Код»");
   if (!sheet.items.length) throw new Error(`на листе «${sheet.sheet}» нет товаров с кодом и категорией`);
   setDraft({ ...sheet, file: file.name, known: sheet.items.filter(i => codes.has(i.code)).length });
  } catch (e) { setError(`Не удалось прочитать файл: ${e instanceof Error ? e.message : String(e)}`); }
 }
 async function load() {
  if (!draft) return;
  setBusy(true); setError("");
  try {
   const saved = await saveCategories(draft.file, draft.items);
   setCategories(saved); setDraft(null); setGroup(""); setOpen(new Set());
   setNotice(`Иерархия заменена: ${saved.items.length} ${plural(saved.items.length, "товар", "товара", "товаров")} из «${saved.file}».`);
  } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  finally { setBusy(false); }
 }
 const draftLevels = draft ? levelCounts(categoryTree(draft.items).nodes) : null;

 return <div className="admin-panel pc">
  <header className="pc-head">
   <div className="pc-tiles" aria-label="Счётчики товаров">
    <div className="pc-tile"><b>{products.length}</b><span>товаров из 1С</span></div>
    <button type="button" className={`pc-tile pc-tile-btn${flags.inactive === "yes" ? " on" : ""}`} title="Товары из группы «НЕИСПОЛЬЗУЕМЫЕ» иерархии 1С — показать их" onClick={() => filterFlags({ ...flags, inactive: flags.inactive === "yes" ? "all" : "yes" })}><b>{inactive}</b><span>не активных</span></button>
    <button type="button" className={`pc-tile pc-tile-btn${flags.archived === "yes" ? " on" : ""}`} title="Наименование в 1С начинается с $$$ или содержит $$$$ — показать их" onClick={() => filterFlags({ ...flags, archived: flags.archived === "yes" ? "all" : "yes" })}><b>{archived}</b><span>в архиве</span></button>
    {own ? <>
     <div className="pc-tile"><b>{levels.categories} · {levels.groups} · {levels.subgroups}</b><span>категорий · групп · подгрупп</span></div>
     <div className={`pc-tile${outside ? " w" : ""}`}><b>{outside}</b><span>без группы иерархии</span></div>
     {missing > 0 && <button type="button" className={`pc-tile pc-tile-btn w${showMissing ? " on" : ""}`} aria-expanded={showMissing} title="Коды из файла, которых нет среди товаров 1С — показать их" onClick={() => setShowMissing(v => !v)}><b>{missing}</b><span>кодов из файла нет в 1С</span></button>}
    </> : <>
     <div className="pc-tile"><b>{groups.length}</b><span>групп иерархии</span></div>
     <div className={`pc-tile${outside ? " w" : ""}`}><b>{outside}</b><span>без группы иерархии</span></div>
    </>}
   </div>
   <div className="admin-actions">
    <div className="sd-seg" role="radiogroup" aria-label="Иерархия товаров">
     <button type="button" role="radio" aria-checked={!own} className={own ? "" : "is-on"} onClick={() => switchTo("1c")}>Иерархия 1С</button>
     <button type="button" role="radio" aria-checked={own} className={own ? "is-on" : ""} onClick={() => switchTo("own")}>Своя иерархия</button>
    </div>
    {own && <button type="button" disabled={busy || loading} onClick={() => input.current?.click()}>Загрузить из Excel</button>}
    <input ref={input} type="file" hidden accept=".xlsx" onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void read(f); }} />
    <RefreshButton disabled={loading} onClick={() => { setLoading(true); setVersion(v => v + 1); }} />
   </div>
  </header>
  {error && <p role="alert" className="admin-error">{error}</p>}
  {notice && <p role="status" className="pc-info">{notice}</p>}
  {own && draft && draftLevels && <div className="pc-import" role="dialog" aria-label="Загрузка своей иерархии">
   <p><b>«{draft.file}»</b>, лист «{draft.sheet}»: {draft.items.length} {plural(draft.items.length, "товар", "товара", "товаров")} · {draftLevels.categories} категорий · {draftLevels.groups} групп · {draftLevels.subgroups} подгрупп.</p>
   <p>Есть в 1С: {draft.known}{draft.items.length > draft.known && <>, нет в 1С: {draft.items.length - draft.known}</>}.{draft.skipped > 0 && <> Пропущено строк без кода или категории: {draft.skipped}.</>}</p>
   {draft.conflicts.length > 0 && <p className="pc-warn">Коды в разных группах ({draft.conflicts.length}): {draft.conflicts.slice(0, 5).join(", ")}{draft.conflicts.length > 5 && "…"} — взята первая строка.</p>}
   <p className="pc-dim">Своя иерархия заменится целиком.</p>
   <div className="pc-import-actions"><button type="button" className="primary" disabled={busy} onClick={() => void load()}>{busy ? "Загрузка…" : "Заменить иерархию"}</button><button type="button" disabled={busy} onClick={() => setDraft(null)}>Отмена</button></div>
  </div>}
  {own && !loading && <p className="pc-info">{categories?.loaded_at ? <>Своя иерархия из «{categories.file || "файла"}», загружена {loadedAt(categories.loaded_at)}: {categories.items.length} {plural(categories.items.length, "товар", "товара", "товаров")}. Товары 1С находятся в ней по коду.</> : <>Своя иерархия ещё не загружена: нажмите «Загрузить из Excel» и выберите файл с колонками «Категория», «Группа», «Подгруппа» и «Код».</>}</p>}
  {own && showMissing && missing > 0 && <div className="pc-import pc-missing" role="region" aria-label="Коды из файла, которых нет в 1С">
   <div className="pc-missing-h"><b>Коды из файла, которых нет в 1С · {missing}</b><span className="pc-dim">товары с такими кодами не найдены среди карточек 1С — проверьте коды в файле</span><span className="pc-sp" />
    <button type="button" onClick={() => void copyMissing()}>{copied ? "Скопировано" : "Скопировать коды"}</button><button type="button" onClick={() => setShowMissing(false)}>Скрыть</button></div>
   <div className="files-table-wrap pc-missing-t"><table className="files-table">
    <thead><tr><th>Код</th><th>Категория › группа › подгруппа</th></tr></thead>
    <tbody>{missingItems.map(c => <tr key={c.code}><td className="pc-code">{c.code}</td><td className="pc-path">{[c.category, c.group, c.subgroup].filter(Boolean).join(" › ")}</td></tr>)}</tbody>
   </table></div>
  </div>}
  {!own && !loading && products.length > 0 && outside === products.length && groups.length > 0 && <p className="pc-note">1С пока не передаёт группу иерархии у товаров: все товары — «Без группы иерархии». Иерархия появится у товаров, когда 1С начнёт её передавать.</p>}
  <div className="pc-body">
   <nav className="pc-tree" aria-label="Иерархия товаров">
    <div className="pc-tree-bar"><b>{own ? "Своя иерархия" : "Иерархия 1С"}</b><button type="button" className="sd-link" disabled={!index.byID.size} onClick={() => setOpen(new Set(branchIDs(index)))}>раскрыть</button><button type="button" className="sd-link" disabled={!open.size} onClick={() => setOpen(new Set())}>свернуть</button></div>
    <button type="button" className={`pc-node${group === "" ? " on" : ""}`} onClick={() => choose("")}><span className="pc-car-sp" /><span className="pc-nm">Все товары</span><span className="pc-n">{products.length}</span></button>
    {treeRows(index, open).map(({ node, depth, leaf }) => <div key={node.id} className={`pc-node${group === node.id ? " on" : ""}${node.marked ? " off" : ""}`} style={{ "--ind": depth } as CSSProperties}>
     {leaf ? <span className="pc-car-sp" /> : <button type="button" className={`pc-car${open.has(node.id) ? " open" : ""}`} aria-expanded={open.has(node.id)} aria-label={`${open.has(node.id) ? "Свернуть" : "Раскрыть"} «${nodeName(node)}»`} onClick={() => toggle(node.id)}>›</button>}
     <button type="button" className="pc-pick" title={node.marked ? "Помечена на удаление в 1С" : node.code || nodeName(node)} onClick={() => choose(node.id)}><span className="pc-nm">{nodeName(node)}</span><span className="pc-n">{counts.get(node.id) ?? 0}</span></button>
    </div>)}
    {outside > 0 && <button type="button" className={`pc-node pc-out${group === ungroupedNode ? " on" : ""}`} onClick={() => choose(ungroupedNode)}><span className="pc-car-sp" /><span className="pc-nm">{outsideName}</span><span className="pc-n">{outside}</span></button>}
    {!loading && !index.byID.size && <p className="pc-empty">{own ? "Своя иерархия ещё не загружена." : "Иерархии пока нет: она приходит из 1С вместе с товарами."}</p>}
   </nav>
   <section className="pc-list" aria-label="Товары">
    <div className="pc-list-bar"><h3 title={title}>{title}</h3><input className="sd-search" type="search" aria-label="Поиск товаров" placeholder="Название, код или штрихкод" value={query} onChange={e => { setQuery(e.target.value); setShown(pageSize); }} />
     {flagFilters.map(([key, label, choices]) => <select key={key} className="sd-search pc-flag-filter" aria-label={label} title={label} value={flags[key]} onChange={e => filterFlags({ ...flags, [key]: e.target.value as FlagFilter })}>
      {choices.map(([value, name]) => <option key={value} value={value}>{value === "all" ? `${label}: все` : name}</option>)}</select>)}<span className="pc-count">{list.length} {plural(list.length, "товар", "товара", "товаров")}</span></div>
    <div className="files-table-wrap admin-scroll-table" role="region" aria-label="Список товаров" tabIndex={0}>
     <table className="files-table pc-table">
      <thead><tr><th>Код</th><th>Наименование</th>{group === "" && <th>Группа иерархии</th>}<th>Признаки</th><th title="Товар из группы «НЕИСПОЛЬЗУЕМЫЕ» иерархии 1С">Не активный</th><th title="Наименование в 1С начинается с $$$ или содержит $$$$">Архив</th><th>Штрихкоды</th></tr></thead>
      <tbody>
       {loading && !products.length ? <tr><td colSpan={7}><span role="status">Загрузка…</span></td></tr> : visible.map(p => { const codes = barcodeOrder(p.barcodes), open = expanded.has(p.id); return <tr key={p.id} className={p.marked ? "off" : ""}>
        <td className="pc-code">{p.code}</td>
        <td><b>{p.name}</b>{p.marked && <small className="pc-del">помечен на удаление в 1С</small>}</td>
        {group === "" && <td className="pc-path">{index.byID.has(p.parent_id) ? nodePath(p.parent_id, index) : <span className="pc-dim">—</span>}</td>}
        <td><span className="pc-flags">{p.isWeight && <span className="sd-chip">весовой</span>}{p.isThermalMode && <span className="sd-chip">❄ терморежим</span>}{markingName(p.markingType) && <span className="sd-chip">{markingName(p.markingType)}</span>}</span></td>
        <td>{p.inactive ? <span className="sd-chip pc-flag-off">не активный</span> : <span className="pc-dim">—</span>}</td>
        <td>{p.archived ? <span className="sd-chip pc-flag-arch">архив</span> : <span className="pc-dim">—</span>}</td>
        <td className="pc-codes">{codes.length ? <>
         {(open ? codes : codes.slice(0, 1)).map((b, i) => <Barcode key={`${b.barcode}-${i}`} b={b} full={open} />)}
         {codes.length > 1 && <button type="button" className="sd-link pc-more-codes" aria-expanded={open} onClick={() => expand(p.id)}>{open ? "свернуть" : `ещё ${codes.length - 1} ${plural(codes.length - 1, "штрихкод", "штрихкода", "штрихкодов")}`}</button>}
        </> : <span className="pc-dim">—</span>}</td>
       </tr>; })}
       {!loading && !list.length && <tr><td colSpan={7} className="files-empty">Ничего не нашли</td></tr>}
      </tbody>
     </table>
    </div>
    {list.length > visible.length && <div className="pc-more"><span>Показано {visible.length} из {list.length}</span><button type="button" onClick={() => setShown(v => v + pageSize)}>Показать ещё {Math.min(pageSize, list.length - visible.length)}</button></div>}
   </section>
  </div>
 </div>;
}
