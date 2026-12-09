"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { loadCatalogGroups, loadCatalogProducts } from "@/entities/product-catalog/api";
import { catalogIndex, catalogProducts, groupCounts, markingName, ungroupedNode, type CatalogGroup, type CatalogProduct } from "@/entities/product-catalog/model";
import { branchIDs, nodeName, nodePath, plural, treeRows } from "@/entities/storage-group/model";
import { RefreshButton } from "./admin-controls";
import "./store-directory.css";
import "./product-catalog.css";

const pageSize = 200;

// The goods directory of the administration: the product hierarchy of 1C and the products in it (read-only — both come
// from 1C). A group shows its products with the groups below it; «Без группы» — the products outside the hierarchy.
export function ProductCatalog() {
 const [products, setProducts] = useState<CatalogProduct[]>([]);
 const [groups, setGroups] = useState<CatalogGroup[]>([]);
 const [loading, setLoading] = useState(true);
 const [error, setError] = useState("");
 const [version, setVersion] = useState(0);
 const [open, setOpen] = useState<Set<string>>(new Set());
 const [group, setGroup] = useState("");
 const [query, setQuery] = useState("");
 const [shown, setShown] = useState(pageSize);

 useEffect(() => {
  let active = true;
  Promise.all([loadCatalogProducts(), loadCatalogGroups()])
   .then(([p, g]) => { if (active) { setProducts(p); setGroups(g); setError(""); } })
   .catch((e: Error) => { if (active) setError(e.message); })
   .finally(() => { if (active) setLoading(false); });
  return () => { active = false; };
 }, [version]);

 const index = useMemo(() => catalogIndex(groups), [groups]);
 const counts = useMemo(() => groupCounts(products, index), [products, index]);
 const list = useMemo(() => catalogProducts(products, index, group, query), [products, index, group, query]);
 const visible = list.slice(0, shown);
 const outside = counts.get(ungroupedNode) ?? 0;
 const choose = (id: string) => { setGroup(id); setShown(pageSize); };
 const toggle = (id: string) => setOpen(v => { const next = new Set(v); if (next.has(id)) next.delete(id); else next.add(id); return next; });
 const title = group === "" ? "Все товары" : group === ungroupedNode ? "Без группы иерархии" : nodePath(group, index);

 return <div className="admin-panel pc">
  <header className="pc-head">
   <div className="pc-tiles" aria-label="Счётчики товаров">
    <div className="pc-tile"><b>{products.length}</b><span>товаров из 1С</span></div>
    <div className="pc-tile"><b>{groups.length}</b><span>групп иерархии</span></div>
    <div className={`pc-tile${outside ? " w" : ""}`}><b>{outside}</b><span>без группы иерархии</span></div>
   </div>
   <div className="admin-actions"><RefreshButton disabled={loading} onClick={() => { setLoading(true); setVersion(v => v + 1); }} /></div>
  </header>
  {error && <p role="alert" className="admin-error">{error}</p>}
  {!loading && products.length > 0 && outside === products.length && groups.length > 0 && <p className="pc-note">1С пока не передаёт группу иерархии у товаров: все товары — «Без группы иерархии». Иерархия появится у товаров, когда 1С начнёт её передавать.</p>}
  <div className="pc-body">
   <nav className="pc-tree" aria-label="Иерархия товаров">
    <div className="pc-tree-bar"><b>Иерархия</b><button type="button" className="sd-link" disabled={!groups.length} onClick={() => setOpen(new Set(branchIDs(index)))}>раскрыть</button><button type="button" className="sd-link" disabled={!open.size} onClick={() => setOpen(new Set())}>свернуть</button></div>
    <button type="button" className={`pc-node${group === "" ? " on" : ""}`} onClick={() => choose("")}><span className="pc-car-sp" /><span className="pc-nm">Все товары</span><span className="pc-n">{products.length}</span></button>
    {treeRows(index, open).map(({ node, depth, leaf }) => <div key={node.id} className={`pc-node${group === node.id ? " on" : ""}${node.marked ? " off" : ""}`} style={{ "--ind": depth } as CSSProperties}>
     {leaf ? <span className="pc-car-sp" /> : <button type="button" className={`pc-car${open.has(node.id) ? " open" : ""}`} aria-expanded={open.has(node.id)} aria-label={`${open.has(node.id) ? "Свернуть" : "Раскрыть"} «${nodeName(node)}»`} onClick={() => toggle(node.id)}>›</button>}
     <button type="button" className="pc-pick" title={node.marked ? "Помечена на удаление в 1С" : node.code} onClick={() => choose(node.id)}><span className="pc-nm">{nodeName(node)}</span><span className="pc-n">{counts.get(node.id) ?? 0}</span></button>
    </div>)}
    {outside > 0 && <button type="button" className={`pc-node pc-out${group === ungroupedNode ? " on" : ""}`} onClick={() => choose(ungroupedNode)}><span className="pc-car-sp" /><span className="pc-nm">Без группы иерархии</span><span className="pc-n">{outside}</span></button>}
    {!loading && !groups.length && <p className="pc-empty">Иерархии пока нет: она приходит из 1С вместе с товарами.</p>}
   </nav>
   <section className="pc-list" aria-label="Товары">
    <div className="pc-list-bar"><h3 title={title}>{title}</h3><input className="sd-search" type="search" aria-label="Поиск товаров" placeholder="Название, код или штрихкод" value={query} onChange={e => { setQuery(e.target.value); setShown(pageSize); }} /><span className="pc-count">{list.length} {plural(list.length, "товар", "товара", "товаров")}</span></div>
    <div className="files-table-wrap admin-scroll-table" role="region" aria-label="Список товаров" tabIndex={0}>
     <table className="files-table pc-table">
      <thead><tr><th>Код</th><th>Наименование</th>{group === "" && <th>Группа иерархии</th>}<th>Признаки</th><th>Штрихкоды</th></tr></thead>
      <tbody>
       {loading && !products.length ? <tr><td colSpan={5}><span role="status">Загрузка…</span></td></tr> : visible.map(p => { const codes = p.barcodes ?? [], base = codes.find(b => b.isBase) ?? codes[0]; return <tr key={p.id} className={p.marked ? "off" : ""}>
        <td className="pc-code">{p.code}</td>
        <td><b>{p.name}</b>{p.marked && <small className="pc-del">помечен на удаление в 1С</small>}</td>
        {group === "" && <td className="pc-path">{index.byID.has(p.parent_id) ? nodePath(p.parent_id, index) : <span className="pc-dim">—</span>}</td>}
        <td><span className="pc-flags">{p.isWeight && <span className="sd-chip">весовой</span>}{p.isThermalMode && <span className="sd-chip">❄ терморежим</span>}{markingName(p.markingType) && <span className="sd-chip">маркировка: {markingName(p.markingType)}</span>}</span></td>
        <td className="pc-codes">{base ? <>{base.barcode}{codes.length > 1 && <small> и ещё {codes.length - 1}</small>}</> : <span className="pc-dim">—</span>}</td>
       </tr>; })}
       {!loading && !list.length && <tr><td colSpan={5} className="files-empty">Ничего не нашли</td></tr>}
      </tbody>
     </table>
    </div>
    {list.length > visible.length && <div className="pc-more"><span>Показано {visible.length} из {list.length}</span><button type="button" onClick={() => setShown(v => v + pageSize)}>Показать ещё {Math.min(pageSize, list.length - visible.length)}</button></div>}
   </section>
  </div>
 </div>;
}
