"use client";
import { useEffect, useMemo, useState, type CSSProperties, type FormEvent } from "react";
import { typeCode, typeGroup, typeSuits, whyNot, formatRange, type EquipmentType } from "@/entities/equipment-type/model";
import { createStorageGroup, deleteStorageGroup, loadStorageHierarchy, loadStorageProducts, saveStorageGroup, setHierarchyStorageGroup, setProductsStorageGroup } from "@/entities/storage-group/api";
import { assortmentCounts, branchIDs, draftConditions, groupAbove, groupAsInput, filterProducts, groupDraft, groupInput, hierarchyFilter, hierarchyIndex, hierarchyStats, levelName, maxGroupNameLength, maxGroupNoteLength, nodeGroup, nodeName, nodePath, plural, productChoice, storageConditions, storageIconKeys, storageIcons, subtree, treeRows, type GroupDraft, type GroupFilter, type HierarchyNode, type ProductChoice, type StorageGroup, type StorageProduct } from "@/entities/storage-group/model";
import { Drawer } from "./drawer";
import { GroupBadge, Help, StorageIconView, TypeBadge } from "./equipment-ui";

type Tab = "groups" | "hierarchy" | "products";
type Editor = { group: StorageGroup | null; draft: GroupDraft; confirmDelete: boolean };
// A long catalog is shown in pages; the filters and the selection work on the whole list.
const pageSize = 200;
// The choice of a group of products in a select: a group id, "inherit" (by the hierarchy) or "none".
const choiceValue = (c: ProductChoice) => String(c);
const parseChoice = (v: string): ProductChoice => v === "inherit" || v === "none" ? v : Number(v);

