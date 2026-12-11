"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { loadPriceHistory, loadPriceModels, loadPrices, loadPricingStores, savePriceModel } from "@/entities/pricing/api";
import {
 COLUMNS_KEY, daysFrom, delta, emptyFilter, filterProducts, formatDay, formatDelta, formatRub, hierarchy, historyOf, isOpen, maxModelName, modelName, PAGE_SIZE, priceFlags, recent, RECENT_DAYS, searchStores, storeColumns, storePrice, storeStatus,
 type ModelPrice, type PriceFilter, type PriceModel, type PriceRecord, type PricedProduct, type PricingStore,
} from "@/entities/pricing/model";
import { displayName, localToday, plural } from "@/entities/markdown/model";
import { ManagerShell } from "../admin/manager-shell";
import { Drawer } from "../equipment/drawer";
import { Help } from "../equipment/equipment-ui";
import "./pricing.css";

// «АРМ ценообразователя» in its operational version (from the «АРМ ценообразователя» prototype): «Цены» — the prices of
// 1C by the pricing models, «Торговые точки» — the stores with their models (?section=stores). The models are the price
// types of 1C the stores sell by, named here. For the roles given the application and the admins (RMS checks it too).
export function PricingPage() {
 const stores = useSearchParams().get("section") === "stores";
 return <ManagerShell active={stores ? "pricingStores" : "prices"} title="АРМ ценообразователя">{() => stores ? <StoresView /> : <PricesView />}</ManagerShell>;
}

function useToast() {
 const [toast, setToast] = useState("");
 useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 2600); return () => clearTimeout(t); }, [toast]);
 return [toast, setToast] as const;
}
function usePricingData<T>(load: () => Promise<T>) {
 const [data, setData] = useState<T | null>(null);
 const [error, setError] = useState("");
 const [version, setVersion] = useState(0);
 useEffect(() => {
  let alive = true;
  load().then(v => { if (alive) { setData(v); setError(""); } }).catch((e: Error) => { if (alive) setError(e.message); });
  return () => { alive = false; };
 }, [load, version]);
 return { data, setData, error, reload: useCallback(() => setVersion(v => v + 1), []) };
}
const loadPricesAll = () => Promise.all([loadPriceModels(), loadPrices(), loadPricingStores()]);
const loadStoresAll = () => Promise.all([loadPriceModels(), loadPricingStores()]);

