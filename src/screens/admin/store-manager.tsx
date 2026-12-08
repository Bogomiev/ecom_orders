"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { deleteOwner, loadStoreDirectory, saveOwner, saveStore, saveStores } from "@/entities/store-directory/api";
import {
  bulkChanges, bulkFromSample, bulkPatch, cardPatch, counters, defaultFilters, emptyBulk, emptyHours, fieldErrors, fieldsOf, filterManagers,
  filterStores, formatName, formats, groupByRegion, hoursSummary, hoursTitle, managerGroups, missing, ownerOf, plural, shortName,
  statuses, statusLabel, tagMaxLength, weekdays,
  type Bulk, type DayHours, type DirectoryStore, type DirectoryUser, type Filters, type SpecialDay, type StoreDirectory, type StoreFields, type StoreOwner,
} from "@/entities/store-directory/model";
import { AdminDialog, RefreshButton } from "./admin-controls";
import "./store-directory.css";

// The stores directory of the administration: the stores come from 1C (code, name, address, price types — read-only);
// the administration adds the status, the format, the region, the territorial manager, the owner, the hours and the
// special days, and keeps the sale point tag. Several stores are changed at once by the group change.
export function StoreManager() {
  const [dir, setDir] = useState<StoreDirectory | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const [filters, setFilters] = useState<Filters>(defaultFilters);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [card, setCard] = useState<string | null>(null);
  const [bulk, setBulk] = useState(false);
  const [ownersOpen, setOwnersOpen] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    loadStoreDirectory()
      .then(v => { if (active) { setDir(v); setError(""); } })
      .catch((e: Error) => { if (active) setError(e.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [version]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 4000);
    return () => clearTimeout(timer);
  }, [notice]);

  const merge = (items: DirectoryStore[]) => setDir(d => d && { ...d, stores: d.stores.map(s => items.find(x => x.id === s.id) ?? s) });
  const owners = dir?.owners ?? [];
  const ownersDialog = ownersOpen && dir && <OwnersDialog owners={dir.owners} stores={dir.stores} onClose={() => setOwnersOpen(false)}
    onChange={list => setDir(d => d && { ...d, owners: list })} />;

  const store = card ? dir?.stores.find(s => s.id === card) : undefined;
  if (store && dir) return <>
    <StoreCard key={store.id} store={store} dir={dir} notice={notice} onBack={() => setCard(null)} onOwners={() => setOwnersOpen(true)}
      onSaved={(saved, close) => { merge([saved]); setNotice(`Магазин «${saved.name}» сохранён`); if (close) setCard(null); }} />
    {ownersDialog}
  </>;

  const visible = dir ? filterStores(dir.stores, owners, filters) : [];
  const groups = groupByRegion(visible, dir?.regions ?? []);
  const allOn = visible.length > 0 && visible.every(s => selected.has(s.id));
  const count = dir ? counters(dir.stores, owners) : null;
  const set = (patch: Partial<Filters>) => setFilters(f => ({ ...f, ...patch }));
  function toggle(id: string) { setSelected(v => { const next = new Set(v); if (next.has(id)) next.delete(id); else next.add(id); return next; }); }
  function toggleAll() { setSelected(v => { const next = new Set(v); visible.forEach(s => allOn ? next.delete(s.id) : next.add(s.id)); return next; }); }

  return <div className="admin-panel sd">
    <header className="sd-head">
      {count && <div className="sd-tiles" aria-label="Счётчики магазинов">
        {([[count.active, "действующих"], [count.opening, "открываются"], [count.franchise, "франшиза"], [count.own, "собственных"]] as const).map(([v, l]) =>
          <div key={l} className="sd-tile"><b>{v}</b><span>{l}</span></div>)}
      </div>}
      <div className="admin-actions">
        <button type="button" disabled={!dir} onClick={() => setOwnersOpen(true)}>Владельцы</button>
        <RefreshButton disabled={loading} onClick={() => { setLoading(true); setVersion(v => v + 1); }} />
      </div>
    </header>
    <div className="sd-bar">
      <input className="sd-search" aria-label="Поиск магазинов" placeholder="Название, код или адрес" value={filters.q} onChange={e => set({ q: e.target.value })} />
      <select aria-label="Регион" value={filters.region} onChange={e => set({ region: e.target.value })}>
        <option value="">Все регионы</option>{dir?.regions.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}<option value="0">— регион не указан</option>
      </select>
      <select aria-label="Территориальный управляющий" value={filters.tu} onChange={e => set({ tu: e.target.value })}>
        <option value="">Все ТУ</option>{dir && filterManagers(dir.users, dir.stores).map(u => <option key={u.id} value={u.id}>{shortName(u.name)}</option>)}<option value="0">— ТУ не назначен</option>
      </select>
      <select aria-label="Формат" value={filters.format} onChange={e => set({ format: e.target.value })}>
        <option value="">Все форматы</option>{formats.map(([v, l]) => <option key={v} value={v}>{l}</option>)}<option value="0">— формат не указан</option>
      </select>
      <select aria-label="Статус" value={filters.status} onChange={e => set({ status: e.target.value as Filters["status"] })}>
        <option value="act">Действующие</option><option value="on">Работают</option><option value="opening">Открываются</option><option value="arch">Архивные</option><option value="all">Все статусы</option>
      </select>
      <Segmented label="Владелец" value={filters.owner} onChange={owner => set({ owner })} options={[["all", "Все"], ["own", "Собственные"], ["fr", "Франшиза"]]} />
      <span className="sd-count">{plural(visible.length, "магазин", "магазина", "магазинов")}</span>
    </div>
    {selected.size > 0 && <div className="sd-selbar">
      <b>Выбрано: {plural(selected.size, "магазин", "магазина", "магазинов")}</b>
      <button type="button" className="sd-link" onClick={() => setSelected(new Set())}>снять выбор</button>
      <span className="sd-sp" />
      <button type="button" className="primary" onClick={() => setBulk(true)}>Изменить выбранные</button>
    </div>}
    {notice && <p role="status" className="sd-notice">{notice}</p>}
    {error && <p role="alert" className="admin-error">{error}</p>}
    <div className="files-table-wrap admin-scroll-table" role="region" aria-label="Список магазинов" tabIndex={0}>
      <table className="files-table sd-table">
        <colgroup><col className="sd-c-check" /><col className="sd-c-code" /><col className="sd-c-name" /><col className="sd-c-fmt" /><col className="sd-c-tu" /><col className="sd-c-own" /><col className="sd-c-hrs" /></colgroup>
        <thead><tr>
          <th><input type="checkbox" aria-label="Отметить все" checked={allOn} disabled={!visible.length} onChange={toggleAll} /></th>
          <th>Код</th><th>Магазин</th><th>Формат</th><th>ТУ</th><th>Владелец</th><th>Режим работы</th>
        </tr></thead>
        <tbody>
          {loading && !dir ? <tr><td colSpan={7}><span role="status">Загрузка…</span></td></tr> : groups.map(([region, list]) => <GroupRows key={region || "-"} region={region} count={list.length}>
            {list.map(s => <StoreRow key={s.id} store={s} owners={owners} users={dir?.users ?? []} checked={selected.has(s.id)} onCheck={() => toggle(s.id)} onOpen={() => setCard(s.id)} />)}
          </GroupRows>)}
          {dir && !visible.length && <tr><td colSpan={7} className="files-empty">Ничего не нашли</td></tr>}
        </tbody>
      </table>
    </div>
    {bulk && dir && <BulkDialog dir={dir} ids={[...selected].filter(id => dir.stores.some(s => s.id === id))} onClose={() => setBulk(false)}
      onApplied={items => { merge(items); setBulk(false); setSelected(new Set()); setNotice(`Изменено: ${plural(items.length, "магазин", "магазина", "магазинов")}`); }} />}
    {ownersDialog}
  </div>;
}

