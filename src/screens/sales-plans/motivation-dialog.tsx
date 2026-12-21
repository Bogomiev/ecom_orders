"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { getCurrentUser } from "@/shared/api/auth";
import { deleteMotivation, findMotivationProducts, saveMotivation, saveMotivationResults, uploadMotivationFile } from "@/entities/motivation/api";
import {
 ALL, WIDGET_NAME, WIDGET_SUB, actionErrors, actionStores, actionSub, addDays, backgrounds, byEarn, copyAction, dayWord, daysBetween, normalize, overlaps,
 parseResults, payKeys, period, resultKeys, rub, statusNames, unitNames, unitShort, widgetName,
 type MotAction, type MotCard, type MotFile, type MotList, type MotProduct, type MotRow, type MotTab, type MotUnit,
} from "@/entities/motivation/model";
import { AwardIcon, MotCardView, MotDetailsBody, MotFileView } from "@/entities/motivation/ui";
import { readSheet } from "@/entities/sales-plan/xlsx";
import { Icon, Modal, saveXlsx } from "./ui";

const tabs: [MotTab, string][] = [["main", "Магазины"], ["goods", "Товары"], ["wid", "Виджет"], ["res", "Итоги"]];
const newGroupID = () => `g${Date.now().toString(36)}${Math.floor(Math.random() * 99)}`;
const numberOf = (v: string) => { const s = v.replace(/\s/g, "").replace(",", "."); return s && !isNaN(+s) ? Math.round(+s * 100) / 100 : null; };