/* ---------- Цены ---------- */
function PricesView() {
 const { data, error, reload } = usePricingData(loadPricesAll);
 const [mode, setMode] = useState<"cmp" | "model">("cmp");
 const [model, setModel] = useState("");
 const [f, setF] = useState<PriceFilter>(emptyFilter);
 const [page, setPage] = useState(0);
 const [open, setOpen] = useState<PricedProduct | null>(null);
 const today = localToday(new Date());
 const models = useMemo(() => data?.[0] ?? [], [data]), products = useMemo(() => data?.[1] ?? [], [data]), stores = useMemo(() => data?.[2] ?? [], [data]);
 const [cols, setCols] = useStoredColumns();
 const added = useMemo(() => storeColumns(cols, stores, models), [cols, stores, models]);
 const current = models.find(m => m.price_type === model) ?? models[0];
 const shown = useMemo(() => (mode === "model" && current ? [current] : models).map(m => m.price_type), [mode, current, models]);
 const list = useMemo(() => filterProducts(products, f, shown, today, mode === "cmp" ? added : []), [products, f, shown, today, mode, added]);
 // The columns of the matrix: each model (its flagship stands for it), then the stores of the model added by hand.
 const columns = models.flatMap(m => [{ key: m.price_type, m, store: null as PricingStore | null }, ...added.filter(v => v.price_type === m.price_type).map(v => ({ key: v.id, m, store: v as PricingStore | null }))]);
 const addable = models.map(m => ({ m, list: stores.filter(v => v.price_type === m.price_type && isOpen(v) && v.id !== m.flagship_store_id && !added.some(a => a.id === v.id)) })).filter(g => g.list.length);
 const levels = useMemo(() => hierarchy(products.filter(p => f.hidden || (!p.archived && !p.inactive)), f), [products, f]);
 const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE)), at = Math.min(page, pages - 1);
 const rows = list.slice(at * PAGE_SIZE, at * PAGE_SIZE + PAGE_SIZE);
 const storeName = (id: string) => { const s = stores.find(v => v.id === id); return s ? s.name : ""; };
 const set = (patch: Partial<PriceFilter>) => { setF(v => ({ ...v, ...patch })); setPage(0); };
 const filtered = f.q || f.category || f.flag !== "all" || f.hidden;
 const unnamed = models.filter(m => !m.name).length;
 return <div className="pr-page">
  <div className="eq-head"><div><h1>Цены <Help>
   <p><b>Действующие цены 1С по моделям ценообразования.</b> Модель — тип цен 1С, по которому продают торговые точки; название и флагманскую точку модели задают в разделе «Торговые точки».</p>
   <p>«Товары × модели» — цена каждой модели рядом; «По модели» — подробно по одной: прежняя цена, изменение, дата, запланированная новая цена и акция.</p>
   <p>«+ Добавить магазин…» — колонка магазина рядом с его моделью: регулярная цена у магазина та же, что у модели (1С ведёт её по типу цен), акционная — по его акционному типу цен, у части магазинов он свой. Колонки запоминаются в этом браузере.</p>
   <p>Стрелка с процентом — цена изменилась за последние {RECENT_DAYS} дней; «→» — 1С уже назначила новую цену с указанной даты; фиолетовым — акционная цена модели и её окончание.</p>
   <p>Щелчок по строке — история цен товара. Расчёт цен по схемам, себестоимость и конкуренты появятся в следующих версиях — пока цены назначает 1С.</p>
  </Help></h1><p>Действующие цены 1С по моделям ценообразования</p></div><span className="sp" />
   <div className="eq-seg" role="radiogroup" aria-label="Вид">{([["cmp", "Товары × модели"], ["model", "По модели"]] as const).map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={mode === k} className={mode === k ? "on" : ""} onClick={() => { setMode(k); setPage(0); }}>{l}</button>)}</div>
   <button type="button" className="eq-btn" onClick={reload}>Обновить</button></div>
  {error && <p role="alert" className="eq-error">{error}</p>}
  {unnamed > 0 && <p className="eq-note">У {unnamed} {plural(unnamed, "модели", "моделей", "моделей")} нет названия — задайте его в разделе «Торговые точки».</p>}
  <div className="eq-card">
   {mode === "model" && models.length > 0 && <div className="pr-bar"><span className="dim small">Модель</span>
    <div className="eq-seg" role="radiogroup" aria-label="Модель">{models.map(m => <button key={m.price_type} type="button" role="radio" aria-checked={current?.price_type === m.price_type} className={current?.price_type === m.price_type ? "on" : ""} onClick={() => { setModel(m.price_type); setPage(0); }}>{modelName(m)} <span className="num dim">{m.stores}</span></button>)}</div></div>}
   <div className="pr-bar">
    <input type="search" className="eq-inp pr-q" placeholder="Название или код товара" aria-label="Поиск товара" value={f.q} onChange={e => set({ q: e.target.value })} />
    <select className="eq-inp" aria-label="Категория" value={f.category} onChange={e => set({ category: e.target.value, grp: "", subgroup: "" })}><option value="">Все категории</option>{levels.categories.map(([v, n]) => <option key={v} value={v}>{v} ({n})</option>)}</select>
    <span className="dim" aria-hidden="true">›</span>
    <select className="eq-inp" aria-label="Группа" value={f.grp} disabled={!f.category} onChange={e => set({ grp: e.target.value, subgroup: "" })}><option value="">{f.category ? "Все группы" : "Группа"}</option>{levels.groups.map(([v, n]) => <option key={v} value={v}>{v} ({n})</option>)}</select>
    <span className="dim" aria-hidden="true">›</span>
    <select className="eq-inp" aria-label="Подгруппа" value={f.subgroup} disabled={!f.grp} onChange={e => set({ subgroup: e.target.value })}><option value="">{f.grp ? "Все подгруппы" : "Подгруппа"}</option>{levels.subgroups.map(([v, n]) => <option key={v} value={v}>{v} ({n})</option>)}</select>
    <label className="eq-inline small"><input type="checkbox" checked={f.hidden} onChange={e => set({ hidden: e.target.checked })} /> архивные и неактивные</label>
    {filtered && <button type="button" className="eq-btn ghost" onClick={() => { setF(emptyFilter); setPage(0); }}>Сбросить</button>}
   </div>
   <div className="pr-bar"><div className="pr-chips">{priceFlags.map(([k, l]) => <button key={k} type="button" className={`pr-fc${f.flag === k ? " on" : ""}`} aria-pressed={f.flag === k} onClick={() => set({ flag: k })}>{l}</button>)}</div>
    {mode === "cmp" && addable.length > 0 && <><span className="sp" /><select className="eq-inp pr-add" aria-label="Добавить магазин в колонки" value="" onChange={e => { const id = e.target.value; if (id) setCols([...added.map(v => v.id), id]); }}>
     <option value="">+ Добавить магазин…</option>{addable.map(g => <optgroup key={g.m.price_type} label={modelName(g.m)}>{g.list.map(v => <option key={v.id} value={v.id}>{v.code} · {v.name}</option>)}</optgroup>)}</select>
     <StoreSearch groups={addable} onAdd={id => setCols([...added.map(v => v.id), id])} /></>}</div>
   {mode === "cmp" && added.length > 0 && <div className="pr-bar"><div className="pr-chips">{added.map(v => <button key={v.id} type="button" className="pr-fc pr-col" title="Убрать колонку магазина" aria-label={`Убрать колонку магазина ${v.code} ${v.name}`} onClick={() => setCols(added.filter(a => a.id !== v.id).map(a => a.id))}>{v.code} {v.name} <span aria-hidden="true">✕</span></button>)}</div></div>}
   <div className="eq-tw pr-tw">{mode === "cmp" ? <table className="eq-t pr-t pr-mx">
     <thead><tr><th className="pr-stk">Товар</th>{columns.map(({ key, m, store }) => store
      ? <th key={key} className="r pr-scol" title={`${modelName(m)} · ${store.code} ${store.name}`}><b>{modelName(m)}</b><small>{store.code} {store.name}{store.promo_type !== m.promo_type && <span className="pr-own"> · {store.promo_type ? "свои акции" : "без акций"}</span>}</small></th>
      : <th key={key} className="r" title={modelName(m)}><b>{modelName(m)}</b><small>{m.flagship_store_id ? `★ ${storeName(m.flagship_store_id)}` : m.name ? `${m.stores} ${plural(m.stores, "точка", "точки", "точек")}` : "без названия"}</small></th>)}</tr></thead>
     <tbody>{rows.map(p => <tr key={p.id} className="row" tabIndex={0} onClick={() => setOpen(p)} onKeyDown={e => { if (e.key === "Enter") setOpen(p); }}>
      <td className="nm pr-stk"><ProductCell p={p} /></td>
      {columns.map(({ key, m, store }) => <td key={key} className={`r${store ? " pr-scol" : ""}`}><PriceCell p={store ? storePrice(p, store) : p.prices[m.price_type]} weight={p.is_weight} today={today} /></td>)}</tr>)}</tbody></table>
    : <table className="eq-t pr-t">
     <thead><tr><th>Товар</th><th className="r">Действующая</th><th className="r">Была</th><th className="r">Изменение</th><th>Изменена</th><th>Новая цена</th><th>Акция</th></tr></thead>
     <tbody>{current && rows.map(p => { const v = p.prices[current.price_type], d = delta(v); return <tr key={p.id} className="row" tabIndex={0} onClick={() => setOpen(p)} onKeyDown={e => { if (e.key === "Enter") setOpen(p); }}>
      <td className="nm pr-wrap"><ProductCell p={p} /></td>
      <td className="r num"><b>{formatRub(v?.price ?? null, p.is_weight)}</b></td>
      <td className="r num dim">{formatRub(v?.prev ?? null, p.is_weight)}</td>
      <td className={`r num ${d === null ? "dim" : d > 0 ? "up" : "down"}`}>{formatDelta(d) || "—"}</td>
      <td className="num">{v?.changed_at ? <>{formatDay(v.changed_at)}{recent(v, today) && <small className="pr-new">новая</small>}</> : "—"}</td>
      <td className="num">{v?.next !== null && v?.next !== undefined ? <span className="pr-next">{formatRub(v.next, p.is_weight)} <small>с {formatDay(v.next_at)}</small></span> : <span className="dim">—</span>}</td>
      <td className="num">{v?.promo !== null && v?.promo !== undefined ? <span className="pr-promo">{formatRub(v.promo, p.is_weight)}{v.promo_end && <small> до {formatDay(v.promo_end)}</small>}</span> : <span className="dim">—</span>}</td>
     </tr>; })}</tbody></table>}
    {data === null && !error ? <p role="status" className="eq-empty">Загрузка цен…</p> : data !== null && !rows.length && <p className="eq-empty">{models.length ? "Нет товаров под выбранные фильтры" : "Нет моделей: у торговых точек не указан тип цен"}</p>}
   </div>
   <div className="pr-pager"><span>{list.length} {plural(list.length, "товар", "товара", "товаров")}</span><span className="sp" />
    <button type="button" className="eq-btn" disabled={at <= 0} onClick={() => setPage(at - 1)} aria-label="Предыдущая страница">←</button><span className="num">{at + 1} / {pages}</span>
    <button type="button" className="eq-btn" disabled={at >= pages - 1} onClick={() => setPage(at + 1)} aria-label="Следующая страница">→</button></div>
  </div>
  {open && <HistoryDrawer p={open} models={models} onClose={() => setOpen(null)} />}
 </div>;
}