function GroupRows({ region, count, children }: { region: string; count: number; children: ReactNode }) {
  return <>
    <tr className="sd-group"><td colSpan={7}>{region || "Регион не указан"} <span>{count}</span></td></tr>
    {children}
  </>;
}

const Warn = ({ children }: { children: ReactNode }) => <span className="sd-chip sd-w">{children}</span>;

function StoreRow({ store: s, owners, users, checked, onCheck, onOpen }: {
  store: DirectoryStore; owners: StoreOwner[]; users: DirectoryUser[]; checked: boolean; onCheck: () => void; onOpen: () => void;
}) {
  const owner = ownerOf(s, owners), tu = users.find(u => u.id === s.tu_user_id), hours = hoursSummary(s.hours), status = statusLabel(s);
  return <tr className={s.status === "arch" ? "sd-arch" : ""} tabIndex={0} onClick={onOpen}
    onKeyDown={e => { if (e.target === e.currentTarget && e.key === "Enter") onOpen(); }}>
    <td onClick={e => e.stopPropagation()}><input type="checkbox" aria-label={`Отметить ${s.name}`} checked={checked} onChange={onCheck} /></td>
    <td className="sd-code">{s.code}</td>
    <td className="sd-name">
      <b>{s.name}</b>{status && <> <span className={`sd-chip ${s.status === "opening" ? "sd-w" : "sd-muted"}`}>{status}</span></>}
      {s.address && <small>{s.address}</small>}
    </td>
    <td>{s.format ? formatName(s.format) : s.status === "arch" ? "—" : <Warn>Не указан</Warn>}</td>
    <td>{tu ? shortName(tu.name) : s.status === "arch" ? "—" : <Warn>Не назначен</Warn>}</td>
    <td>{owner ? <>{owner.name}<small>{owner.franchise ? <span className="sd-chip sd-w">Франшиза</span> : "собственный"}</small></> : s.status === "arch" ? "—" : <Warn>Не указан</Warn>}</td>
    <td>{hours ? <span title={hoursTitle(s.hours)}>{hours}</span> : s.status === "arch" ? "—" : <Warn>Не задан</Warn>}</td>
  </tr>;
}