// The window of an action (from the prototype): the name and the period; the tabs «Магазины», «Товары», «Виджет»,
// «Итоги». A draft is saved or published; a published action is saved (the stores see it at once); an ended one
// changes only its results and is copied into a new one.
export function MotivationDialog({ action, original, list, onClose, onSaved }: { action: MotAction; original: MotAction | null; list: MotList; onClose: () => void; onSaved: (message: string) => void }) {
 const [d, setD] = useState(action);
 const [orig, setOrig] = useState(original);
 const [tab, setTab] = useState<MotTab>("main");
 const [check, setCheck] = useState<{ full: boolean } | null>(null);
 const [busy, setBusy] = useState(false);
 const [error, setError] = useState("");
 const [confirm, setConfirm] = useState(false);
 const today = list.today;
 const status = orig?.status ?? "draft";
 const readOnly = status === "finished";
 const started = !!orig?.published_at && orig.from <= today;
 const errors = check ? actionErrors(d, check.full, today, readOnly) : [];
 const bad = (part: string) => errors.some(e => e[1].includes(part));
 const errorTabs = new Set(errors.map(e => e[0]));
 const change = (f: (x: MotAction) => void) => setD(prev => { const n = structuredClone(prev); f(n); return n; });

 async function save(kind: "draft" | "publish" | "save") {
  const full = !readOnly && (kind === "publish" || !!orig?.published_at);
  const list = actionErrors(d, full, today, readOnly);
  setCheck({ full });
  if (list.length) { const t = list.find(e => e[0] !== "head"); if (t && !list.some(e => e[0] === tab)) setTab(t[0]); return; }
  setBusy(true); setError("");
  try {
   if (readOnly && orig) await saveMotivationResults(orig.id, d.results);
   else await saveMotivation(normalize(d), kind === "publish");
   const name = d.name.trim();
   onSaved(kind === "publish" ? `«${name}» опубликована — магазины её видят` : kind === "draft" ? `Черновик «${name}» сохранён` : `«${name}» сохранена`);
  } catch (e) { setError((e as Error).message); setBusy(false); }
 }
 async function remove() {
  if (!orig) return;
  setBusy(true); setError("");
  try { await deleteMotivation(orig.id); onSaved(`Черновик «${orig.name}» удалён`); } catch (e) { setError((e as Error).message); setBusy(false); setConfirm(false); }
 }
 function copy() {
  setD(copyAction(orig ?? d, today)); setOrig(null); setTab("main"); setCheck(null); setError(""); setConfirm(false);
 }

 const [label, tone] = statusNames[status];
 const dis = readOnly || busy;
 return <Modal label="Мотивационная акция" icon={undefined} width={900} busy={busy} onClose={onClose}
  title={<span className="mo-title"><AwardIcon />{orig ? orig.name : d.name.trim() || "Новая акция"}{orig && <span className={`eq-chip ${tone}`}>{label}</span>}</span>}>
  <div className="mo-dlg">
   {orig?.published_at && <div className="mo-pub">Опубликована {orig.published_at.slice(8, 10)}.{orig.published_at.slice(5, 7)}.{orig.published_at.slice(0, 4)} {orig.published_at.slice(11, 16)}{orig.published_by ? `, ${orig.published_by}` : ""}{!readOnly && " · изменения магазины увидят сразу после сохранения"}</div>}
   <div className="mo-head">
    <label className="sp-fld">Название акции<input className={`eq-inp${bad("названия акции") ? " bad" : ""}`} value={d.name} maxLength={80} placeholder="Например, «Икра к праздникам»" disabled={dis} onChange={e => change(x => { x.name = e.target.value; })} /></label>
    <label className="sp-fld">Начало<input type="date" className={`eq-inp${bad("период") || bad("начала") ? " bad" : ""}`} value={d.from} disabled={dis || started} title={started && !readOnly ? "Акция уже идёт — дату начала не поменять" : undefined}
     onChange={e => change(x => { const was = x.from; x.from = e.target.value; if (x.widget.from === was) x.widget.from = x.from; })} /></label>
    <label className="sp-fld">Окончание<input type="date" className={`eq-inp${bad("период") || bad("окончания раньше") || bad("прошёл") ? " bad" : ""}`} value={d.to} min={started ? today : undefined} disabled={dis}
     onChange={e => change(x => { const was = x.to; x.to = e.target.value; if (x.widget.to === was) x.widget.to = x.to; if (x.results.from === addDays(was, 1)) { x.results.from = addDays(x.to, 1); x.results.to = addDays(x.to, 7); } })} /></label>
    <div className="sp-fld">Длительность<b className="mo-len">{d.from && d.to && d.to >= d.from ? dayWord(daysBetween(d.from, d.to) + 1) : "—"}</b></div>
   </div>
   <div className="mo-tabs" role="tablist">{tabs.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={`mo-tab${tab === k ? " on" : ""}`} onClick={() => setTab(k)}>{l}
    {errorTabs.has(k) && <i className="mo-edot" title="Есть ошибки" />}
    {k === "main" && <span className="mo-tn">{d.groups?.length ? `${d.groups.length} гр.` : d.all ? "все" : d.stores.length}</span>}
    {k === "goods" && d.items.length > 0 && <span className="mo-tn">{d.items.length}</span>}
    {k === "res" && (d.results.mode === "file" ? Object.keys(d.results.files).length : Object.keys(d.results.data).length) > 0 && <i className="mo-rdot" title="Итоги заданы" />}
   </button>)}</div>
   <div className={`mo-body${tab === "main" ? " fill" : ""}`}>
    {tab === "main" ? <StoresTab d={d} list={list} change={change} disabled={dis} bad={bad} />
     : tab === "goods" ? <GoodsTab d={d} list={list} change={change} disabled={dis} bad={bad} />
     : tab === "wid" ? <WidgetTab d={d} today={today} change={change} disabled={dis} bad={bad} />
     : <ResultsTab d={d} list={list} change={change} disabled={busy} />}
   </div>
   {errors.length > 0 && <div className="sp-warn"><b>Не сохранено:</b> {errors.map(e => e[1]).join("; ")}.</div>}
   {error && <p role="alert" className="sp-err">{error}</p>}
   <div className="sp-mft">
    {confirm ? <><span className="mo-del">Удалить черновик «{orig?.name}»?</span><span className="sp" /><button type="button" className="eq-btn" disabled={busy} onClick={() => setConfirm(false)}>Нет</button><button type="button" className="eq-btn dng" disabled={busy} onClick={remove}>Удалить</button></>
     : readOnly ? <><span className="sp-lockt"><Icon name="lock" />Акция завершена: условия не меняются, итоги — можно</span><span className="sp" />
      <button type="button" className="eq-btn" disabled={busy} onClick={copy}>Копировать в новую</button><button type="button" className="eq-btn" disabled={busy} onClick={onClose}>Отмена</button><button type="button" className="eq-btn pri" disabled={busy} onClick={() => save("save")}>Сохранить</button></>
     : <>{orig && !orig.published_at && <button type="button" className="eq-btn" disabled={busy} onClick={() => setConfirm(true)}>Удалить</button>}
      {orig && <button type="button" className="eq-btn" disabled={busy} onClick={copy}>Копировать</button>}<span className="sp" />
      <button type="button" className="eq-btn" disabled={busy} onClick={onClose}>Отмена</button>
      {orig?.published_at ? <button type="button" className="eq-btn pri" disabled={busy} onClick={() => save("save")}>Сохранить</button>
       : <><button type="button" className="eq-btn" disabled={busy} onClick={() => save("draft")}>Сохранить черновик</button><button type="button" className="eq-btn pri" disabled={busy} onClick={() => save("publish")}>Опубликовать для магазинов</button></>}</>}
   </div>
  </div>
 </Modal>;
}

type TabProps = { d: MotAction; change: (f: (x: MotAction) => void) => void; disabled: boolean; bad: (part: string) => boolean };