// The search of a store to add as a column: by the code, the name or the address; the arrows choose, Enter adds.
function StoreSearch({ groups, onAdd }: { groups: { m: PriceModel; list: PricingStore[] }[]; onAdd: (id: string) => void }) {
 const [q, setQ] = useState("");
 const [open, setOpen] = useState(false);
 const [active, setActive] = useState(0);
 const found = useMemo(() => searchStores(groups, q), [groups, q]);
 const at = Math.min(active, Math.max(0, found.length - 1));
 const shown = open && q.trim() !== "";
 const add = (id: string) => { onAdd(id); setQ(""); setActive(0); };
 function key(e: KeyboardEvent<HTMLInputElement>) {
  if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setOpen(true); if (found.length) setActive((at + (e.key === "ArrowDown" ? 1 : found.length - 1)) % found.length); }
  else if (e.key === "Enter" && shown && found[at]) { e.preventDefault(); add(found[at].store.id); }
  else if (e.key === "Escape") setOpen(false);
 }
 return <div className="pr-ss">
  <input type="search" className="eq-inp" role="combobox" aria-expanded={shown} aria-controls="pr-ss-list" aria-autocomplete="list" aria-activedescendant={shown && found[at] ? `pr-ss-${found[at].store.id}` : undefined}
   placeholder="Найти магазин…" aria-label="Найти магазин для колонки: код, название или адрес" autoComplete="off" value={q}
   onChange={e => { setQ(e.target.value); setActive(0); setOpen(true); }} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} onKeyDown={key} />
  {shown && <ul id="pr-ss-list" role="listbox" aria-label="Найденные магазины" className="pr-ss-list">
   {found.length ? found.map(({ group, store }, i) => <li key={store.id} id={`pr-ss-${store.id}`} role="option" aria-selected={i === at} className={i === at ? "on" : ""}
    onMouseDown={e => e.preventDefault()} onMouseEnter={() => setActive(i)} onClick={() => add(store.id)}>
    <b>{store.code} · {store.name}</b><small>{modelName(group.m)}{store.address ? ` · ${store.address}` : ""}</small></li>)
   : <li className="pr-ss-none" role="presentation">Магазин не найден или уже в колонках</li>}
  </ul>}
 </div>;
}