function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return <div className="sd-seg" role="radiogroup" aria-label={label}>
    {options.map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={value === v} className={value === v ? "is-on" : ""} onClick={() => onChange(v)}>{l}</button>)}
  </div>;
}

function ManagerOptions({ users, label }: { users: DirectoryUser[]; label?: (u: DirectoryUser) => string }) {
  return <>{managerGroups(users).map(([position, list]) => <optgroup key={position} label={position}>
    {list.map(u => <option key={u.id} value={u.id}>{label ? label(u) : u.name}</option>)}
  </optgroup>)}</>;
}
function OwnerOptions({ owners }: { owners: StoreOwner[] }) {
  return <>{([[false, "Собственная сеть"], [true, "Франшиза"]] as const).map(([fr, label]) => {
    const list = owners.filter(o => o.franchise === fr);
    return list.length ? <optgroup key={label} label={label}>{list.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}</optgroup> : null;
  })}</>;
}

// The hours by days of the week: working or a day off, the opening and the closing.
function HoursTable({ hours, onChange }: { hours: DayHours[]; onChange: (h: DayHours[]) => void }) {
  const setDay = (i: number, v: DayHours) => onChange(hours.map((d, j) => j === i ? v : d));
  return <div className="sd-tw"><table className="sd-hours">
    <thead><tr><th>День</th><th>Работает</th><th>Открытие</th><th>Закрытие</th></tr></thead>
    <tbody>{weekdays.map((name, i) => {
      const d = hours[i];
      return <tr key={name}>
        <td><b>{name}</b></td>
        <td><label className="sd-switch"><input type="checkbox" role="switch" aria-label={`${name}: работает`} checked={Boolean(d)} onChange={e => setDay(i, e.target.checked ? ["10:00", "22:00"] : null)} />{d ? "Работает" : <span className="sd-mute">Выходной</span>}</label></td>
        <td>{d ? <input type="time" aria-label={`${name}: открытие`} value={d[0]} onChange={e => setDay(i, [e.target.value, d[1]])} /> : <span className="sd-mute">—</span>}</td>
        <td>{d ? <input type="time" aria-label={`${name}: закрытие`} value={d[1]} onChange={e => setDay(i, [d[0], e.target.value])} /> : <span className="sd-mute">—</span>}</td>
      </tr>;
    })}</tbody>
  </table></div>;
}
const likeMonday = (h: DayHours[]) => h.map(() => h[0] && [h[0][0], h[0][1]] as DayHours);