// «Магазины»: all the stores, a list or groups (a store in one group, the pay of a group — on «Товары»).
function StoresTab({ d, list, change, disabled, bad }: TabProps & { list: MotList }) {
 const [groupID, setGroupID] = useState(d.groups?.[0]?.id ?? "");
 const [query, setQuery] = useState("");
 const [filter, setFilter] = useState<"all" | "on" | "off">("all");
 const mode = d.groups?.length ? "gr" : d.all ? "all" : "sel";
 const group = d.groups?.find(g => g.id === groupID) ?? d.groups?.[0] ?? null;
 const chosen = group ? group.stores : d.stores;
 const other = (id: string) => group ? d.groups?.find(g => g !== group && g.stores.includes(id)) : undefined;
 const q = query.trim().toLowerCase();
 const visible = list.stores.filter(s => (!q || s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q)) && (filter === "all" || (filter === "on") === chosen.includes(s.id)));
 function setChosen(ids: string[]) {
  change(x => {
   const set = new Set(ids), ordered = list.stores.map(s => s.id).filter(id => set.has(id));
   if (x.groups?.length) {
    const g = x.groups.find(v => v.id === group?.id) ?? x.groups[0];
    g.stores = ordered;
    for (const o of x.groups) if (o !== g) o.stores = o.stores.filter(id => !set.has(id));
   } else x.stores = ordered;
  });
 }
 function setMode(m: string) {
  if (m === mode) return;
  const id = newGroupID();
  change(x => {
   if (m === "all") { x.all = true; x.stores = []; x.groups = null; for (const it of x.items) it.pay = { [ALL]: it.pay[payKeys(d)[0]] ?? 0 }; return; }
   if (m === "sel") { const ids = x.groups?.length ? x.groups.flatMap(g => g.stores) : x.all ? [] : x.stores; x.all = false; x.groups = null; x.stores = ids; for (const it of x.items) it.pay = { [ALL]: it.pay[payKeys(d)[0]] ?? 0 }; return; }
   x.groups = [{ id, name: "Группа 1", stores: x.all ? list.stores.map(s => s.id) : x.stores }];
   x.all = false; x.stores = [];
   for (const it of x.items) it.pay = { [id]: it.pay[ALL] ?? 0 };
  });
  if (m === "gr") setGroupID(id);
 }
 function addGroup() {
  const id = newGroupID();
  change(x => { x.groups = [...(x.groups ?? []), { id, name: `Группа ${(x.groups?.length ?? 0) + 1}`, stores: [] }]; });
  setGroupID(id);
 }
 function dropGroup() {
  if (!group) return;
  change(x => {
   const rest = (x.groups ?? []).filter(g => g.id !== group.id);
   for (const it of x.items) delete it.pay[group.id];
   if (!rest.length) { x.groups = null; x.all = false; x.stores = group.stores; for (const it of x.items) it.pay = { [ALL]: 0 }; }
   else x.groups = rest;
   if (x.results.scope === "groups") { delete x.results.files[group.id]; delete x.results.data[group.id]; }
  });
  setGroupID(d.groups?.find(g => g.id !== group.id)?.id ?? "");
 }
 const total = actionStores(d, list.stores).length;
 return <div className="mo-sec">
  <h4>Магазины в акции <span className={`mo-cnt${bad("магазин") || bad("В группе") ? " bad" : ""}`}>{group ? `${group.stores.length} в группе · ${total} всего` : `${d.all ? list.stores.length : d.stores.length} из ${list.stores.length}`}</span><span className="sp" />
   <span className="eq-seg">{[["all", "Все магазины"], ["sel", "Выбрать"], ["gr", "По группам"]].map(([v, l]) => <button key={v} type="button" className={mode === v ? "on" : ""} disabled={disabled} onClick={() => setMode(v)}>{l}</button>)}</span></h4>
  {mode === "all" ? <div className="sp-note">Акция действует во всех магазинах сети, в том числе в тех, что откроются во время акции. Чтобы условия отличались по магазинам — «По группам».</div> : <>
   {group && d.groups && <>
    <div className="mo-gbar">{d.groups.map(g => <button key={g.id} type="button" className={`mo-gchip${g === group ? " on" : ""}`} onClick={() => setGroupID(g.id)}>{g.name || "Без названия"} <span className="num">{g.stores.length}</span></button>)}
     {!disabled && d.groups.length < 20 && <button type="button" className="sp-lnk" onClick={addGroup}>+ группа</button>}</div>
    <div className="mo-gedit">
     <label className="sp-fld">Название группы<input className={`eq-inp${bad("группы") && !group.name.trim() ? " bad" : ""}`} value={group.name} maxLength={30} disabled={disabled} onChange={e => change(x => { const g = x.groups?.find(v => v.id === group.id); if (g) g.name = e.target.value; })} /></label>
     <span className="mo-u">Доплата для группы задаётся на вкладке «Товары». Магазин может быть только в одной группе.</span>
     {!disabled && <button type="button" className="eq-btn sm" onClick={dropGroup} title={d.groups.length > 1 ? "Убрать группу" : "Убрать группу — акция останется со списком магазинов"}>Убрать группу</button>}
    </div>
   </>}
   <div className="mo-stool">
    <input className="eq-inp mo-sq" type="search" placeholder="Найти магазин: код или название" aria-label="Найти магазин" value={query} onChange={e => setQuery(e.target.value)} />
    <span className="eq-seg">{([["all", "Все"], ["on", "Отмеченные"], ["off", "Не отмеченные"]] as const).map(([v, l]) => <button key={v} type="button" className={filter === v ? "on" : ""} onClick={() => setFilter(v)}>{l}</button>)}</span>
    {!disabled && <><span className="sp" /><button type="button" className="sp-lnk" onClick={() => setChosen([...chosen, ...visible.map(s => s.id)])}>отметить найденные</button>
     <button type="button" className="sp-lnk" onClick={() => { const off = new Set(visible.map(s => s.id)); setChosen(chosen.filter(id => !off.has(id))); }}>снять найденные</button></>}
   </div>
   <div className="mo-sbox">{visible.length ? <div className="mo-sgrid">{visible.map(s => {
    const on = chosen.includes(s.id), og = on ? undefined : other(s.id);
    return <label key={s.id} className={`sp-stl${og ? " og" : ""}`} title={og ? `Сейчас в группе «${og.name}» — отметить, чтобы перенести сюда` : s.name}>
     <input type="checkbox" className="sp-ck" checked={on} disabled={disabled} onChange={() => setChosen(on ? chosen.filter(id => id !== s.id) : [...chosen, s.id])} /><span>{s.name}</span>{og && <i className="mo-ogt">{og.name}</i>}</label>;
   })}</div> : <div className="eq-empty">{q ? "Магазин не найден" : filter === "on" ? "Ни один магазин не отмечен" : "Отмечены все магазины"}</div>}</div>
  </>}
 </div>;
}