// «Группы хранения» of the equipment prototype: the groups with the equipment types allowed for them (set by hand in
// the compatibility table; a type that does not suit by temperature is marked) and their default type, and the
// storage group of the products. The groups and types come from the page; the products are loaded here.
export function StorageGroups({ groups, types, loading: dataLoading, reload }: { groups: StorageGroup[]; types: EquipmentType[]; loading: boolean; reload: () => Promise<void> }) {
 const [products, setProducts] = useState<StorageProduct[]>([]);
 const [nodes, setNodes] = useState<HierarchyNode[]>([]);
 const [open, setOpen] = useState<Set<string>>(new Set());
 const [nodeFilter, setNodeFilter] = useState("");
 const [tab, setTab] = useState<Tab>("groups");
 const [query, setQuery] = useState("");
 const [groupFilter, setGroupFilter] = useState<GroupFilter>("all");
 const [activeOnly, setActiveOnly] = useState(true);
 const [selected, setSelected] = useState<Set<string>>(new Set());
 const [bulkGroup, setBulkGroup] = useState("");
 const [shown, setShown] = useState(pageSize);
 const [loading, setLoading] = useState(true);
 const [busy, setBusy] = useState(false);
 const [error, setError] = useState("");
 const [version, setVersion] = useState(0);
 const [editor, setEditor] = useState<Editor | null>(null);
 const [editorError, setEditorError] = useState("");
 const [toast, setToast] = useState("");

 useEffect(() => {
  let active = true;
  // The own product hierarchy, loaded in the administration (an RMS before it has none: the page works without it).
  Promise.all([loadStorageProducts(), loadStorageHierarchy().catch(() => [] as HierarchyNode[])])
   .then(([p, h]) => { if (active) { setProducts(p); setNodes(h); setError(""); } })
   .catch(e => { if (active) setError((e as Error).message); })
   .finally(() => { if (active) setLoading(false); });
  return () => { active = false; };
 }, [version]);
 useEffect(() => {
  if (!toast) return;
  const timer = setTimeout(() => setToast(""), 2600);
  return () => clearTimeout(timer);
 }, [toast]);
 const refresh = () => { setLoading(true); setVersion(v => v + 1); void reload(); };
 const reloadGroups = () => reload().catch(e => setError((e as Error).message));
 const typeByID = new Map(types.map(t => [t.id, t]));
 const badge = (t: EquipmentType) => <TypeBadge type={t} group={typeGroup(t, groups)} code={typeCode(t, types, groups)} />;
 // Only trade equipment is allowed for storage groups.
 const tradeTypes = types.filter(t => (t.kind ?? "trade") === "trade");
 async function changeGroup(group: StorageGroup, patch: { type_ids?: number[]; default_type_id?: number | null }, text: string) {
  if (busy) return;
  setBusy(true); setError("");
  try { await saveStorageGroup(group.id, groupAsInput(group, patch)); await reload(); setToast(text); }
  catch (e) { setError((e as Error).message); } finally { setBusy(false); }
 }
 const setDefaultType = (group: StorageGroup, typeID: number) => changeGroup(group, { default_type_id: typeID }, `«${group.name}»: по умолчанию — ${typeByID.get(typeID)?.name ?? ""}`);
 // A cell of the compatibility table: allows a type for a group or takes it away (with the default, when it was).
 function toggleType(group: StorageGroup, type: EquipmentType, on: boolean) {
  const ids = on ? [...group.type_ids, type.id] : group.type_ids.filter(id => id !== type.id);
  const lostDefault = !on && group.default_type_id === type.id;
  void changeGroup(group, { type_ids: ids, ...(lostDefault ? { default_type_id: null } : {}) }, on ? `«${type.name}» допустим для «${group.name}»` : `«${type.name}» убран из «${group.name}»${lostDefault ? " — группа без типа по умолчанию" : ""}`);
 }

 const byID = new Map(groups.map(g => [g.id, g]));
 const index = useMemo(() => hierarchyIndex(nodes, true), [nodes]);
 const stats = useMemo(() => hierarchyStats(products, index), [products, index]);
 const linked = useMemo(() => products.some(p => p.hierarchy_id), [products]);
 const counts = assortmentCounts(products);
 const nodeSet = useMemo(() => nodeFilter ? subtree(nodeFilter, index) : null, [nodeFilter, index]);
 const filterLevels = useMemo(() => hierarchyFilter(nodeFilter, index), [nodeFilter, index]);
 const rows = filterProducts(products, { query, group: groupFilter, activeOnly, nodes: nodeSet });
 const visible = rows.slice(0, shown);
 const selection = products.filter(p => selected.has(p.id));
 const allSelected = rows.length > 0 && rows.every(p => selected.has(p.id));
 const ungroupedAll = products.filter(p => p.storage_group_id === null && (!activeOnly || p.active)).length;
 function changeFilter(next: () => void) { next(); setShown(pageSize); }
 const toggle = (id: string, on: boolean) => setSelected(current => { const next = new Set(current); if (on) next.add(id); else next.delete(id); return next; });

 async function assign(ids: string[], choice: ProductChoice) {
  if (!ids.length || busy) return;
  setBusy(true); setError("");
  try {
   await setProductsStorageGroup(ids, choice);
   const set = new Set(ids);
   setProducts(current => current.map(p => set.has(p.id) ? { ...p, own: choice !== "inherit", storage_group_id: choice === "inherit" ? p.hierarchy_group_id ?? null : choice === "none" ? null : choice } : p));
   const n = ids.length, what = `${n} ${plural(n, "товару", "товарам", "товарам")}`, name = typeof choice === "number" ? byID.get(choice)?.name ?? "" : "";
   setToast(choice === "inherit" ? (n > 1 ? `Группа по иерархии товаров — ${what}` : "Группа хранения — по иерархии товаров") : choice === "none" ? `Группа хранения снята у ${n} ${plural(n, "товара", "товаров", "товаров")}` : n > 1 ? `«${name}» назначена ${what}` : `Группа хранения: «${name}»`);
   if (ids.length > 1) setSelected(new Set());
   void reloadGroups();
  } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
 }

 // The own product hierarchy: the tree, the figures of the nodes, the products of the chosen node.
 async function assignNode(node: HierarchyNode, groupID: number | null) {
  if (busy) return;
  setBusy(true); setError("");
  try {
   await setHierarchyStorageGroup([node.id], groupID);
   const [p, h] = await Promise.all([loadStorageProducts(), loadStorageHierarchy()]);
   setProducts(p); setNodes(h);
   setToast(groupID === null ? `«${nodeName(node)}»: группа — как выше` : `«${nodeName(node)}»: по умолчанию — ${byID.get(groupID)?.name ?? ""}`);
   void reloadGroups();
  } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
 }
 const toggleNode = (id: string) => setOpen(current => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });

 function openEditor(group: StorageGroup | null) { setEditorError(""); setEditor({ group, draft: groupDraft(group ?? undefined), confirmDelete: false }); }
 const updateDraft = (patch: Partial<GroupDraft>) => setEditor(v => v && { ...v, draft: { ...v.draft, ...patch } });
 async function saveGroup(e?: FormEvent) {
  e?.preventDefault();
  if (!editor || busy) return;
  const result = groupInput(editor.draft, groups, editor.group?.id ?? null);
  if ("error" in result) { setEditorError(result.error); return; }
  const chosen = result.input.default_type_id === null ? undefined : typeByID.get(result.input.default_type_id);
  if (result.input.default_type_id !== null && !chosen) { setEditorError("Выберите тип оборудования по умолчанию."); return; }
  setBusy(true); setEditorError("");
  try {
   if (editor.group) await saveStorageGroup(editor.group.id, result.input); else await createStorageGroup(result.input);
   setEditor(null); setToast(editor.group ? "Группа хранения сохранена" : `Группа «${result.input.name}» создана`);
   await reloadGroups();
  } catch (e) { setEditorError((e as Error).message); } finally { setBusy(false); }
 }
 async function removeGroup() {
  const group = editor?.group;
  if (!group || busy) return;
  setBusy(true); setEditorError("");
  try {
   await deleteStorageGroup(group.id);
   setProducts(current => current.map(p => p.storage_group_id === group.id ? { ...p, storage_group_id: null } : p));
   if (groupFilter === group.id) setGroupFilter("all");
   setEditor(null); setToast(`Группа «${group.name}» удалена`);
   await reloadGroups();
  } catch (e) { setEditorError((e as Error).message); } finally { setBusy(false); }
 }

 const summary = <div className="eq-tiles">
  <div className="eq-tile"><span className="l">Товаров в активном ассортименте</span><span className="v">{counts.active}</span><span className="s">всего карточек {counts.all}</span></div>
  <div className="eq-tile g"><span className="l">С группой хранения</span><span className="v">{counts.grouped}</span><span className="s">{counts.active ? Math.round(counts.grouped / counts.active * 100) : 0}% активного ассортимента</span></div>
  <button type="button" className={`eq-tile click ${counts.ungrouped ? "w" : "g"}`} onClick={() => { setTab("products"); changeFilter(() => { setGroupFilter("none"); setActiveOnly(true); }); }}><span className="l">Без группы хранения</span><span className="v">{counts.ungrouped}</span><span className="s">{counts.ungrouped ? "не попадут ни на одно оборудование — назначить →" : "все товары распределены"}</span></button>
 </div>;
 const tabs = <div className="eq-seg eq-tabs" role="group" aria-label="Разделы групп хранения">
  <button type="button" className={tab === "groups" ? "on" : ""} aria-pressed={tab === "groups"} onClick={() => setTab("groups")}>Группы хранения <span className="dim">{groups.length}</span></button>
  <button type="button" className={tab === "hierarchy" ? "on" : ""} aria-pressed={tab === "hierarchy"} onClick={() => setTab("hierarchy")}>По иерархии товаров <span className="dim">{index.children.get(null)?.length ?? 0}</span></button>
  <button type="button" className={tab === "products" ? "on" : ""} aria-pressed={tab === "products"} onClick={() => setTab("products")}>Товары <span className="dim">{products.length}</span></button>
 </div>;
 const draft = editor?.draft;

 return <>
  {tab === "groups" ? <div className="eq-head"><div><h1>Группы хранения <Help>
    <p><b>Группа хранения</b> описывает условия, в которых должен храниться товар: допустимую температуру или «без охлаждения» (сухая полка).</p>
    <p>Нажмите на группу, чтобы открыть её карточку: там меняются иконка, название, описание и условия, там же группу можно удалить — её товары останутся без группы.</p>
    <p><b>Допустимые типы оборудования</b> отмечаются вручную галочками в таблице совместимости (или в карточке типа): товары группы можно держать на этом оборудовании. Только торговое оборудование.</p>
    <p>По температуре тип подходит группе, если весь его допустимый диапазон лежит внутри условий хранения (группе без охлаждения — типы без режима). Отмеченный, но не подходящий по температуре тип выделен жёлтым и помечен «не по температуре».</p>
    <p><b>Тип по умолчанию</b> (★) — к оборудованию какого типа товары группы привязываются в торговой точке; он всегда среди допустимых. Нажмите ☆ у отмеченного типа, чтобы сделать его основным.</p>
   </Help></h1></div><span className="sp" /><button type="button" className="eq-btn pri" disabled={busy || dataLoading} onClick={() => openEditor(null)}>+ Добавить группу</button></div>
   : tab === "hierarchy" ? <div className="eq-head"><div><h1>Группы хранения по иерархии товаров <Help>
    <p><b>Иерархия товаров</b> — категории, товарные группы и подгруппы из файла, загруженного в Администрировании → Товары (не иерархия 1С).</p>
    <p>Задайте группу хранения по умолчанию у любого уровня. Товар берёт её с ближайшего уровня выше, у которого она задана; уровни ниже — тоже, пока у них не задана своя («Как выше»).</p>
    <p>Товар попадает в иерархию по своему коду из файла и сразу получает группу хранения своего уровня. После новой загрузки файла группы по умолчанию сохраняются у уровней с теми же названиями. Если у товара группа задана вручную (на вкладке «Товары»), она важнее иерархии.</p>
    <p><b>Вручную</b> — товары, у которых группа задана вручную и отличается от иерархии; <b>Без группы</b> — товары активного ассортимента без группы хранения.</p>
   </Help></h1></div></div>
   : <div className="eq-head"><div><h1>Товары и группы хранения <Help>
    <p><b>Товары</b> — карточки из 1С. <b>Активный ассортимент</b> — товары с остатком больше нуля хотя бы в одном магазине.</p>
    <p>Группа одного товара меняется прямо в строке. Отметьте товары галочками или отфильтруйте их (в том числе по иерархии товаров) и назначьте группу сразу всем.</p>
    <p><b>По иерархии</b> — товар берёт группу своей группы иерархии товаров; группа, заданная вручную, важнее иерархии; «не задана» — у товара нет группы, что бы ни давала иерархия.</p>
    <p><b>Терморежим</b> — признак товара из 1С, подсказка при выборе группы.</p>
   </Help></h1></div></div>}
  {summary}{tabs}
  {error && <p role="alert" className="eq-error">{error}</p>}
  {tab === "groups" ? <div className="eq-card"><div className="eq-tw"><table className="eq-t">
   <thead><tr><th>Группа хранения</th><th>Условия хранения</th><th>Тип по умолчанию</th><th>Допустимые типы оборудования</th><th className="r" title="Товары активного ассортимента">В ассортименте</th></tr></thead>
   <tbody>{groups.map(g => { const def = g.default_type_id === null ? undefined : typeByID.get(g.default_type_id), ok = types.filter(t => g.type_ids.includes(t.id)); return <tr key={g.id} className={`row${editor?.group?.id === g.id ? " selrow" : ""}`} tabIndex={0} onClick={() => openEditor(g)} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openEditor(g); } }}>
    <td><div className="eq-sgn"><GroupBadge group={g} /><span><b>{g.name}</b>{g.note && <small>{g.note}</small>}</span></div></td>
    <td className="num">{storageConditions(g)}</td>
    <td>{def ? <span className="eq-sgn">{badge(def)}<span>{def.name}{!typeSuits(def.mode, g) && <span className="eq-chip w" title={whyNot(def.mode, g)}>не по температуре</span>}</span></span> : <span className="eq-chip c">не назначен</span>}</td>
    <td><div className="eq-chips">{ok.length ? ok.map(t => { const off = !typeSuits(t.mode, g); return <span key={t.id} className={`eq-chip${off ? " w" : ""}`} title={off ? `Не по температуре: ${whyNot(t.mode, g)}` : undefined}>{t.name}{off && " · не по температуре"}</span>; }) : <span className="eq-chip c">не отмечены</span>}</div></td>
    <td className="r num">{g.active}</td>
   </tr>; })}</tbody>
  </table>{dataLoading ? <p role="status" className="eq-empty">Загрузка…</p> : !groups.length && <p className="eq-empty">Групп хранения пока нет</p>}</div></div>
  : null}
  {tab === "groups" && groups.length > 0 && tradeTypes.length > 0 && <div className="eq-card"><div className="eq-ch"><h3>Совместимость групп и типов оборудования</h3><span className="sp" /><span className="dim small">галочка — тип допустим для группы · ★ — по умолчанию, ☆ — сделать основным · жёлтым — не по температуре</span></div>
   <div className="eq-tw" style={{ marginTop: 8 }}><table className="eq-t mx"><thead><tr><th>Группа · условия</th>{tradeTypes.map(t => <th key={t.id} className="c" title={`${t.name}: ${formatRange(t.mode)}`}>{badge(t)}</th>)}</tr></thead>
    <tbody>{groups.map(g => <tr key={g.id}><td><div className="eq-sgn"><GroupBadge group={g} /><span><b>{g.name}</b><small className="num">{storageConditions(g)}</small></span></div></td>
     {tradeTypes.map(t => { const on = g.type_ids.includes(t.id), fits = typeSuits(t.mode, g), def = g.default_type_id === t.id;
      return <td key={t.id} className={`mxc${on && !fits ? " w" : ""}`} title={`${t.name} · ${g.name}: ${on ? "допустим" : "не отмечен"}${def ? ", по умолчанию" : ""}${fits ? "" : `; не по температуре — ${whyNot(t.mode, g)}`}`}>
       <span className="mxbox"><input type="checkbox" checked={on} disabled={busy} aria-label={`${t.name} для группы «${g.name}»`} onChange={e => toggleType(g, t, e.target.checked)} />
       {on && <button type="button" className={`mxstar${def ? " on" : ""}`} disabled={busy || def} aria-label={def ? `${t.name} — по умолчанию для «${g.name}»` : `Сделать «${t.name}» основным для «${g.name}»`} onClick={() => void setDefaultType(g, t.id)}>{def ? "★" : "☆"}</button>}{!on && <span className="mxstar ph" aria-hidden="true">☆</span>}</span></td>; })}</tr>)}</tbody>
   </table></div></div>}
  {tab === "hierarchy" && <>
   <div className="eq-toolbar"><button type="button" className="eq-btn" disabled={!nodes.length} onClick={() => setOpen(new Set(branchIDs(index)))}>Раскрыть все</button><button type="button" className="eq-btn" disabled={!open.size} onClick={() => setOpen(new Set())}>Свернуть все</button><span className="dim small">«Как выше» — группа берётся с уровня выше</span><span className="sp" /><button type="button" className="eq-btn" disabled={loading} onClick={refresh}>Обновить</button></div>
   {!loading && nodes.length > 0 && !linked && <div className="eq-banner"><b>Ни один товар не найден в иерархии по коду</b><span>Проверьте коды товаров в файле, загруженном в Администрировании → Товары: группы по умолчанию товары получат по совпавшим кодам.</span></div>}
   <div className="eq-card"><div className="eq-tw"><table className="eq-t tree eq-hier">
    <thead><tr><th>Категория → товарная группа → подгруппа</th><th className="r" title="Товары активного ассортимента">В ассортименте</th><th>Группа хранения по умолчанию</th><th>Действует</th><th className="r" title="Товары, у которых группа задана вручную и отличается от иерархии">Вручную</th><th className="r" title="Товары активного ассортимента без группы хранения">Без группы</th></tr></thead>
    <tbody>{treeRows(index, open).map(({ node, depth, leaf }) => {
     const above = groupAbove(node, index), eff = nodeGroup(node, index), effGroup = eff === null ? null : byID.get(eff) ?? null, own = node.storage_group_id !== null, st = stats.get(node.id), isOpen = open.has(node.id);
     return <tr key={node.id} className={`${leaf ? "" : `grow d${Math.min(depth, 1)}`}${node.marked ? " off" : ""}`} onClick={leaf ? undefined : () => toggleNode(node.id)}>
      <td><div className="eq-hn" style={{ "--ind": depth } as CSSProperties}>{leaf ? <span className="eq-car-sp" /> : <button type="button" className={`eq-car${isOpen ? " open" : ""}`} aria-expanded={isOpen} aria-label={`${isOpen ? "Свернуть" : "Раскрыть"} «${nodeName(node)}»`} onClick={e => { e.stopPropagation(); toggleNode(node.id); }}>›</button>}
       <span title={node.code ? `Код 1С: ${node.code}` : undefined}><b>{nodeName(node)}</b><small>{levelName(node.level)}{node.marked && " · помечена на удаление в 1С"}</small></span></div></td>
      <td className="r num">{st?.active ?? 0}</td>
      <td className="eq-hsel" onClick={e => e.stopPropagation()}><select className="eq-inp" aria-label={`Группа хранения по умолчанию: ${nodeName(node)}`} disabled={busy} value={node.storage_group_id ?? ""} onChange={e => void assignNode(node, e.target.value ? Number(e.target.value) : null)}>
       <option value="">{node.parent_id === null ? "— не задана —" : `Как выше${above === null ? " — не задана" : `: ${byID.get(above)?.name ?? ""}`}`}</option>{groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></td>
      <td>{effGroup ? <span className="eq-sgn"><span className={`eq-chip${own ? " g" : ""}`}><StorageIconView icon={effGroup.icon} /> {effGroup.name}</span>{!own && <span className="dim small">наследуется</span>}</span> : <span className="eq-chip w">не задана</span>}</td>
      <td className="r num">{st?.manual ? <button type="button" className="eq-link" title="Показать эти товары" onClick={e => { e.stopPropagation(); setTab("products"); changeFilter(() => { setNodeFilter(node.id); setGroupFilter("all"); setActiveOnly(false); }); }}>{st.manual}</button> : <span className="dim">0</span>}</td>
      <td className="r num">{st?.ungrouped ? <button type="button" className="eq-chip w eq-link" title="Показать эти товары" onClick={e => { e.stopPropagation(); setTab("products"); changeFilter(() => { setNodeFilter(node.id); setGroupFilter("none"); setActiveOnly(true); }); }}>{st.ungrouped}</button> : <span className="dim">0</span>}</td>
     </tr>; })}</tbody>
   </table>{loading ? <p role="status" className="eq-empty">Загрузка…</p> : !nodes.length && <p className="eq-empty">Иерархия товаров не загружена: загрузите файл с категориями в Администрировании → Товары.</p>}</div></div>
  </>}
  {tab === "products" && <>
   <div className="eq-toolbar">
    <input type="search" className="eq-inp" placeholder="Название или код товара" aria-label="Название или код товара" value={query} onChange={e => changeFilter(() => setQuery(e.target.value))} />
    {nodes.length > 0 && <>
     <select className="eq-inp eq-hfilter" aria-label="Категория" value={filterLevels.category} onChange={e => changeFilter(() => setNodeFilter(e.target.value))}><option value="">Все категории</option>{filterLevels.categories.map(n => <option key={n.id} value={n.id}>{nodeName(n)}</option>)}</select>
     <select className="eq-inp eq-hfilter" aria-label="Группа товаров" value={filterLevels.group} onChange={e => changeFilter(() => setNodeFilter(e.target.value || filterLevels.category))}><option value="">Все группы товаров</option>{filterLevels.groups.map(n => <option key={n.id} value={n.id}>{nodeName(n)}</option>)}</select>
     <select className="eq-inp eq-hfilter" aria-label="Подгруппа товаров" value={filterLevels.subgroup} onChange={e => changeFilter(() => setNodeFilter(e.target.value || filterLevels.group || filterLevels.category))}><option value="">Все подгруппы</option>{filterLevels.subgroups.map(({ node: n, depth }) => <option key={n.id} value={n.id}>{"\u00a0\u00a0".repeat(depth - 2)}{nodeName(n)}</option>)}</select>
    </>}
    <div className="eq-seg" role="group" aria-label="Ассортимент"><button type="button" className={activeOnly ? "on" : ""} aria-pressed={activeOnly} onClick={() => changeFilter(() => setActiveOnly(true))}>Активный ассортимент</button><button type="button" className={activeOnly ? "" : "on"} aria-pressed={!activeOnly} onClick={() => changeFilter(() => setActiveOnly(false))}>Все карточки</button></div>
    <span className="sp" /><button type="button" className="eq-btn" disabled={loading} onClick={refresh}>Обновить</button>
   </div>
   <div className="eq-toolbar"><span className="dim small">Группа хранения:</span>
    <div className="eq-seg" role="group" aria-label="Группа хранения">
     <button type="button" className={groupFilter === "all" ? "on" : ""} aria-pressed={groupFilter === "all"} onClick={() => changeFilter(() => setGroupFilter("all"))}>Любая</button>
     {groups.map(g => <button key={g.id} type="button" className={groupFilter === g.id ? "on" : ""} aria-pressed={groupFilter === g.id} onClick={() => changeFilter(() => setGroupFilter(g.id))}><StorageIconView icon={g.icon} /> {g.name}</button>)}
     <button type="button" className={`warnb${groupFilter === "none" ? " on" : ""}`} aria-pressed={groupFilter === "none"} onClick={() => changeFilter(() => setGroupFilter("none"))}>Не задана <span className="num">{ungroupedAll}</span></button>
    </div>
    {(query || groupFilter !== "all" || nodeFilter) && <button type="button" className="eq-btn ghost" onClick={() => changeFilter(() => { setQuery(""); setGroupFilter("all"); setNodeFilter(""); })}>Сбросить фильтры</button>}
   </div>
   <div className="eq-card">
    {selection.length > 0 && <div className="eq-bulk"><b>Выбрано: <span className="num">{selection.length}</span></b>
     {!allSelected && rows.length > 0 && <button type="button" className="eq-btn ghost" onClick={() => setSelected(new Set(rows.map(p => p.id)))}>Выбрать все найденные ({rows.length})</button>}
     <button type="button" className="eq-btn ghost" onClick={() => setSelected(new Set())}>Снять выбор</button><span className="sp" />
     <label className="eq-rlab">Назначить группу хранения <select className="eq-inp" value={bulkGroup} onChange={e => setBulkGroup(e.target.value)}><option value="" disabled>выберите…</option>{groups.map(g => <option key={g.id} value={g.id}>{g.name} · {storageConditions(g)}</option>)}<option value="inherit">— по иерархии товаров —</option><option value="none">— снять группу —</option></select></label>
     <button type="button" className="eq-btn pri" disabled={busy || !bulkGroup} onClick={() => void assign(selection.map(p => p.id), parseChoice(bulkGroup))}>{bulkGroup === "none" ? `Снять у ${selection.length} ${plural(selection.length, "товара", "товаров", "товаров")}` : `Назначить ${selection.length} ${plural(selection.length, "товару", "товарам", "товарам")}`}</button>
    </div>}
    <div className="eq-tw"><table className="eq-t">
     <thead><tr>
      <th style={{ width: 32 }}><input type="checkbox" aria-label="Выбрать все найденные" checked={allSelected} disabled={!rows.length} onChange={e => setSelected(current => { const next = new Set(current); for (const p of rows) { if (e.target.checked) next.add(p.id); else next.delete(p.id); } return next; })} /></th>
      <th>Товар</th>{nodes.length > 0 && <th>Категория › группа › подгруппа</th>}<th>Ассортимент</th><th>Группа хранения</th><th>Условия</th><th>По умолчанию хранится в</th>
     </tr></thead>
     <tbody>{visible.map(p => { const group = p.storage_group_id === null ? null : byID.get(p.storage_group_id) ?? null; return <tr key={p.id} className={selected.has(p.id) ? "selrow" : ""}>
      <td><input type="checkbox" aria-label={`Выбрать ${p.name}`} checked={selected.has(p.id)} onChange={e => toggle(p.id, e.target.checked)} /></td>
      <td className="nm"><b>{p.name || p.id}</b><small>{p.code}{p.thermal_mode && <> · <span className="eq-frz" title="Признак терморежима товара из 1С">❄ терморежим</span></>}</small></td>
      {nodes.length > 0 && <td className="nm eq-hpath">{p.hierarchy_id ? (() => { const path = nodePath(p.hierarchy_id, index).split(" › "); return <><b>{path[path.length - 1]}</b>{path.length > 1 && <small>{path.slice(0, -1).join(" › ")}</small>}</>; })() : <span className="dim">—</span>}</td>}
      <td>{p.active ? <span className="eq-chip g">активный</span> : <span className="eq-chip">нет остатка</span>}</td>
      <td><div className="eq-sgn"><GroupBadge group={group} /><select className="eq-inp" aria-label={`Группа хранения: ${p.name}`} value={choiceValue(productChoice(p))} disabled={busy} onChange={e => void assign([p.id], parseChoice(e.target.value))}>
       <option value="inherit">По иерархии: {p.hierarchy_group_id != null ? byID.get(p.hierarchy_group_id)?.name ?? "" : "не задана"}</option>{groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}<option value="none">— не задана —</option></select></div></td>
      <td className="num">{group ? storageConditions(group) : <span className="dim">—</span>}</td>
      <td>{(() => { const t = group?.default_type_id == null ? undefined : typeByID.get(group.default_type_id); return t ? <span className="eq-sgn">{badge(t)}<span>{t.name}</span></span> : <span className="dim">—</span>; })()}</td>
     </tr>; })}</tbody>
    </table>
    {loading ? <p role="status" className="eq-empty">Загрузка…</p> : !rows.length && <p className="eq-empty">Товары не найдены. Измените фильтры.</p>}</div>
    {!loading && rows.length > 0 && <div className="eq-pager"><span>Показано: {visible.length} из {rows.length}</span>{visible.length < rows.length && <button type="button" className="eq-btn" onClick={() => setShown(v => v + pageSize)}>Показать ещё {Math.min(pageSize, rows.length - visible.length)}</button>}</div>}
   </div>
  </>}
  {editor && draft && <Drawer label="Карточка группы хранения" busy={busy} onClose={() => setEditor(null)} title={editor.group ? editor.group.name : "Новая группа хранения"}
   head={<div className="eq-chips"><GroupBadge group={{ icon: draft.icon, name: draft.name }} big /><span className="eq-chip num">{draft.dry ? "без охлаждения" : `${draft.min || "?"}…${draft.max || "?"} °C`.replace(/-/g, "−")}</span>{editor.group && <span className="eq-chip">товаров: {editor.group.products}</span>}{editor.group && <span className="eq-chip">в ассортименте: {editor.group.active}</span>}</div>}
   footer={editor.confirmDelete && editor.group ? <div className="eq-confirm" role="alert"><span>Удалить группу «{editor.group.name}»? {editor.group.products ? `${editor.group.products} ${plural(editor.group.products, "товар получит", "товара получат", "товаров получат")} группу по иерархии товаров или останутся без группы хранения.` : "Товаров в ней нет."}</span><button type="button" className="eq-btn danger" disabled={busy} onClick={() => void removeGroup()}>Удалить</button><button type="button" className="eq-btn" disabled={busy} onClick={() => setEditor(v => v && { ...v, confirmDelete: false })}>Отмена</button></div>
    : <>{editor.group && <button type="button" className="eq-btn danger" disabled={busy} onClick={() => setEditor(v => v && { ...v, confirmDelete: true })}>Удалить группу</button>}<span className="sp" /><button type="button" className="eq-btn" disabled={busy} onClick={() => setEditor(null)}>Отмена</button><button type="submit" form="eq-group-form" className="eq-btn pri" disabled={busy}>{busy ? "Сохранение…" : "Сохранить"}</button></>}>
   <form id="eq-group-form" className="eq-db-form" onSubmit={e => void saveGroup(e)}>
    <div className="eq-sec"><span className="eq-sec-t">Иконка</span><div className="eq-icpick" role="radiogroup" aria-label="Иконка">{storageIconKeys.map(key => <button key={key} type="button" role="radio" aria-checked={draft.icon === key} className={`eq-icb${draft.icon === key ? " on" : ""}`} title={storageIcons[key][0]} aria-label={storageIcons[key][0]} onClick={() => updateDraft({ icon: key })}><StorageIconView icon={key} /></button>)}</div></div>
    <div className="eq-form"><label className="eq-fl wide"><span>Название</span><input className="eq-inp" required data-autofocus maxLength={maxGroupNameLength} value={draft.name} onChange={e => updateDraft({ name: e.target.value })} /></label><label className="eq-fl wide"><span>Описание</span><input className="eq-inp" maxLength={maxGroupNoteLength} value={draft.note} placeholder="Какие товары сюда входят" onChange={e => updateDraft({ note: e.target.value })} /></label></div>
    <div className="eq-sec"><span className="eq-sec-t">Условия хранения</span>
     <label className="eq-layers"><input type="checkbox" checked={draft.dry} onChange={e => updateDraft({ dry: e.target.checked })} /> Без охлаждения (сухая полка)</label>
     {!draft.dry && <div className="eq-form"><label className="eq-fl"><span>Температура от, °C</span><input className="eq-inp num" inputMode="decimal" value={draft.min} onChange={e => updateDraft({ min: e.target.value })} /></label><label className="eq-fl"><span>Температура до, °C</span><input className="eq-inp num" inputMode="decimal" value={draft.max} onChange={e => updateDraft({ max: e.target.value })} /></label></div>}
     <small className="dim">По температуре тип подходит группе, если весь его допустимый диапазон лежит внутри условий хранения.</small></div>
    <div className="eq-sec"><span className="eq-sec-t">Тип оборудования по умолчанию</span>{(() => {
     const conditions = draftConditions(draft);
     if (!conditions) return <div className="eq-banner"><b>Сначала заполните условия хранения</b><span>Список подходящих типов зависит от температуры группы.</span></div>;
     // The allowed types of the group first, then the other trade types (choosing one allows it too).
     const allowed = editor.group?.type_ids ?? [];
     const list = [...tradeTypes.filter(t => allowed.includes(t.id)), ...tradeTypes.filter(t => !allowed.includes(t.id))];
     const current = draft.defaultType === null ? undefined : typeByID.get(draft.defaultType);
     return <>{current && !typeSuits(current.mode, conditions) && <div className="eq-banner"><b>«{current.name}» не по температуре</b><span>{whyNot(current.mode, conditions)} — тип можно оставить, в списках он будет помечен.</span></div>}
      <select className="eq-inp" aria-label="Тип оборудования по умолчанию" value={current ? current.id : ""} onChange={e => updateDraft({ defaultType: e.target.value ? Number(e.target.value) : null })}><option value="">— не назначен —</option>{list.map(t => <option key={t.id} value={t.id}>{t.name} · {formatRange(t.mode)}{allowed.includes(t.id) ? "" : " · не отмечен"}{typeSuits(t.mode, conditions) ? "" : " · не по температуре"}</option>)}</select></>;
    })()}<small className="dim">Сначала допустимые для группы типы. Тип по умолчанию определяет, к какому оборудованию товары группы привязываются в торговой точке; выбранный тип становится допустимым.</small></div>
    {editorError && <p role="alert" className="eq-error">{editorError}</p>}
   </form>
  </Drawer>}
  {toast && <div className="eq-toast" role="status">{toast}</div>}
 </>;
}
