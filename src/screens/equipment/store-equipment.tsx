"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { formatDimensions, formatRange, formatVolume, modelMode, typeCode, typeGroup, type EquipmentModel, type EquipmentType } from "@/entities/equipment-type/model";
import { plural, type StorageGroup } from "@/entities/storage-group/model";
import { createStoreUnit, deleteStoreUnit, loadEquipmentStores, loadStoreUnits, saveStoreLayout, saveStoreUnit } from "@/entities/store-equipment/api";
import { downloadSvg, labelPayload, labelSheets, labelSvg, labelsPerSheet, printSvgPages, type LabelData } from "@/entities/store-equipment/label";
import { changeUnitType, listedStore, maxInvNoLength, maxPlaceLength, maxUnitNameLength, maxUnitShelves, unitName, nextUnitNo, sortUnits, storeCount, storeMatches, typeModels, unitCode, unitDraft, unitInput, unitShelves, type EquipmentStore, type StoreUnit, type UnitDraft } from "@/entities/store-equipment/model";
import { layoutStatuses, layoutStatusKeys } from "@/entities/store-equipment/plan";
import { Drawer } from "./drawer";
import { Help, TempScale, TypeBadge } from "./equipment-ui";
import { LayoutChip, StorePlan, type Plan } from "./store-plan";

type References = { types: EquipmentType[]; models: EquipmentModel[]; groups: StorageGroup[]; loading: boolean };
const storeHref = (id: string) => `/equipment?section=stores&store=${encodeURIComponent(id)}`;

// «Оборудование» of the equipment prototype: the stores with their units by type; a store opens its page (?store=).
export function StoreEquipment({ storeID, references, onCount }: { storeID: string | null; references: References; onCount: (n: number) => void }) {
 const [stores, setStores] = useState<EquipmentStore[] | null>(null);
 const [error, setError] = useState("");
 const [version, setVersion] = useState(0);
 useEffect(() => {
  let active = true;
  loadEquipmentStores().then(v => { if (active) { setStores(v); setError(""); onCount(v.length); } }, (e: Error) => { if (active) setError(e.message); });
  return () => { active = false; };
 }, [version, onCount]);
 const store = storeID ? stores?.find(s => s.id === storeID) : undefined;
 if (storeID) return <StorePage storeID={storeID} store={store} references={references} storesError={error} onChanged={() => setVersion(v => v + 1)} />;
 return <StoreList stores={stores} error={error} references={references} />;
}

function StoreList({ stores, error, references }: { stores: EquipmentStore[] | null; error: string; references: References }) {
 const { types, groups } = references;
 const router = useRouter();
 const [query, setQuery] = useState("");
 const [withUnits, setWithUnits] = useState(false);
 // The status of the plan to list («» — all, none — not drawn).
 const [layout, setLayout] = useState("");
 // The stores closed for the equipment («ЯЯЯ…») are not listed.
 const all = (stores ?? []).filter(listedStore);
 const list = all.filter(s => storeMatches(s, query) && (!withUnits || s.total > 0) && (!layout || layout === (s.hall ? s.layout : "none")));
 const equipped = all.filter(s => s.total > 0).length;
 const units = all.reduce((n, s) => n + s.total, 0);
 return <>
  <div className="eq-head"><div><h1>Оборудование <Help>
   <p>Все торговые точки и их оборудование по типам. Откройте точку, чтобы добавить, изменить или удалить оборудование и нарисовать план зала.</p>
   <p>Точки и их адреса приходят из учётной системы. Закрытые точки (их названия в 1С начинаются с «ЯЯЯ») в списке не показываются. Группировка по регионам, городам и форматам появится, когда эти данные будут приходить из 1С.</p>
  </Help></h1></div></div>
  {stores && <div className="eq-chips"><span className="eq-chip">{all.length} {plural(all.length, "точка", "точки", "точек")}</span><span className="eq-chip">с оборудованием: {equipped}</span><span className="eq-chip">{units} ед. оборудования</span></div>}
  <div className="eq-toolbar">
   <input type="search" className="eq-inp eq-search" placeholder="Код, название или адрес точки" aria-label="Код, название или адрес точки" value={query} onChange={e => setQuery(e.target.value)} />
   <div className="eq-seg" role="group" aria-label="Точки"><button type="button" className={withUnits ? "" : "on"} aria-pressed={!withUnits} onClick={() => setWithUnits(false)}>Все</button><button type="button" className={withUnits ? "on" : ""} aria-pressed={withUnits} onClick={() => setWithUnits(true)}>С оборудованием</button></div>
   <label className="eq-rlab">Планировка <select className="eq-inp" value={layout} onChange={e => setLayout(e.target.value)}><option value="">любая</option><option value="none">не нарисована</option>{layoutStatusKeys.map(k => <option key={k} value={k}>{layoutStatuses[k][0].toLowerCase()}</option>)}</select></label>
  </div>
  {error && <p role="alert" className="eq-error">{error}</p>}
  <div className="eq-card"><div className="eq-tw"><table className="eq-t">
   <thead><tr><th>Точка</th>{types.map(t => <th key={t.id} className="c" title={t.name}><TypeBadge type={t} group={typeGroup(t, groups)} code={typeCode(t, types, groups)} /></th>)}<th className="r">Всего</th><th>Планировка</th></tr></thead>
   <tbody>{list.map(s => <tr key={s.id} className="row" onClick={() => router.push(storeHref(s.id))}>
    <td className="nm"><Link className="eq-rowlink" href={storeHref(s.id)} onClick={e => e.stopPropagation()}><b>{s.name} <span className="eq-code num">{s.code}</span></b><small>{s.address}</small></Link></td>
    {types.map(t => { const n = storeCount(s, t.id); return <td key={t.id} className="c num" title={`${t.name}: ${n}`}>{n || <span className="dim">·</span>}</td>; })}
    <td className="r num">{s.total || <span className="dim">0</span>}</td>
    <td>{s.hall ? <LayoutChip status={s.layout} drawn /> : <span className="dim">—</span>}</td>
   </tr>)}</tbody>
  </table>{!stores && !error ? <p role="status" className="eq-empty">Загрузка…</p> : stores && !list.length && <p className="eq-empty">Точки не найдены. Измените поиск или фильтр.</p>}</div>
  {stores && <div className="eq-pager"><span>Показано точек: {list.length} из {all.length}</span></div>}</div>
 </>;
}