// A pay typed with a comma; the action keeps the number.
function PayInput({ value, label, invalid, disabled, onChange }: { value: number | undefined; label: string; invalid: boolean; disabled: boolean; onChange: (v: number | undefined) => void }) {
 const shown = value !== undefined && value > 0 ? String(value).replace(".", ",") : "";
 const [text, setText] = useState(shown);
 const [focused, setFocused] = useState(false);
 return <input className={`eq-inp num mo-pay-in${invalid ? " bad" : ""}`} inputMode="decimal" placeholder="0" aria-label={label} disabled={disabled} value={focused ? text : shown}
  onFocus={() => { setText(shown); setFocused(true); }} onBlur={() => setFocused(false)}
  onChange={e => { setText(e.target.value); const n = numberOf(e.target.value); onChange(n === null ? undefined : n); }} />;
}

// «Товары»: the products found by code or name, the pay of each group, the unit (per piece, per kilogram, a percent).
function GoodsTab({ d, list, change, disabled, bad }: TabProps & { list: MotList }) {
 const [query, setQuery] = useState("");
 const [found, setFound] = useState<MotProduct[] | null>(null);
 const [allPay, setAllPay] = useState("");
 const [allUnit, setAllUnit] = useState<MotUnit>("pc");
 useEffect(() => {
  const q = query.trim();
  if (q.length < 2) return;
  let active = true;
  const t = setTimeout(() => findMotivationProducts(q).then(v => { if (active) setFound(v); }, () => { if (active) setFound([]); }), 250);
  return () => { active = false; clearTimeout(t); };
 }, [query]);
 const has = new Set(d.items.map(i => i.product_id));
 const results = query.trim().length < 2 ? null : found?.filter(p => !has.has(p.id)) ?? null;
 const groups = d.groups?.length ? d.groups : null;
 const keys = payKeys(d);
 function add(p: MotProduct) {
  change(x => { x.items.push({ product_id: p.id, code: p.code, name: p.name, weight: p.weight, unit: p.weight ? "kg" : "pc", pay: {} }); });
  setQuery(""); setFound(null);
 }
 function setAll() {
  const v = numberOf(allPay);
  if (v === null || v <= 0) return;
  change(x => { for (const it of x.items) { it.unit = allUnit; for (const k of payKeys(x)) it.pay[k] = v; } });
  setAllPay("");
 }
 return <div className="mo-sec">
  <h4>Товары <span className={`mo-cnt${bad("Нет товаров") ? " bad" : ""}`}>{d.items.length}</span><span className="sp" />
   {!disabled && d.items.length > 0 && <span className="mo-all"><span>Всем{groups ? " во всех группах" : ""}:</span>
    <input className="eq-inp num mo-pay-in" inputMode="decimal" placeholder="0" aria-label="Доплата всем товарам" value={allPay} onChange={e => setAllPay(e.target.value)} />
    <select className="eq-inp" aria-label="Единица" value={allUnit} onChange={e => setAllUnit(e.target.value as MotUnit)}>{(Object.keys(unitShort) as MotUnit[]).map(u => <option key={u} value={u}>{unitShort[u]}</option>)}</select>
    <button type="button" className="eq-btn sm" onClick={setAll}>Применить</button></span>}</h4>
  {groups && <div className="sp-note">Магазины разбиты на группы — у каждой группы своя доплата: {groups.map((g, i) => <span key={g.id}>{i > 0 && ", "}<b>{g.name || "Без названия"}</b> ({g.stores.length} маг.)</span>)}. Единица доплаты общая.</div>}
  {!disabled && <div className="mo-add">
   <input className="eq-inp" type="search" placeholder="Добавить товар: код или название" aria-label="Добавить товар" value={query} onChange={e => setQuery(e.target.value)} />
   {results && <div className="mo-res" role="listbox">{results.length ? results.slice(0, 12).map(p => <button key={p.id} type="button" role="option" aria-selected="false" className="mo-ri" onClick={() => add(p)}><span className="num">{p.code}</span>{p.name}<small>{p.weight ? "кг" : "шт"}</small></button>)
    : <div className="mo-ri e">{found === null ? "Поиск…" : "Ничего не найдено"}</div>}</div>}
  </div>}
  {d.items.length ? <div className="sp-prev mo-gtab"><table className="eq-t">
   <thead><tr><th>Код</th><th>Товар</th>{(groups ?? [null]).map(g => <th key={g?.id ?? ALL} className="r">{g ? `Доплата · ${g.name || "Без названия"}` : "Доплата"}</th>)}<th>За что</th><th /></tr></thead>
   <tbody>{d.items.map((it, k) => { const ov = disabled ? [] : overlaps(d, it.product_id, list.actions, list.stores);
    return <tr key={it.product_id}>
     <td className="num">{it.code}</td>
     <td className="mo-gn">{it.name}{ov.length > 0 && <><br /><span className="eq-chip w" title={`Продавцу заплатят и по этой акции, и по «${ov.map(x => x.name).join("», «")}»`}>ещё в акции «{ov[0].name}»{ov.length > 1 ? " и др." : ""}</span></>}</td>
     {keys.map((key, gi) => <td key={key} className="r"><PayInput value={it.pay[key]} label={`Доплата за ${it.name}${groups ? ` · ${groups[gi].name}` : ""}`} invalid={bad("Не указана доплата") && !(it.pay[key] > 0)} disabled={disabled}
      onChange={v => change(x => { const t = x.items[k]; if (v === undefined) delete t.pay[key]; else t.pay[key] = v; })} /></td>)}
     <td><select className="eq-inp" aria-label="Единица доплаты" value={it.unit} disabled={disabled} onChange={e => change(x => { x.items[k].unit = e.target.value as MotUnit; })}>{(Object.keys(unitNames) as MotUnit[]).map(u => <option key={u} value={u}>{unitNames[u]}</option>)}</select></td>
     <td>{!disabled && <button type="button" className="eq-ibtn mo-xdel" title="Убрать товар" aria-label={`Убрать ${it.name}`} onClick={() => change(x => { x.items.splice(k, 1); })}><Icon name="close" /></button>}</td>
    </tr>; })}</tbody>
  </table></div> : <div className="sp-note">Товаров пока нет — найдите их по коду или названию.</div>}
 </div>;
}