// The store columns of the matrix, kept in the browser (the server renders none; another tab changing them is followed).
const COLUMNS_EVENT = "pricing-columns-change";
const noColumns: string[] = [];
let columnsRaw: string | null | undefined, columnsValue = noColumns;
function columnsSnapshot() {
 const raw = window.localStorage.getItem(COLUMNS_KEY);
 if (raw !== columnsRaw) {
  columnsRaw = raw;
  try { const v: unknown = JSON.parse(raw ?? "[]"); columnsValue = Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : noColumns; } catch { columnsValue = noColumns; }
 }
 return columnsValue;
}
function columnsSubscribe(callback: () => void) {
 window.addEventListener(COLUMNS_EVENT, callback);
 window.addEventListener("storage", callback);
 return () => { window.removeEventListener(COLUMNS_EVENT, callback); window.removeEventListener("storage", callback); };
}
function saveColumns(v: string[]) {
 try { window.localStorage.setItem(COLUMNS_KEY, JSON.stringify(v)); } catch { /* storage off — the columns are not kept */ }
 window.dispatchEvent(new Event(COLUMNS_EVENT));
}
function useStoredColumns() {
 return [useSyncExternalStore(columnsSubscribe, columnsSnapshot, () => noColumns), saveColumns] as const;
}

function ProductCell({ p }: { p: PricedProduct }) {
 return <><b>{displayName(p.name)}</b><small>{p.code}{p.category ? ` · ${[p.category, p.grp, p.subgroup].filter(Boolean).join(" › ")}` : ""}{p.archived && <span className="eq-chip pr-flag">архив</span>}{p.inactive && <span className="eq-chip pr-flag">не активный</span>}</small></>;
}
// A cell of the matrix: the regular price with its recent change, the next one 1C set and the promotional one.
function PriceCell({ p, weight, today }: { p: ModelPrice | undefined; weight: boolean; today: string }) {
 if (!p || p.price === null) return <span className="dim">—</span>;
 const d = delta(p), fresh = recent(p, today);
 return <div className="pr-cell">
  <b className="num">{formatRub(p.price, weight)}</b>
  {fresh && d !== null && formatDelta(d) && <small className={`num ${d > 0 ? "up" : "down"}`} title={`Изменена ${formatDay(p.changed_at)}, была ${formatRub(p.prev, weight)}`}>{d > 0 ? "↑" : "↓"} {formatDelta(d)}</small>}
  {p.next !== null && <small className="pr-next num" title={`1С назначила новую цену с ${formatDay(p.next_at)}`}>→ {formatRub(p.next, weight)} с {formatDay(p.next_at)}</small>}
  {p.promo !== null && <small className="pr-promo num" title={p.promo_end ? `Акция до ${formatDay(p.promo_end)}` : "Акция"}>акция {formatRub(p.promo, weight)}</small>}
 </div>;
}

