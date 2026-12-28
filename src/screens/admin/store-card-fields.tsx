"use client";

import {
  emptyHours, formats, hoursSummary, managerGroups, ownerOf, statuses, tagMaxLength, weekdays,
  type DayHours, type DirectoryUser, type SpecialDay, type StoreFields, type StoreOwner, type Region,
} from "@/entities/store-directory/model";
import "./store-directory.css";

// The fields of the card of a store the administration fills (the stores directory and the card in «АРМ ТУ»): the
// status and the links, the hours and the special days.

export function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return <div className="sd-seg" role="radiogroup" aria-label={label}>
    {options.map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={value === v} className={value === v ? "is-on" : ""} onClick={() => onChange(v)}>{l}</button>)}
  </div>;
}

export function ManagerOptions({ users, label }: { users: DirectoryUser[]; label?: (u: DirectoryUser) => string }) {
  return <>{managerGroups(users).map(([position, list]) => <optgroup key={position} label={position}>
    {list.map(u => <option key={u.id} value={u.id}>{label ? label(u) : u.name}</option>)}
  </optgroup>)}</>;
}
export function OwnerOptions({ owners }: { owners: StoreOwner[] }) {
  return <>{([[false, "Собственная сеть"], [true, "Франшиза"]] as const).map(([fr, label]) => {
    const list = owners.filter(o => o.franchise === fr);
    return list.length ? <optgroup key={label} label={label}>{list.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}</optgroup> : null;
  })}</>;
}

// The hours by days of the week: working or a day off, the opening and the closing.
export function HoursTable({ hours, onChange }: { hours: DayHours[]; onChange: (h: DayHours[]) => void }) {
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
export const likeMonday = (h: DayHours[]) => h.map(() => h[0] && [h[0][0], h[0][1]] as DayHours);

// The lists the card chooses from.
export type CardLists = { owners: StoreOwner[]; regions: Pick<Region, "id" | "name">[]; users: DirectoryUser[] };

// The status and the links (the sale point tag and the testing — in the administration only, tag), the hours and the special days.
export function StoreCardFields({ v, set, lists, tag = false, onOwners }: {
  v: StoreFields; set: (patch: Partial<StoreFields>) => void; lists: CardLists; tag?: boolean; onOwners?: () => void;
}) {
  const hours = v.hours ?? emptyHours();
  const owner = ownerOf(v, lists.owners);
  const setDay = (i: number, patch: Partial<SpecialDay>) => set({ special_days: v.special_days.map((d, j) => j === i ? { ...d, ...patch } : d) });
  return <>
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
          <option value="">— не указан —</option>{lists.regions.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select></label>
        <label className="sd-fld"><span>Территориальный управляющий</span><select value={v.tu_user_id ?? ""} onChange={e => set({ tu_user_id: e.target.value ? Number(e.target.value) : null })}>
          <option value="">— не назначен —</option><ManagerOptions users={lists.users} />
        </select></label>
        <label className="sd-fld"><span>Владелец</span><select value={v.owner_id ?? ""} onChange={e => set({ owner_id: e.target.value ? Number(e.target.value) : null })}>
          <option value="">— не указан —</option><OwnerOptions owners={lists.owners} />
        </select>
          <small className="sd-owner">{owner && <><span className={`sd-chip ${owner.franchise ? "sd-w" : "sd-g"}`}>{owner.franchise ? "Франшиза" : "Собственный"}</span>{owner.legal_entity}</>}
            {onOwners && <button type="button" className="sd-link" onClick={onOwners}>справочник владельцев</button>}</small>
        </label>
        {tag && <label className="sd-fld"><span>Метка точки продаж</span><input maxLength={tagMaxLength} value={v.sale_point_tag} onChange={e => set({ sale_point_tag: e.target.value })} />
          <small className="sd-mute">для скидок точки продаж</small></label>}
        {tag && <div className="sd-fld"><span>Тестовая точка</span>
          <label className="sd-switch"><input type="checkbox" role="switch" aria-label="Тестовая точка" checked={v.testing === true} onChange={e => set({ testing: e.target.checked })} />{v.testing ? "Да" : "Нет"}</label>
          <small className="sd-mute">видит то, что пока скрыто от остальных: журнал температур, заявки на ремонт, хозснабжение</small></div>}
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
  </>;
}