type Editor = { unit: StoreUnit | null; draft: UnitDraft; confirmDelete: boolean };

function StorePage({ storeID, store, references, storesError, onChanged }: { storeID: string; store: EquipmentStore | undefined; references: References; storesError: string; onChanged: () => void }) {
 const { types, models, groups } = references;
 const [units, setUnits] = useState<StoreUnit[] | null>(null);
 const [error, setError] = useState("");
 const [version, setVersion] = useState(0);
 const [editor, setEditor] = useState<Editor | null>(null);
 const [busy, setBusy] = useState(false);
 const [formError, setFormError] = useState("");
 const [toast, setToast] = useState("");
 const [labelUnit, setLabelUnit] = useState<StoreUnit | null>(null);
 // «Таблица» or «Планировка»; the plan being drawn is kept while the table is looked at, saved — till the lists come again.
 const [view, setView] = useState<"table" | "plan">("table");
 const [drawing, setDrawing] = useState<Plan | null>(null);
 const [saved, setSaved] = useState<Plan | null>(null);
 useEffect(() => {
  if (!drawing) return;
  const leave = (e: BeforeUnloadEvent) => e.preventDefault();
  window.addEventListener("beforeunload", leave);
  return () => window.removeEventListener("beforeunload", leave);
 }, [drawing]);
 useEffect(() => {
  let active = true;
  loadStoreUnits(storeID).then(v => { if (active) { setUnits(v); setError(""); } }, (e: Error) => { if (active) setError(e.message); });
  return () => { active = false; };
 }, [storeID, version]);
 useEffect(() => {
  if (!toast) return;
  const timer = setTimeout(() => setToast(""), 2600);
  return () => clearTimeout(timer);
 }, [toast]);

 const typeByID = useMemo(() => new Map(types.map(t => [t.id, t])), [types]);
 const modelByID = useMemo(() => new Map(models.map(m => [m.id, m])), [models]);
 const codeOf = (t: EquipmentType) => typeCode(t, types, groups);
 const unitBadge = (u: Pick<StoreUnit, "type_id" | "no">) => { const t = typeByID.get(u.type_id); return t ? <TypeBadge type={t} group={typeGroup(t, groups)} code={unitCode(u, codeOf(t))} /> : <span className="eq-chip">{u.no}</span>; };
 const list = sortUnits(units ?? [], types);
 const plan: Plan = saved ?? { hall: store?.hall ?? null, status: store?.layout ?? "dev", spots: new Map(list.flatMap(u => u.plan ? [[u.id, u.plan] as const] : [])) };
 const planUnits = list.map(unit => { const type = typeByID.get(unit.type_id); return { unit, type, model: modelByID.get(unit.model_id), code: type ? unitCode(unit, codeOf(type)) : String(unit.no), icon: type ? typeGroup(type, groups)?.icon ?? null : null, badge: unitBadge(unit) }; });
 async function savePlan() {
  if (!drawing?.hall || busy) return;
  setBusy(true); setFormError("");
  const spots = list.flatMap(u => { const spot = drawing.spots.get(u.id); return spot ? [{ id: u.id, ...spot }] : []; });
  try {
   await saveStoreLayout({ store_id: storeID, ...drawing.hall, status: drawing.status, units: spots });
   setSaved(drawing); setDrawing(null); setVersion(v => v + 1); onChanged(); setToast("Планировка сохранена");
  } catch (e) { setFormError((e as Error).message); } finally { setBusy(false); }
 }

 const open = (unit: StoreUnit | null) => { setFormError(""); setEditor({ unit, draft: unitDraft(unit ?? undefined, models, types), confirmDelete: false }); };
 const update = (patch: Partial<UnitDraft>) => setEditor(v => v && { ...v, draft: { ...v.draft, ...patch } });
 function changed(message: string) { setVersion(v => v + 1); onChanged(); setEditor(null); setToast(message); }
 async function save(e: FormEvent) {
  e.preventDefault();
  if (!editor || busy) return;
  const result = unitInput(editor.draft, storeID);
  if ("error" in result) { setFormError(result.error); return; }
  setBusy(true); setFormError("");
  try {
   if (editor.unit) { await saveStoreUnit(editor.unit.id, result.input); changed(`Сохранено: ${label(editor.unit)}`); }
   else { const created = await createStoreUnit(result.input); changed(`Добавлено: ${label(created)}`); }
  } catch (e) { setFormError((e as Error).message); } finally { setBusy(false); }
 }
 async function remove() {
  const unit = editor?.unit;
  if (!unit || busy) return;
  setBusy(true); setFormError("");
  try { await deleteStoreUnit(unit.id); changed(`Удалено: ${label(unit)}`); }
  catch (e) { setFormError((e as Error).message); } finally { setBusy(false); }
 }
 // The label of a unit: its code, type, storage group, mode (of the model or the type), store and place.
 function labelData(u: StoreUnit): LabelData {
  const t = typeByID.get(u.type_id), m = modelByID.get(u.model_id), group = t ? typeGroup(t, groups) : null;
  return { id: u.id, code: t ? unitCode(u, codeOf(t)) : String(u.no), color: t?.color ?? "gray", type: t?.name ?? "", group: group && { name: group.name, icon: group.icon }, mode: m && t ? modelMode(m, t) : null, store: store?.code ?? "", place: u.place };
 }
 function print(pages: string[], page: "label" | "a4", title: string) {
  printSvgPages(pages, page, title, ok => { if (!ok) setToast("Не удалось открыть печать"); });
 }
 function printAll() {
  if (!list.length) return;
  print(labelSheets(list.map(labelData)), "a4", `Ярлыки ${store?.code ?? ""}`);
 }
 function label(u: Pick<StoreUnit, "type_id" | "no">) { const t = typeByID.get(u.type_id); return t ? `${unitCode(u, codeOf(t))} · ${t.name}` : `№ ${u.no}`; }

 const draft = editor?.draft;
 const draftType = draft ? typeByID.get(draft.type_id) : undefined;
 const draftModel = draft ? modelByID.get(draft.model_id) : undefined;
 const draftMode = draftModel && draftType ? modelMode(draftModel, draftType) : null;
 const previewNo = draft && !editor?.unit ? nextUnitNo(units ?? [], draft.type_id) : editor?.unit?.no;

 return <>
  <div><Link className="eq-back" href="/equipment?section=stores">← Оборудование</Link></div>
  <div className="eq-head"><div><h1>{store ? store.name : "Точка"}</h1>{store && <p><span className="num">{store.code}</span> · {store.address}{units && <> · <b className="eq-count">{units.length} ед. оборудования</b></>}</p>}</div><span className="sp" />
   {list.length > 0 && <button type="button" className="eq-btn" title={`Листы A4 с ярлыками всего оборудования точки, по ${labelsPerSheet} на листе`} onClick={printAll}>{labelIcon} Ярлыки ({list.length})</button>}
   <button type="button" className="eq-btn pri" disabled={!units || references.loading || !types.length} onClick={() => open(null)}>+ Добавить</button></div>
  {(error || storesError) && <p role="alert" className="eq-error">{error || storesError}</p>}
  <div className="eq-card"><div className="eq-cardh"><div className="eq-seg" role="group" aria-label="Вид">{([["table", "Таблица"], ["plan", "Планировка"]] as const).map(([k, title]) => <button key={k} type="button" className={view === k ? "on" : ""} aria-pressed={view === k} onClick={() => setView(k)}>{title}</button>)}</div>{drawing && view === "table" && <span className="eq-chip w">План изменён и не сохранён</span>}</div>
   {view === "plan" && units && store && !references.loading ? <StorePlan plan={plan} draft={drawing} units={planUnits} busy={busy} error={editor ? "" : formError} onDraft={v => { setFormError(""); setDrawing(v); }} onSave={() => void savePlan()} onOpen={open} /> : <div className="eq-tw"><table className="eq-t">
   <thead><tr><th>Код</th><th>Наименование и тип</th><th className="c">Ярусов</th><th>Место в зале</th><th>Инв. №</th><th>Темп. режим</th><th /></tr></thead>
   <tbody>{list.map(u => { const t = typeByID.get(u.type_id), m = modelByID.get(u.model_id), mode = m && t ? modelMode(m, t) : null;
    return <tr key={u.id} className={`row${editor?.unit?.id === u.id ? " selrow" : ""}`} tabIndex={0} onClick={() => open(u)} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(u); } }}>
     <td>{unitBadge(u)}</td>
     <td className="nm"><b>{unitName(u, m) || t?.name || "—"}</b><small>{t?.name ?? "—"}{u.name?.trim() ? ` · ${m?.name ?? "—"}` : ""}{m?.standard && <> · <span className="eq-chip w">стандартная</span></>}</small></td>
     <td className="c num">{unitShelves(u, m) || "—"}{u.shelves !== null && <small className="dim" title="Своё число ярусов, не как у модели"> *</small>}</td>
     <td>{u.place || <span className="dim">—</span>}{plan.hall && !plan.spots.has(u.id) && <small className="eq-offplan">не на плане</small>}</td>
     <td className="num">{u.inv_no || <span className="dim">—</span>}</td>
     <td className="num">{mode ? formatRange(mode) : <span className="dim">не контролируется</span>}</td>
     <td className="r"><button type="button" className="eq-btn ico" title="Ярлык с QR-кодом" aria-label={`Ярлык ${label(u)}`} onClick={e => { e.stopPropagation(); setLabelUnit(u); }}>{labelIcon}</button></td>
    </tr>; })}</tbody>
  </table>{!units && !error ? <p role="status" className="eq-empty">Загрузка…</p> : units && !units.length && <p className="eq-empty">Оборудования пока нет. Нажмите «+ Добавить».</p>}</div>}</div>
  {editor && draft && <Drawer label={editor.unit ? "Карточка оборудования" : "Добавить оборудование"} busy={busy} onClose={() => setEditor(null)}
   title={editor.unit ? label(editor.unit) : "Добавить оборудование"}
   head={<div className="eq-chips">{store && <span className="eq-chip">{store.name} <span className="eq-code num">{store.code}</span></span>}</div>}
   footer={editor.confirmDelete && editor.unit ? <div className="eq-confirm" role="alert"><span>Удалить {label(editor.unit)} из точки?</span><button type="button" className="eq-btn danger" disabled={busy} onClick={() => void remove()}>Удалить</button><button type="button" className="eq-btn" disabled={busy} onClick={() => setEditor(v => v && { ...v, confirmDelete: false })}>Отмена</button></div>
    : <>{editor.unit && <button type="button" className="eq-btn danger" disabled={busy} onClick={() => setEditor(v => v && { ...v, confirmDelete: true })}>Удалить</button>}<span className="sp" /><button type="button" className="eq-btn" disabled={busy} onClick={() => setEditor(null)}>Отмена</button><button type="submit" form="eq-unit-form" className="eq-btn pri" disabled={busy || !draft.model_id}>{busy ? "Сохранение…" : editor.unit ? "Сохранить" : "Добавить"}</button></>}>
   <form id="eq-unit-form" className="eq-db-form" onSubmit={e => void save(e)}>
    <div className="eq-form">
     <label className="eq-fl wide"><span>Тип оборудования</span><select className="eq-inp" value={draft.type_id} disabled={Boolean(editor.unit)} title={editor.unit ? "Тип не меняется: удалите оборудование и добавьте другое" : undefined} onChange={e => setEditor(v => v && { ...v, draft: changeUnitType(v.draft, Number(e.target.value), models) })}>{types.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
     <label className="eq-fl wide"><span>Модель</span><select className="eq-inp" value={draft.model_id} onChange={e => update({ model_id: Number(e.target.value) })}>{typeModels(models, draft.type_id).map(m => <option key={m.id} value={m.id}>{m.name}{m.manufacturer ? ` · ${m.manufacturer}` : ""}</option>)}</select><small>Если точная модель неизвестна, оставьте стандартную</small></label>
     <label className="eq-fl wide"><span>Наименование</span><input className="eq-inp" maxLength={maxUnitNameLength} value={draft.name} placeholder={draftModel?.name ?? ""} onChange={e => update({ name: e.target.value })} /><small>пусто — как у модели</small></label>
     <label className="eq-fl"><span>Ярусов / полок</span><input className="eq-inp num" inputMode="numeric" value={draft.shelves} placeholder={draftModel ? `${draftModel.shelves || "—"} — как у модели` : ""} onChange={e => update({ shelves: e.target.value })} /><small>от 1 до {maxUnitShelves}; пусто — как у модели</small></label>
     <label className="eq-fl"><span>Инв. №</span><input className="eq-inp num" maxLength={maxInvNoLength} value={draft.inv_no} onChange={e => update({ inv_no: e.target.value })} /></label>
     <label className="eq-fl wide"><span>Место в зале</span><input className="eq-inp" maxLength={maxPlaceLength} value={draft.place} placeholder="например, у кассы" onChange={e => update({ place: e.target.value })} /></label>
    </div>
    {draftType && draftModel && <div className="eq-sec"><span className="eq-sec-t">{editor.unit ? "Оборудование" : "Будет добавлено"}</span>
     <div className="eq-kv">
      <span>Код</span><span>{previewNo !== undefined && unitBadge({ type_id: draftType.id, no: previewNo })}</span>
      <span>Наименование</span><span>{draft.name.trim() || draftModel.name}</span>
      <span>Модель</span><span>{draftModel.name}{draftModel.standard && <> <span className="eq-chip w">стандартная</span></>}</span>
      <span>Габариты, мм</span><span className="num">{formatDimensions(draftModel)}{draftModel.volume_l ? ` · ${formatVolume(draftModel)}` : ""}</span>
      <span>Темп. режим</span><span className="num">{draftMode ? `${formatRange(draftMode)} · из ${draftModel.mode ? "модели" : "типа"}` : "не контролируется"}</span>
     </div>
     {draftMode && <TempScale mode={draftMode} />}
    </div>}
    {formError && <p role="alert" className="eq-error">{formError}</p>}
   </form>
  </Drawer>}
  {labelUnit && (() => { const data = labelData(labelUnit), svg = labelSvg(data), name = `Ярлык ${store?.code ?? ""} ${data.code}`; return <Drawer label="Ярлык оборудования" onClose={() => setLabelUnit(null)} title={<>Ярлык {unitBadge(labelUnit)} {data.type}</>}
   footer={<><span className="sp" /><button type="button" className="eq-btn" onClick={() => downloadSvg(svg, `${name}.svg`)}>Скачать SVG</button><button type="button" className="eq-btn pri" onClick={() => print([svg], "label", name)}>Печать</button></>}>
   {/* The label markup is built from escaped values (label.ts). */}
   <div className="eq-lblprev" dangerouslySetInnerHTML={{ __html: svg }} />
   <div className="eq-kv"><span>Размер</span><span>58 × 40 мм, для принтера этикеток</span><span>QR-код</span><span className="num">{labelPayload(labelUnit.id)}</span><span>Точка</span><span>{store ? `${store.code} · ${store.name}` : "—"}</span></div>
   <div className="eq-note">QR-код содержит номер оборудования: его будут сканировать при вводе замеров температуры, заявке на ремонт и инвентаризации, чтобы оборудование подставлялось само. Все ярлыки точки на листах A4 — кнопка «Ярлыки» над таблицей.</div>
  </Drawer>; })()}
  {toast && <div className="eq-toast" role="status">{toast}</div>}
 </>;
}

const labelIcon = <svg className="eq-sgi" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M6.5 8.5h3v3h-3zM6.5 14h3M12 8.5h5.5M12 11.5h5.5M12 14.5h3.5" /></svg>;