// Uploads a file on choice; busy while it goes, the error under the field.
function FilePick({ accept, label, hint, invalid, disabled, onFile, button = false }: { accept: string; label: string; hint?: string; invalid?: boolean; disabled: boolean; onFile: (f: MotFile) => void; button?: boolean }) {
 const [busy, setBusy] = useState(false);
 const [error, setError] = useState("");
 async function pick(file: File | undefined) {
  if (!file) return;
  setBusy(true); setError("");
  try { onFile(await uploadMotivationFile(file)); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
 }
 const input = <input type="file" accept={accept} hidden disabled={disabled || busy} onChange={e => { void pick(e.target.files?.[0]); e.target.value = ""; }} />;
 return <>
  {button ? <label className={`eq-btn sm${disabled || busy ? " off" : ""}`}><Icon name="upload" />{busy ? "Загрузка…" : label}{input}</label>
   : <label className={`mo-drop${invalid ? " bad" : ""}${disabled ? " off" : ""}`}><Icon name="upload" /><span><b>{busy ? "Загрузка…" : label}</b>{hint && <small>{hint}</small>}</span>{input}</label>}
  {error && <span className="mo-ferr" role="alert">{error}</span>}
 </>;
}

// The preview card of the widget (the seller sees the same): the pay of the first group, a sample result.
function previewCard(d: MotAction, state: "run" | "results", groupID?: string): MotCard {
 const key = groupID ?? payKeys(d)[0];
 return {
  id: d.id, name: widgetName(d) || "Название акции", title: d.name, from: d.from, to: d.to, note: d.note, sub: d.widget.sub || actionSub(d), image: d.widget.image, background: d.widget.background,
  show: d.widget.show, details: d.widget.details, details_file: d.widget.details_file, group: d.groups?.find(g => g.id === key)?.name ?? "",
  items: d.items.filter(i => i.pay[key] > 0).map(i => ({ code: i.code, name: i.name, unit: i.unit, pay: i.pay[key] })), state,
  mine: d.widget.show.my ? { sum: 18400, earn: 620 } : null, results: null,
 };
}

// A popup over the window (the preview of «Подробнее» and of the results).
function Popup({ title, sub, onClose, children }: { title: string; sub: string; onClose: () => void; children: ReactNode }) {
 useEffect(() => {
  const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
  document.addEventListener("keydown", key, true);
  return () => document.removeEventListener("keydown", key, true);
 }, [onClose]);
 return <div className="mo-pop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
  <div className="mo-popc" role="dialog" aria-label={title}>
   <div className="mo-poph"><span className="mw-i"><AwardIcon /></span><div><b>{title}</b><small>{sub}</small></div><button type="button" className="eq-ibtn" aria-label="Закрыть" onClick={onClose}><Icon name="close" /></button></div>
   <div className="mo-popb">{children}</div>
  </div>
 </div>;
}

// «Виджет»: the picture and the background, the name and the line under it, what else to show, «Подробнее», the dates
// of the widget; on the right — the card as the seller sees it (during the action or with the results).
function WidgetTab({ d, today, change, disabled, bad }: TabProps & { today: string }) {
 const [state, setState] = useState<"run" | "results">("run");
 const [details, setDetails] = useState(false);
 const [detailGroup, setDetailGroup] = useState(d.groups?.[0]?.id ?? ALL);
 const [results, setResults] = useState(false);
 const w = d.widget;
 const set = (f: (x: MotAction["widget"]) => void) => change(x => f(x.widget));
 const custom = !!w.background && !backgrounds.includes(w.background);
 const same = w.from === d.from && w.to === d.to;
 const week = d.results.from === addDays(d.to, 1) && d.results.to === addDays(d.to, 7);
 const toggle = (k: keyof MotAction["widget"]["show"], label: string, wide = false) => <label className={wide ? "mo-wtg" : "mo-wchk"}><input type="checkbox" className="sp-ck" checked={w.show[k]} disabled={disabled} onChange={e => set(x => { x.show[k] = e.target.checked; })} /><b>{label}</b></label>;
 const card = previewCard(d, state);
 const previewToday = state === "run" ? (today < d.from ? today : today > d.to ? d.from : today) : today;
 return <div className="mo-wgrid">
  <div className="mo-wset">
   <div className="sp-fld">Картинка и фон
    {w.image ? <div className="mo-wban">
     {/* eslint-disable-next-line @next/next/no-img-element */}
     <img src={`/api/rms/motivation/files/${w.image.id}`} alt="Картинка виджета" />
     {!disabled && <div className="mo-wbb"><FilePick accept="image/png,image/jpeg,image/webp,image/gif" label="Заменить" disabled={disabled} onFile={f => set(x => { x.image = f; })} button /><button type="button" className="eq-btn sm" onClick={() => set(x => { x.image = null; })}>Убрать</button></div>}
    </div> : <FilePick accept="image/png,image/jpeg,image/webp,image/gif" label="Загрузить картинку" hint="PNG, JPG · 580×200, до 10 МБ" invalid={bad("нечего показать")} disabled={disabled} onFile={f => set(x => { x.image = f; })} />}
    <div className="mo-wbg">{backgrounds.map(c => <button key={c || "white"} type="button" className={`mo-sw${(w.background || "") === c ? " on" : ""}`} style={{ background: c || "#fff" }} title={c || "Белый"} aria-label={`Фон ${c || "белый"}`} disabled={disabled} onClick={() => set(x => { x.background = c; })} />)}
     <label className={`mo-sw cst${custom ? " on" : ""}`} title="Свой цвет" style={custom ? { background: w.background } : undefined}><input type="color" value={w.background || "#ffffff"} disabled={disabled} onChange={e => set(x => { x.background = e.target.value; })} /></label></div>
   </div>
   <div className="sp-fld"><span className="mo-wfh">{toggle("name", "Название", true)}<span className="mo-wcnt">{w.name.length}/{WIDGET_NAME}</span></span>
    <input className="eq-inp" value={w.name} placeholder={d.name.trim() || "Как название акции"} maxLength={WIDGET_NAME} disabled={disabled || !w.show.name} onChange={e => set(x => { x.name = e.target.value; })} /></div>
   <div className="sp-fld"><span className="mo-wfh">{toggle("pay", "Строка под названием", true)}<span className="mo-wcnt">{w.sub.length}/{WIDGET_SUB}</span></span>
    <input className="eq-inp" value={w.sub} placeholder={actionSub(d)} maxLength={WIDGET_SUB} disabled={disabled || !w.show.pay} onChange={e => set(x => { x.sub = e.target.value; })} /></div>
   <div className="mo-wrow">{toggle("left", "Сколько дней осталось")}{toggle("my", "Мой результат")}</div>
   <div className="sp-fld"><span className="mo-wfh">По нажатию «Подробнее»<span className="sp" /><button type="button" className="sp-lnk" onClick={() => setDetails(true)}>Посмотреть</button></span>
    <div className="mo-wdet"><div className="mo-wrad">{([["list", "Товары и текст"], ["file", "Файл"]] as const).map(([v, l]) => <label key={v}><input type="radio" name="mo-wdm" checked={w.details === v} disabled={disabled} onChange={() => set(x => { x.details = v; })} />{l}</label>)}</div>
     {w.details === "list" ? <textarea className="eq-inp" rows={5} maxLength={500} placeholder="Текст над списком товаров" value={d.note} disabled={disabled} onChange={e => change(x => { x.note = e.target.value; })} />
      : w.details_file ? <div className="mo-wban col"><span className="mo-wfile">{w.details_file.name}</span>{!disabled && <div className="mo-wbb"><FilePick accept=".pdf,image/png,image/jpeg,image/webp" label="Заменить" disabled={disabled} onFile={f => set(x => { x.details_file = f; })} button /><button type="button" className="eq-btn sm" onClick={() => set(x => { x.details_file = null; })}>Убрать</button></div>}</div>
      : <FilePick accept=".pdf,image/png,image/jpeg,image/webp" label="Загрузить файл" hint="PDF, JPG, PNG · до 10 МБ" invalid={bad("Подробнее")} disabled={disabled} onFile={f => set(x => { x.details_file = f; })} />}</div></div>
  </div>
  <div className="mo-wpv">
   <span className="eq-seg">{([["run", "Во время акции"], ["results", "Итоги"]] as const).map(([v, l]) => <button key={v} type="button" className={state === v ? "on" : ""} onClick={() => setState(v)}>{l}</button>)}</span>
   <div className="mo-spv"><div className="mo-card"><MotCardView card={card} today={previewToday} onMore={() => setDetails(true)} onResults={() => setResults(true)} /></div></div>
   {state === "results" ? <div className="mo-wdt">
    <label className="sp-fld">Итоги с<input type="date" className={`eq-inp${bad("итог") ? " bad" : ""}`} value={d.results.from} onChange={e => change(x => { x.results.from = e.target.value; })} /></label>
    <div className="sp-fld"><span className="mo-wfh">по{!week && d.to && <button type="button" className="sp-lnk mo-r" onClick={() => change(x => { x.results.from = addDays(x.to, 1); x.results.to = addDays(x.to, 7); })}>неделя после акции</button>}</span>
     <input type="date" className={`eq-inp${bad("итог") ? " bad" : ""}`} value={d.results.to} aria-label="Итоги по" onChange={e => change(x => { x.results.to = e.target.value; })} /></div>
   </div> : <div className="mo-wdt">
    <label className="sp-fld">Показывать с<input type="date" className={`eq-inp${bad("виджете") ? " bad" : ""}`} value={w.from} disabled={disabled} onChange={e => set(x => { x.from = e.target.value; })} /></label>
    <div className="sp-fld"><span className="mo-wfh">по{!disabled && !same && <button type="button" className="sp-lnk mo-r" onClick={() => change(x => { x.widget.from = x.from; x.widget.to = x.to; })}>как даты акции</button>}</span>
     <input type="date" className={`eq-inp${bad("виджете") ? " bad" : ""}`} value={w.to} aria-label="Показывать по" disabled={disabled} onChange={e => set(x => { x.to = e.target.value; })} /></div>
   </div>}
   <small className="mo-u">{state === "results" ? "Метка «итоги» появится на виджете в эти дни, если итоги загружены на вкладке «Итоги»." : "«Мой результат» — пример: у продавца считается по его чекам."}</small>
  </div>
  {details && <Popup title={widgetName(d) || "Название акции"} sub={d.from && d.to ? period(d.from, d.to) : ""} onClose={() => setDetails(false)}>
   {d.groups?.length && w.details === "list" ? <div className="mo-dgr">{d.groups.map(g => <button key={g.id} type="button" className={g.id === detailGroup ? "on" : ""} onClick={() => setDetailGroup(g.id)}>{g.name || "Без названия"}</button>)}</div> : null}
   <MotDetailsBody card={previewCard(d, "run", d.groups?.length ? detailGroup : undefined)} />
  </Popup>}
  {results && <Popup title={widgetName(d) || "Название акции"} sub={`Итоги${d.from && d.to ? ` · ${period(d.from, d.to)}` : ""}`} onClose={() => setResults(false)}><ResultsPreview d={d} /></Popup>}
 </div>;
}

// The results of a key as the seller sees them: the podium and the list (or the top 10), or the file.
function ResultsView({ d, k }: { d: MotAction; k: string }) {
 const r = d.results;
 if (r.mode === "file") { const f = r.files[k]; return f ? <MotFileView file={f} /> : <div className="mo-rph"><Icon name="upload" /><b>Файл не загружен</b></div>; }
 const rows = r.data[k]?.rows.slice().sort(byEarn);
 if (!rows?.length) return <div className="mo-rph"><Icon name="sheet" /><b>Нет данных</b><span>Загрузите таблицу продавцов</span></div>;
 return <ResultsTable rows={rows} top={r.template === "top"} />;
}
function ResultsTable({ rows, top }: { rows: MotRow[]; top: boolean }) {
 const max = rows[0]?.earn || 1;
 const list = top ? rows.slice(0, 10) : rows;
 return <div className="mo-rt">
  {!top && <div className="mo-rpod">{[1, 0, 2].map(i => rows[i] ? <div key={i} className={`mo-rnm p${i + 1}`}><span className="pl">{i + 1} место</span><b>{rows[i].seller}</b><span className="pc">+{rub(rows[i].earn)} ₽</span><small>{rows[i].store}</small></div> : <div key={i} />)}</div>}
  <div className="mo-rlist">{list.map((v, i) => <div key={i} className="mo-rrow"><span className={`mo-rk${i < 3 ? ` g${i + 1}` : ""}`}>{i + 1}</span>
   <span className="mo-rmain"><span>{v.seller}</span><span className="mo-rbar"><i style={{ width: `${Math.max(3, v.earn / max * 100).toFixed(1)}%` }} /></span></span>
   <span className="mo-rval"><b>+{rub(v.earn)} ₽</b><small>{v.store}</small></span></div>)}</div>
 </div>;
}
function ResultsPreview({ d }: { d: MotAction }) {
 const keys = resultKeys(d);
 const [k, setK] = useState(keys[0][0]);
 const key = keys.some(v => v[0] === k) ? k : keys[0][0];
 return <>
  {keys.length > 1 && <div className="mo-dgr">{keys.map(([id, name]) => <button key={id} type="button" className={id === key ? "on" : ""} onClick={() => setK(id)}>{name}</button>)}</div>}
  <ResultsView d={d} k={key} />
 </>;
}

// «Итоги»: what «итоги» on the widget opens — the podium or the top 10 by a table of the sellers from Excel, or a ready
// file (PDF, picture, HTML page); one for the action or by group.
function ResultsTab({ d, list, change, disabled }: { d: MotAction; list: MotList; change: TabProps["change"]; disabled: boolean }) {
 const r = d.results;
 const keys = resultKeys(d);
 const [k, setK] = useState(keys[0][0]);
 const key = keys.some(v => v[0] === k) ? k : keys[0][0];
 const [error, setError] = useState("");
 const mode = r.mode === "file" ? "file" : r.template;
 const storeNames = useMemo(() => new Map(list.stores.map(s => [s.id, s.name])), [list.stores]);
 async function readData(id: string, file: File | undefined) {
  if (!file) return;
  setError("");
  try {
   const parsed = parseResults(await readSheet(file.name, new Uint8Array(await file.arrayBuffer())));
   if ("error" in parsed) { setError(`${file.name}: ${parsed.error}`); return; }
   change(x => { x.results.data[id] = { file: file.name.slice(0, 200), at: new Date().toISOString().slice(0, 16), user: getCurrentUser()?.name ?? "", rows: parsed.rows }; });
   setK(id);
  } catch (e) { setError(`${file.name}: ${(e as Error).message}`); }
 }
 function template(id: string) {
  const stores = id === ALL ? actionStores(d, list.stores) : d.groups?.find(g => g.id === id)?.stores ?? [];
  const name = id === ALL ? "" : ` — ${d.groups?.find(g => g.id === id)?.name ?? ""}`;
  saveXlsx(`Шаблон итогов — ${widgetName(d) || "акция"}${name}.xlsx`, "Итоги", [["Продавец", "Магазин", "Продажи товаров акции, ₽", "Доплата, ₽"], ...stores.map(s => ["", storeNames.get(s) ?? "", "", ""])], [24, 28, 24, 14]);
 }
 return <div className="mo-wgrid mo-rgrid">
  <div className="mo-wset">
   <div className="mo-rtop">
    <label className="sp-fld">По нажатию «итоги» на виджете<select className="eq-inp" value={mode} disabled={disabled} onChange={e => change(x => { const v = e.target.value; if (v === "file") x.results.mode = "file"; else { x.results.mode = "template"; x.results.template = v as "podium" | "top"; } })}>
     <option value="podium">Пьедестал и список продавцов</option><option value="top">Топ-10 продавцов</option><option value="file">Готовый файл</option></select></label>
    {d.groups?.length ? <div className="sp-fld">Итоги<div className="mo-wrad h">{([["all", "Общие"], ["groups", "По группам"]] as const).map(([v, l]) => <label key={v}><input type="radio" name="mo-rscope" checked={r.scope === v} disabled={disabled}
     onChange={() => change(x => { x.results.scope = v; x.results.files = {}; x.results.data = {}; })} />{l}</label>)}</div></div> : null}
   </div>
   {r.mode === "file" ? <div className="sp-fld">Файл{keys.length > 1 ? "ы по группам" : ""} <span className="mo-u">· PDF, картинка или HTML, до 10 МБ</span>
    <div className="mo-rdl">{keys.map(([id, name]) => { const f = r.files[id]; return <div key={id} className={`mo-rdr${keys.length > 1 ? "" : " ng"}`}>{keys.length > 1 && <b>{name}</b>}
     {f ? <span className="mo-rdf"><Icon name="download" /><span>{f.name}</span></span> : <span className="mo-rdf e">не загружен</span>}
     <FilePick accept=".pdf,.html,.htm,image/png,image/jpeg,image/webp" label={f ? "Заменить" : "Загрузить"} disabled={disabled} onFile={v => { change(x => { x.results.files[id] = v; }); setK(id); }} button />
     {f ? <button type="button" className="eq-ibtn mo-xdel" title="Убрать файл" aria-label={`Убрать файл ${name}`} onClick={() => change(x => { delete x.results.files[id]; })}><Icon name="close" /></button> : <span />}
    </div>; })}</div></div>
    : <div className="sp-fld"><span className="mo-wfh">Таблица продавцов <span className="mo-u">· Excel или CSV: продавец, магазин, продажи, доплата</span></span>
     <div className="mo-rdl">{keys.map(([id, name]) => { const x = r.data[id]; return <div key={id} className={`mo-rdr${keys.length > 1 ? "" : " ng"}`}>{keys.length > 1 && <b>{name}</b>}
      {x ? <span className="mo-rdf"><Icon name="sheet" /><span>{x.file}</span><small>{x.rows.length} прод.</small></span> : <span className="mo-rdf e">не загружена</span>}
      <span className="mo-rbtns"><label className={`eq-btn sm${disabled ? " off" : ""}`}><Icon name="upload" />{x ? "Заменить" : "Загрузить"}<input type="file" accept=".xlsx,.csv" hidden disabled={disabled} onChange={e => { void readData(id, e.target.files?.[0]); e.target.value = ""; }} /></label>
       <button type="button" className="sp-lnk" onClick={() => template(id)}>шаблон</button></span>
      {x ? <button type="button" className="eq-ibtn mo-xdel" title="Убрать таблицу" aria-label={`Убрать таблицу ${name}`} onClick={() => change(v => { delete v.results.data[id]; })}><Icon name="close" /></button> : <span />}
     </div>; })}</div></div>}
   {error && <p role="alert" className="sp-err">{error}</p>}
   <div className="sp-note">Продавцы видят итоги {r.from && r.to ? `с ${r.from.slice(8, 10)}.${r.from.slice(5, 7)} по ${r.to.slice(8, 10)}.${r.to.slice(5, 7)}` : "в даты, заданные на вкладке «Виджет»"}. Даты показа итогов — на вкладке «Виджет» → «Итоги».</div>
  </div>
  <div className="mo-wpv">
   {keys.length > 1 && <div className="mo-dgr">{keys.map(([id, name]) => <button key={id} type="button" className={id === key ? "on" : ""} onClick={() => setK(id)}>{name}</button>)}</div>}
   <div className="mo-rpv"><ResultsView d={d} k={key} /></div>
  </div>
 </div>;
}