function HistoryDrawer({ p, models, onClose }: { p: PricedProduct; models: PriceModel[]; onClose: () => void }) {
 const [records, setRecords] = useState<PriceRecord[] | null>(null);
 const [error, setError] = useState("");
 useEffect(() => { let alive = true; loadPriceHistory(p.id).then(v => { if (alive) setRecords(v); }).catch((e: Error) => { if (alive) setError(e.message); }); return () => { alive = false; }; }, [p.id]);
 const today = localToday(new Date());
 const list = (rows: PriceRecord[], promo: boolean): ReactNode => rows.length ? <table className="eq-t pr-hist"><tbody>{rows.map((r, i) => { const day = r.period.slice(0, 10), next = rows[i + 1];
  const d = !promo && next && next.price ? (r.price / next.price - 1) * 100 : null;
  return <tr key={`${r.period}-${i}`}><td className="num">{formatDay(day)}{daysFrom(today, day) > 0 && <small className="pr-next"> запланирована</small>}</td>
   <td className="r num">{promo && r.price === 0 ? <span className="dim">конец акции</span> : formatRub(r.price, p.is_weight)}</td>
   <td className={`r num ${d === null ? "" : d > 0 ? "up" : "down"}`}>{formatDelta(d)}</td></tr>; })}</tbody></table> : <span className="dim small">{promo ? "Акционных цен не было" : "Записей нет"}</span>;
 return <Drawer label={`История цен: ${displayName(p.name)}`} onClose={onClose} title={<>{displayName(p.name)}<small className="pr-sub">{p.code}</small></>}
  footer={<><span className="sp" /><button type="button" className="eq-btn" onClick={onClose}>Закрыть</button></>}>
  <div className="pr-body">
   {error && <p role="alert" className="eq-error">{error}</p>}
   {records === null && !error ? <p role="status" className="eq-empty">Загрузка истории…</p> : records && models.map(m => { const h = historyOf(records, m.price_type), v = p.prices[m.price_type];
    return <section key={m.price_type} className="eq-sec"><h3 className="eq-sec-t">{modelName(m)} · {v ? formatRub(v.price, p.is_weight) : "нет цены"}</h3>
     <div className="pr-hcols"><div><span className="dim small">Регулярная цена</span>{list(h.regular, false)}</div><div><span className="dim small">Акционная цена</span>{list(h.promo, true)}</div></div></section>; })}
   <p className="dim small">Последние 30 записей 1С каждого типа цен, новые сверху.</p>
  </div>
 </Drawer>;
}