function Ro({ label, children }: { label: string; children: ReactNode }) {
  return <div className="sd-ro"><span>{label}</span><div>{children || <span className="sd-mute">—</span>}</div></div>;
}
const dateTime = (v: string) => { const d = new Date(v); return v && !Number.isNaN(d.getTime()) ? d.toLocaleString("ru-RU") : v; };

// The card of a store: 1C (read-only), the status and the links, the hours and the special days.
function StoreCard({ store, dir, notice, onBack, onSaved, onOwners }: {
  store: DirectoryStore; dir: StoreDirectory; notice: string; onBack: () => void; onSaved: (s: DirectoryStore, close: boolean) => void; onOwners: () => void;
}) {
  const [v, setV] = useState<StoreFields>(() => fieldsOf(store));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const original = useMemo(() => JSON.stringify(cardPatch(fieldsOf(store))), [store]);
  const dirty = JSON.stringify(cardPatch(v)) !== original;
  const set = (patch: Partial<StoreFields>) => setV(x => ({ ...x, ...patch }));
  const hours = v.hours ?? emptyHours();
  const owner = ownerOf(v, dir.owners);
  const lacks = missing({ ...store, ...v });
  const setDay = (i: number, patch: Partial<SpecialDay>) => set({ special_days: v.special_days.map((d, j) => j === i ? { ...d, ...patch } : d) });

  async function save(close: boolean) {
    const errors = fieldErrors(v);
    if (errors.length) { setError(errors.join("\n")); return; }
    setBusy(true); setError("");
    try { onSaved(await saveStore(store.id, cardPatch(v)), close); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  function back() {
    if (!dirty || window.confirm("Есть несохранённые изменения. Выйти без сохранения?")) onBack();
  }

  return <div className="admin-panel sd sd-card">
    <header className="sd-card-head">
      <button type="button" className="sd-link sd-back" onClick={back}>← Магазины</button>
      <h2>{store.name || "Без названия"}{statusLabel(v) && <> <span className={`sd-chip ${v.status === "opening" ? "sd-w" : "sd-muted"}`}>{statusLabel(v)}</span></>}</h2>
      <div className="admin-actions">
        <button type="button" className="primary" disabled={busy} onClick={() => save(true)}>Сохранить и закрыть</button>
        <button type="button" disabled={busy || !dirty} onClick={() => save(false)}>{busy ? "Сохранение…" : "Сохранить"}</button>
      </div>
    </header>
    {notice && <p role="status" className="sd-notice">{notice}</p>}
    {lacks.length > 0 && <p className="sd-lacks">Не заполнено: {lacks.join(", ")}</p>}
    {error && <p role="alert" className="admin-error">{error}</p>}
    <fieldset disabled={busy} className="sd-fs">
      <section className="sd-sec">
        <h3>Из учётной системы <span className="sd-chip sd-muted">только чтение</span></h3>
        <Ro label="Код"><span className="sd-code">{store.code}</span></Ro>
        <Ro label="Название">{store.name}</Ro>
        <Ro label="Адрес">{store.address}</Ro>
        <details className="sd-svc">
          <summary><b>Служебная информация</b> <span className="sd-mute">идентификаторы для обмена</span></summary>
          <Ro label="Идентификатор"><code>{store.id}</code></Ro>
          <Ro label="Тип цены"><code>{store.price_type}</code></Ro>
          <Ro label="Тип акционной цены"><code>{store.price_type_promo}</code></Ro>
          <Ro label="Создан">{dateTime(store.created_at)}</Ro>
          <Ro label="Изменён">{dateTime(store.updated_at)}</Ro>
        </details>
      </section>

      <section className="sd-sec">
        <h3>Статус и привязка</h3>
        <div className="sd-form">
          <div className="sd-fld"><span>Статус</span><Segmented label="Статус" value={v.status} options={statuses} onChange={status => set({ status })} /></div>
          {v.status === "on" ? <div /> : <label className="sd-fld"><span>{v.status === "opening" ? "Плановая дата открытия" : "Дата закрытия"}</span>
            <input type="date" value={v.status_date} onChange={e => set({ status_date: e.target.value })} /></label>}
          <label className="sd-fld"><span>Формат</span><select value={v.format} onChange={e => set({ format: e.target.value })}>
            <option value="">— не указан —</option>{formats.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select></label>
          <label className="sd-fld"><span>Регион</span><select value={v.region_id ?? ""} onChange={e => set({ region_id: e.target.value ? Number(e.target.value) : null })}>
            <option value="">— не указан —</option>{dir.regions.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select></label>
          <label className="sd-fld"><span>Территориальный управляющий</span><select value={v.tu_user_id ?? ""} onChange={e => set({ tu_user_id: e.target.value ? Number(e.target.value) : null })}>
            <option value="">— не назначен —</option><ManagerOptions users={dir.users} />
          </select></label>
          <label className="sd-fld"><span>Владелец</span><select value={v.owner_id ?? ""} onChange={e => set({ owner_id: e.target.value ? Number(e.target.value) : null })}>
            <option value="">— не указан —</option><OwnerOptions owners={dir.owners} />
          </select>
            <small className="sd-owner">{owner && <><span className={`sd-chip ${owner.franchise ? "sd-w" : "sd-g"}`}>{owner.franchise ? "Франшиза" : "Собственный"}</span>{owner.legal_entity}</>}
              <button type="button" className="sd-link" onClick={onOwners}>справочник владельцев</button></small>
          </label>
          <label className="sd-fld"><span>Метка точки продаж</span><input maxLength={tagMaxLength} value={v.sale_point_tag} onChange={e => set({ sale_point_tag: e.target.value })} />
            <small className="sd-mute">для скидок точки продаж</small></label>
        </div>
      </section>

      <section className="sd-sec">
        <h3>Режим работы <span className="sd-chip sd-muted">{hoursSummary(v.hours) || "не задан"}</span><span className="sd-sp" />
          <button type="button" className="sd-small" disabled={!hours[0]} onClick={() => set({ hours: likeMonday(hours) })}>Как в понедельник — на все дни</button></h3>
        <HoursTable hours={hours} onChange={h => set({ hours: h })} />
        <h4 className="sd-sub">Особые дни <span className="sd-cnt">{v.special_days.length}</span><span className="sd-sp" />
          <button type="button" className="sd-small" onClick={() => set({ special_days: [...v.special_days, { day: "", open: false, opens: "", closes: "", reason: "" }] })}>+ Добавить день</button></h4>
        {v.special_days.length ? <div className="sd-tw"><table className="sd-hours">
          <thead><tr><th>Дата</th><th>Работает</th><th>Открытие</th><th>Закрытие</th><th>Причина</th><th /></tr></thead>
          <tbody>{v.special_days.map((d, i) => <tr key={i}>
            <td><input type="date" aria-label="Дата особого дня" value={d.day} onChange={e => setDay(i, { day: e.target.value })} /></td>
            <td><label className="sd-switch"><input type="checkbox" role="switch" aria-label="Работает в этот день" checked={d.open}
              onChange={e => setDay(i, e.target.checked ? { open: true, opens: d.opens || "10:00", closes: d.closes || "18:00" } : { open: false })} />{d.open ? "Работает" : <span className="sd-mute">Закрыт</span>}</label></td>
            <td>{d.open ? <input type="time" aria-label="Открытие" value={d.opens} onChange={e => setDay(i, { opens: e.target.value })} /> : <span className="sd-mute">—</span>}</td>
            <td>{d.open ? <input type="time" aria-label="Закрытие" value={d.closes} onChange={e => setDay(i, { closes: e.target.value })} /> : <span className="sd-mute">—</span>}</td>
            <td><input className="sd-reason" aria-label="Причина" maxLength={200} placeholder="Например, инвентаризация" value={d.reason} onChange={e => setDay(i, { reason: e.target.value })} /></td>
            <td><button type="button" className="sd-x" aria-label="Удалить особый день" title="Удалить" onClick={() => set({ special_days: v.special_days.filter((_, j) => j !== i) })}>×</button></td>
          </tr>)}</tbody>
        </table></div> : <p className="sd-note">Особых дней нет — магазин работает по обычному графику.</p>}
      </section>
    </fieldset>
  </div>;
}

// The group change of the chosen stores: «не менять» keeps a field; the values of a sample store can be put in.
function BulkDialog({ dir, ids, onClose, onApplied }: { dir: StoreDirectory; ids: string[]; onClose: () => void; onApplied: (items: DirectoryStore[]) => void }) {
  const [b, setB] = useState<Bulk>(emptyBulk);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const stores = dir.stores.filter(s => ids.includes(s.id));
  const sample = dir.stores.find(s => s.id === b.sample);
  const n = bulkChanges(b, sample);
  const set = (patch: Partial<Bulk>) => setB(x => ({ ...x, ...patch }));
  const keep = <option value="">— не менять —</option>;

  async function apply() {
    const errors = b.setHours ? fieldErrors({ hours: b.hours, special_days: [], sale_point_tag: "" }) : [];
    if (errors.length) { setError(errors.join("\n")); return; }
    setBusy(true); setError("");
    try { onApplied(await saveStores(ids, bulkPatch(b, sample))); } catch (e) { setError((e as Error).message); setBusy(false); }
  }

  return <AdminDialog className="admin-dialog sd-dialog" ariaLabel="Изменить выбранные магазины" title={<>Изменить магазины <span className="sd-cnt">{stores.length}</span></>}
    closeDisabled={busy} onClose={() => { if (!busy) onClose(); }}>
    <div className="sd-chips">{stores.slice(0, 8).map(s => <span key={s.id} className="sd-chip sd-muted">{s.name}</span>)}{stores.length > 8 && <span className="sd-mute">и ещё {stores.length - 8}</span>}</div>
    <fieldset disabled={busy} className="sd-fs">
      <label className="sd-fld"><span>Взять значения из магазина-образца</span><select value={b.sample} onChange={e => setB(bulkFromSample(b, dir.stores.find(s => s.id === e.target.value)))}>
        <option value="">— не брать, задать вручную —</option>{dir.stores.filter(s => s.status !== "arch").sort((x, y) => x.name.localeCompare(y.name, "ru")).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select></label>
      <div className="sd-form">
        <label className="sd-fld"><span>Статус</span><select value={b.status} onChange={e => set({ status: e.target.value as Bulk["status"] })}>{keep}{statuses.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label className="sd-fld"><span>Формат</span><select value={b.format} onChange={e => set({ format: e.target.value })}>{keep}{formats.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label className="sd-fld"><span>Регион</span><select value={b.region} onChange={e => set({ region: e.target.value })}>{keep}{dir.regions.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
        <label className="sd-fld"><span>Территориальный управляющий</span><select value={b.tu} onChange={e => set({ tu: e.target.value })}>{keep}<ManagerOptions users={dir.users} /></select></label>
        <label className="sd-fld"><span>Владелец</span><select value={b.owner} onChange={e => set({ owner: e.target.value })}>{keep}<OwnerOptions owners={dir.owners} /></select></label>
      </div>
      <div className="sd-fld"><span>Режим работы</span>
        <label className="sd-check"><input type="checkbox" checked={b.setHours} onChange={e => set({ setHours: e.target.checked })} />Задать режим работы <span className="sd-mute">· {b.setHours ? hoursSummary(b.hours) || "все дни выходные" : "не менять"}</span></label>
        {sample && <label className="sd-check"><input type="checkbox" checked={b.copyDays} onChange={e => set({ copyDays: e.target.checked })} />Особые дни из образца <span className="sd-mute">· {plural(sample.special_days.length, "день", "дня", "дней")}</span></label>}
      </div>
      {b.setHours && <>
        <HoursTable hours={b.hours} onChange={hours => set({ hours })} />
        <div className="sd-right"><button type="button" className="sd-small" disabled={!b.hours[0]} onClick={() => set({ hours: likeMonday(b.hours) })}>Как в понедельник — на все дни</button></div>
      </>}
      <p className="sd-note">Поля «не менять» у каждого магазина останутся как есть.{sample && " Значения образца подставлены — лишнее верните в «не менять»."}{b.copyDays && sample && " Особые дни заменят текущие особые дни магазинов."} Даты открытия и закрытия задаются в карточке магазина.</p>
      {error && <p role="alert" className="admin-error">{error}</p>}
      <div className="admin-actions sd-right">
        <button type="button" onClick={onClose}>Отмена</button>
        <button type="button" className="primary" disabled={!n || busy} onClick={apply}>{busy ? "Применение…" : `Применить к ${plural(stores.length, "магазину", "магазинам", "магазинам")}`}</button>
      </div>
    </fieldset>
  </AdminDialog>;
}

// The owners of the stores: the own network or a franchisee; an owner a store has is not deleted.
function OwnersDialog({ owners, stores, onClose, onChange }: { owners: StoreOwner[]; stores: DirectoryStore[]; onClose: () => void; onChange: (list: StoreOwner[]) => void }) {
  const [adding, setAdding] = useState(owners.length === 0);
  const sorted = [...owners].sort((a, b) => Number(a.franchise) - Number(b.franchise) || a.name.localeCompare(b.name, "ru"));
  return <AdminDialog className="admin-dialog sd-dialog" ariaLabel="Владельцы магазинов" title="Владельцы магазинов" onClose={onClose}>
    <p className="sd-note">Владелец — собственная сеть или франчайзи. По признаку «франшиза» магазины делятся на собственные и франшизу.</p>
    <div className="sd-owners">
      {sorted.map(o => <OwnerRow key={o.id} owner={o} used={stores.filter(s => s.owner_id === o.id).length}
        onSaved={saved => onChange(owners.map(x => x.id === saved.id ? saved : x))} onDeleted={() => onChange(owners.filter(x => x.id !== o.id))} />)}
      {adding ? <OwnerRow owner={{ id: 0, name: "", legal_entity: "", franchise: false }} used={0} onSaved={saved => { onChange([...owners, saved]); setAdding(false); }} onDeleted={() => setAdding(false)} />
        : <button type="button" className="sd-small" onClick={() => setAdding(true)}>+ Добавить владельца</button>}
    </div>
  </AdminDialog>;
}

function OwnerRow({ owner, used, onSaved, onDeleted }: { owner: StoreOwner; used: number; onSaved: (o: StoreOwner) => void; onDeleted: () => void }) {
  const [v, setV] = useState(owner);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dirty = v.name !== owner.name || v.legal_entity !== owner.legal_entity || v.franchise !== owner.franchise;
  async function save() {
    if (!v.name.trim()) { setError("Укажите название"); return; }
    setBusy(true); setError("");
    try { const saved = await saveOwner({ ...v, id: owner.id || undefined }); setV(saved); onSaved(saved); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  async function remove() {
    if (!owner.id) { onDeleted(); return; }
    if (!window.confirm(`Удалить владельца «${owner.name}»?`)) return;
    setBusy(true); setError("");
    try { await deleteOwner(owner.id); onDeleted(); } catch (e) { setError((e as Error).message); setBusy(false); }
  }
  return <fieldset className="sd-owner-row" disabled={busy}>
    <input aria-label="Название владельца" placeholder="Например, ИП Карпов А. В." maxLength={200} value={v.name} onChange={e => setV({ ...v, name: e.target.value })} />
    <input aria-label="Юрлицо, договор" placeholder="Юрлицо, договор" maxLength={500} value={v.legal_entity} onChange={e => setV({ ...v, legal_entity: e.target.value })} />
    <label className="sd-check"><input type="checkbox" checked={v.franchise} onChange={e => setV({ ...v, franchise: e.target.checked })} />Франшиза</label>
    <span className="sd-mute sd-used">{owner.id ? plural(used, "магазин", "магазина", "магазинов") : "новый"}</span>
    <div className="admin-actions">
      <button type="button" className="primary" disabled={!dirty && owner.id > 0} onClick={save}>{owner.id ? "Сохранить" : "Добавить"}</button>
      <button type="button" className="danger" disabled={used > 0} title={used ? "Владелец назначен магазинам" : "Удалить"} onClick={remove}>{owner.id ? "Удалить" : "Отмена"}</button>
    </div>
    {error && <p role="alert" className="admin-error">{error}</p>}
  </fieldset>;
}