/* ---------- Торговые точки ---------- */
function StoresView() {
 const { data, setData, error, reload } = usePricingData(loadStoresAll);
 const models = useMemo(() => data?.[0] ?? [], [data]), stores = useMemo(() => data?.[1] ?? [], [data]);
 const [model, setModel] = useState("");
 const [q, setQ] = useState("");
 const [region, setRegion] = useState("");
 const [format, setFormat] = useState("");
 const [status, setStatus] = useState<"open" | "closed" | "all">("open");
 const [toast, setToast] = useToast();
 const byType = useMemo(() => new Map(models.map(m => [m.price_type, m])), [models]);
 const regions = [...new Set(stores.map(s => s.region).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ru"));
 const formats = [...new Set(stores.map(s => s.format).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ru"));
 const needle = q.trim().toLowerCase();
 const list = stores.filter(s => (!model || (model === "none" ? !s.price_type : s.price_type === model)) && (!region || s.region === region) && (!format || s.format === format) &&
  (status === "all" || (status === "open") === isOpen(s)) && (!needle || `${s.code} ${s.name} ${s.address}`.toLowerCase().includes(needle)));
 const without = stores.filter(s => isOpen(s) && !s.price_type).length;
 const flagships = new Set(models.map(m => m.flagship_store_id).filter(Boolean));
 const saved = (v: PriceModel[], name: string) => { setData(d => d && [v, d[1]]); setToast(`Модель «${name}» сохранена`); };
 return <div className="pr-page">
  <div className="eq-head"><div><h1>Торговые точки <Help>
   <p><b>Каждая точка продаёт по одной модели ценообразования</b> — типу цен 1С; модель точки и её акционный тип цен меняются в 1С.</p>
   <p>Здесь моделям дают названия и выбирают флагманскую точку: её цены представляют модель в разделе «Цены».</p>
   <p>Индивидуальные цены точек появятся в следующих версиях.</p>
  </Help></h1><p>Модели ценообразования и торговые точки</p></div><span className="sp" /><button type="button" className="eq-btn" onClick={reload}>Обновить</button></div>
  {error && <p role="alert" className="eq-error">{error}</p>}
  <div className="eq-card pr-models"><span className="eq-sec-t">Модели ценообразования</span>
   {data === null && !error ? <p role="status" className="eq-empty">Загрузка…</p> : models.length ? <div className="pr-mlist">{models.map(m => <ModelRow key={`${m.price_type}-${m.name}-${m.flagship_store_id}`} m={m} stores={stores.filter(s => s.price_type === m.price_type)} onSaved={saved} onError={setToast} />)}</div> : <p className="eq-empty">У торговых точек не указан тип цен</p>}
   {without > 0 && <small className="warn">У {without} {plural(without, "открытой точки", "открытых точек", "открытых точек")} в 1С не указан тип цен.</small>}
  </div>
  <div className="eq-card">
   <div className="pr-bar"><div className="pr-chips">
    <button type="button" className={`pr-fc${model === "" ? " on" : ""}`} aria-pressed={model === ""} onClick={() => setModel("")}>Все модели</button>
    {models.map(m => <button key={m.price_type} type="button" className={`pr-fc${model === m.price_type ? " on" : ""}`} aria-pressed={model === m.price_type} onClick={() => setModel(m.price_type)}>{modelName(m)} <span className="n">{m.stores}</span></button>)}
    {stores.some(s => !s.price_type) && <button type="button" className={`pr-fc${model === "none" ? " on" : ""}`} aria-pressed={model === "none"} onClick={() => setModel("none")}>Без типа цен</button>}
   </div></div>
   <div className="pr-bar">
    <input type="search" className="eq-inp pr-q" placeholder="Код, название или адрес точки" aria-label="Поиск точки" value={q} onChange={e => setQ(e.target.value)} />
    {regions.length > 0 && <select className="eq-inp" aria-label="Регион" value={region} onChange={e => setRegion(e.target.value)}><option value="">Все регионы</option>{regions.map(v => <option key={v}>{v}</option>)}</select>}
    {formats.length > 0 && <select className="eq-inp" aria-label="Формат" value={format} onChange={e => setFormat(e.target.value)}><option value="">Все форматы</option>{formats.map(v => <option key={v}>{v}</option>)}</select>}
    <div className="eq-seg" role="radiogroup" aria-label="Статус">{([["open", "Открытые"], ["closed", "Закрытые и архив"], ["all", "Все"]] as const).map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={status === k} className={status === k ? "on" : ""} onClick={() => setStatus(k)}>{l}</button>)}</div>
   </div>
   <div className="eq-tw pr-tw"><table className="eq-t pr-t">
    <thead><tr><th>Код</th><th>Точка</th><th>Регион</th><th>Формат</th><th>Статус</th><th>Модель ценообразования</th><th>Акционный тип цен</th></tr></thead>
    <tbody>{list.map(s => { const m = byType.get(s.price_type); return <tr key={s.id}>
     <td className="num">{s.code}</td>
     <td className="nm pr-wrap"><b>{s.name}</b>{flagships.has(s.id) && <span className="eq-chip g pr-flag" title="Флагман модели: его цены представляют модель">★ флагман</span>}<small>{s.address}</small></td>
     <td>{s.region || <span className="dim">—</span>}</td><td>{s.format || <span className="dim">—</span>}</td>
     <td><span className={`eq-chip${isOpen(s) ? " g" : ""}`}>{storeStatus(s)}</span></td>
     <td>{m ? modelName(m) : s.price_type ? <span className="dim">{s.price_type.slice(0, 8)}</span> : <span className="warn">не указан</span>}</td>
     <td>{!s.promo_type ? <span className="dim">нет</span> : m && m.promo_type === s.promo_type ? "как у модели" : <span className="warn" title={s.promo_type}>свой ({s.promo_type.slice(0, 8)})</span>}</td>
    </tr>; })}</tbody></table>
    {data !== null && !list.length && <p className="eq-empty">Нет точек под фильтр</p>}</div>
   <div className="pr-pager"><span>{list.length} {plural(list.length, "точка", "точки", "точек")}</span></div>
  </div>
  {toast && <div className="eq-toast" role="status">{toast}</div>}
 </div>;
}

// A model: its name and its flagship store (one of its open stores), saved together.
function ModelRow({ m, stores, onSaved, onError }: { m: PriceModel; stores: PricingStore[]; onSaved: (v: PriceModel[], name: string) => void; onError: (text: string) => void }) {
 const [name, setName] = useState(m.name);
 const [flagship, setFlagship] = useState(m.flagship_store_id);
 const [busy, setBusy] = useState(false);
 const changed = name.trim() !== m.name || flagship !== m.flagship_store_id;
 const candidates = stores.filter(s => isOpen(s) || s.id === m.flagship_store_id);
 async function save() {
  const v = name.trim();
  if (!v) { onError("Задайте название модели"); return; }
  setBusy(true);
  try { onSaved(await savePriceModel(m.price_type, v, flagship), v); } catch (e) { onError((e as Error).message); } finally { setBusy(false); }
 }
 return <div className="pr-mrow">
  <label className="eq-fl"><span>Название {!m.name && <b className="warn">не задано</b>}</span><input className="eq-inp" maxLength={maxModelName} value={name} placeholder={modelName(m)} onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && changed) void save(); }} /></label>
  <label className="eq-fl"><span>Флагманская точка</span><select className="eq-inp" value={flagship} onChange={e => setFlagship(e.target.value)}><option value="">Не выбрана</option>{candidates.map(s => <option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}</select></label>
  <div className="pr-mmeta"><b className="num">{m.stores}</b> <span className="dim">{plural(m.stores, "открытая точка", "открытые точки", "открытых точек")}</span></div>
  <button type="button" className="eq-btn pri" disabled={!changed || busy} onClick={() => void save()}>{busy ? "Сохранение…" : "Сохранить"}</button>
 </div>;
}
