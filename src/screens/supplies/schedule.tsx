"use client";

import { useEffect, useState } from "react";
import { deleteSupplyGroup, deleteSupplyWindow, loadSupplySchedule, restoreSupplyDay, saveSupplyGroup, saveSupplyWindow } from "@/entities/supply/api";
import {
 addDays, addMonths, dayNames, dayNamesBy, dayRange, daysBetween, deliverText, longDay, monthName, monthTitle, nearest, plural, shortDay, weekdayOf,
 type SupplyGroup, type SupplySetup, type SupplyWindow,
} from "@/entities/supply/model";
import { SupplyGlyph } from "@/entities/supply/ui";
import { Help } from "../equipment/equipment-ui";
import { nearestHint, Search, SupplyDialog } from "./parts";
import type { SupplyData } from "./use-supplies";

const byDay = (a: SupplyWindow, b: SupplyWindow) => a.from.localeCompare(b.from);
const inMonth = (list: SupplyWindow[], group: number, month: string) => list.filter(w => w.group_id === group && w.from.startsWith(month)).sort(byDay);
const skippedIn = (g: SupplyGroup, month: string) => g.skipped.filter(d => d.startsWith(month)).sort();
// A month of the weekly order is one tile, its dates open by a click.
const isWeekly = (g: SupplyGroup, list: SupplyWindow[], month: string) => list.some(w => w.nominal) || g.weekly && skippedIn(g, month).length > 0;
type Open = { kind: "group"; id: number } | { kind: "week"; group: number; month: string } | { kind: "window"; group: number; month: string; window: SupplyWindow | null };

// «График заявок»: when the stores of a group fill their requests — once a month on the dates set here, or every week.
export function SupplySchedule({ data, setup }: { data: SupplyData; setup: SupplySetup }) {
 const [offset, setOffset] = useState(0);
 const [windows, setWindows] = useState<{ from: string; list: SupplyWindow[] } | null>(null);
 const [error, setError] = useState("");
 const [version, setVersion] = useState(0);
 const [open, setOpen] = useState<Open | null>(null);
 const today = data.today, thisMonth = today.slice(0, 7), from = addMonths(`${thisMonth}-01`, offset).slice(0, 7);
 const months = [0, 1, 2, 3].map(i => addMonths(`${from}-01`, i).slice(0, 7));
 useEffect(() => {
  let alive = true;
  loadSupplySchedule(from).then(v => { if (alive) { setWindows({ from, list: v.windows }); setError(""); } }).catch((e: Error) => { if (alive) setError(e.message); });
  return () => { alive = false; };
 }, [from, version]);
 // A change may open the requests at once, so the groups and the requests are asked again too.
 function saved(text: string, next: Open | null = null) { setOpen(next); setVersion(v => v + 1); data.reloadSetup(); data.reload(); data.say(text); }
 const list = windows?.list ?? [], free = setup.stores.filter(s => !s.group_id);
 const group = open && open.kind !== "group" ? setup.groups.find(g => g.id === open.group) : undefined;
 return <>
  <div className="eq-head"><h1>График заявок<Help>
   <p>У каждой группы магазинов свой порядок: заявка раз в месяц или раз в неделю. Он настраивается в группе.</p>
   <p>Раз в месяц: назначьте, с какого по какой день открыт приём и, если известно, до какого дня доставить.</p>
   <p>Раз в неделю: выберите день заказа, даты появятся сами. Бланк у магазина открыт один день — в день заказа. Отдельную дату можно перенести или отменить, например перед праздником: нажмите на месяц.</p>
   <p>В первый день приёма у магазинов группы в «Сервис-деске» появляется бланк. После последнего дня оформить заявку нельзя, но срок отдельному магазину можно продлить в его заявке.</p>
   <p>День доставки можно не указывать: тогда заявка едет с ближайшей поставкой, опоздание по ней не считается.</p>
  </Help></h1><span className="sp" /><button type="button" className="eq-btn" onClick={() => setOpen({ kind: "group", id: 0 })}><SupplyGlyph name="plus" />Новая группа</button></div>
  {free.length > 0 && <div className="eq-note sp-w">Без группы, бланк не откроется ({free.length}): {free.slice(0, 12).map(s => s.name).join(", ")}{free.length > 12 && ` и ещё ${free.length - 12}`}</div>}
  <div className="eq-toolbar"><div className="eq-seg"><button type="button" onClick={() => setOffset(v => v - 1)}>← Раньше</button><button type="button" className={offset ? "" : "on"} aria-pressed={!offset} onClick={() => setOffset(0)}>Сейчас</button><button type="button" disabled={offset >= 24} onClick={() => setOffset(v => v + 1)}>Позже →</button></div></div>
  {error && <div className="eq-error" role="alert">{error} <button type="button" className="eq-btn" onClick={() => setVersion(v => v + 1)}>Повторить</button></div>}
  {!setup.groups.length ? <div className="eq-card eq-empty">Групп пока нет. Создайте группу и отметьте её магазины — тогда по графику у них откроется бланк.</div>
   : windows?.from !== from ? !error && <p className="eq-empty" role="status">Загружаем…</p>
   : <div className="eq-card eq-tw"><div className="sp-sched"><div className="h">Группа магазинов</div>{months.map(m => <div key={m} className={`h${m === thisMonth ? " cur" : ""}`}>{m.slice(0, 4) === today.slice(0, 4) ? monthName(m) : monthTitle(m)}</div>)}
    {setup.groups.map(g => [<div key={g.id} className="gn"><b title={g.name}>{g.name}</b><small>{g.stores.length ? `${g.stores.length} ${plural(g.stores.length, "магазин", "магазина", "магазинов")}` : "Магазинов нет"} · {g.weekly ? "раз в неделю" : "раз в месяц"}</small><button type="button" className="sp-lnk" onClick={() => setOpen({ kind: "group", id: g.id })}>Изменить</button></div>,
     ...months.map(m => { const part = inMonth(list, g.id, m); return <div key={`${g.id}-${m}`}>{isWeekly(g, part, m) ? <WeeklyTile group={g} month={m} list={part} today={today} onOpen={() => setOpen({ kind: "week", group: g.id, month: m })} /> : <>
      {part.map(w => <WindowTile key={w.id} window={w} today={today} onOpen={() => setOpen({ kind: "window", group: g.id, month: m, window: w })} />)}
      {!part.length && (m < thisMonth || g.weekly ? <span className="none">приёма не было</span> : <button type="button" className="sp-addw" aria-label={`Назначить приём: ${g.name}, ${monthName(m)}`} onClick={() => setOpen({ kind: "window", group: g.id, month: m, window: null })}>+ назначить</button>)}</>}</div>; })])}</div></div>}
  {open?.kind === "group" && <GroupDialog key={open.id} group={setup.groups.find(g => g.id === open.id) ?? null} setup={setup} today={today} onClose={() => setOpen(null)} onSaved={saved} />}
  {open?.kind === "week" && group && <WeekDialog group={group} month={open.month} list={inMonth(list, group.id, open.month)} today={today} onClose={() => setOpen(null)} onOpen={setOpen} onSaved={saved} onError={data.say} />}
  {open?.kind === "window" && group && <WindowDialog group={group} month={open.month} window={open.window} all={list} today={today} onClose={() => setOpen(open.window?.nominal ? { kind: "week", group: group.id, month: open.month } : null)} onSaved={saved} />}
 </>;
}

const running = (w: SupplyWindow, today: string) => w.from <= today && today <= w.to;
function Counts({ of, live }: { of: { requests: number; submitted: number }; live: boolean }) {
 return of.requests ? <em>{live ? "Идёт приём: " : "Оформили "}{of.submitted} из {of.requests}</em> : null;
}
function WindowTile({ window: w, today, onOpen }: { window: SupplyWindow; today: string; onOpen: () => void }) {
 return <button type="button" className={`sp-wn${w.to < today ? " past" : running(w, today) ? " live" : ""}`} onClick={onOpen}><b className="num">{dayRange(w.from, w.to)}</b><small>{deliverText(w)}</small><Counts of={w} live={running(w, today)} /></button>;
}
function WeeklyTile({ group, month, list, today, onOpen }: { group: SupplyGroup; month: string; list: SupplyWindow[]; today: string; onOpen: () => void }) {
 const live = list.find(w => running(w, today)), days = [...new Set(list.filter(w => w.nominal).map(w => weekdayOf(w.nominal)))];
 const sum = live ?? { requests: list.reduce((n, w) => n + w.requests, 0), submitted: list.reduce((n, w) => n + w.submitted, 0) };
 return <button type="button" className={`sp-wn${live ? " live" : list.length && list.every(w => w.to < today) ? " past" : ""}`} aria-label={`${group.name}, ${monthName(month)}: даты приёма`} onClick={onOpen}>
  <b>{!list.length ? "Приёма нет" : days.length === 1 ? `По ${dayNamesBy[days[0]]}` : "Раз в неделю"}</b><small>{list.map(w => Number(w.from.slice(8))).join(", ") || "все даты отменены"}</small><Counts of={sum} live={Boolean(live)} /></button>;
}

// The dates of a month of the weekly order: one may be moved, cancelled or taken back.
function WeekDialog({ group: g, month, list, today, onClose, onOpen, onSaved, onError }: { group: SupplyGroup; month: string; list: SupplyWindow[]; today: string; onClose: () => void; onOpen: (v: Open) => void; onSaved: (text: string, next: Open) => void; onError: (text: string) => void }) {
 const [busy, setBusy] = useState(false);
 const rows = [...list.map(w => ({ day: w.from, window: w as SupplyWindow | null })), ...skippedIn(g, month).map(day => ({ day, window: null }))].sort((a, b) => a.day.localeCompare(b.day));
 async function restore(day: string) {
  setBusy(true);
  try { await restoreSupplyDay(g.id, day); onSaved("Дата возвращена в график", { kind: "week", group: g.id, month }); } catch (e) { onError((e as Error).message); }
  setBusy(false);
 }
 return <SupplyDialog title={`${g.name}, ${monthName(month).toLowerCase()}`} busy={busy} onClose={onClose} onSubmit={onClose} footer={<><button type="button" className="eq-btn" onClick={() => onOpen({ kind: "group", id: g.id })}>Настроить группу</button><span className="sp" /><button type="submit" className="eq-btn pri">Закрыть</button></>}>
  <div className="sp-wl full">{rows.map(({ day, window: w }) => w ? <div key={w.id}><span><b>{w.from === w.to ? longDay(w.from) : dayRange(w.from, w.to)}</b><small>{deliverText(w, "доставить до", longDay)}{w.nominal && w.nominal !== w.from && `, перенесено с ${shortDay(w.nominal)}`}</small></span>
    {w.requests > 0 && <em>{running(w, today) ? "идёт приём: " : "оформили "}{w.submitted} из {w.requests}</em>}{w.to >= today && <button type="button" className="sp-lnk" onClick={() => onOpen({ kind: "window", group: g.id, month, window: w })}>Изменить</button>}</div>
   : <div key={day} className="off"><span><b>{longDay(day)}</b><small>приёма не будет</small></span>{day >= today && <button type="button" className="sp-lnk" disabled={busy} onClick={() => void restore(day)}>Вернуть</button>}</div>)}</div>
 </SupplyDialog>;
}

function WindowDialog({ group: g, month, window: w, all, today, onClose, onSaved }: { group: SupplyGroup; month: string; window: SupplyWindow | null; all: SupplyWindow[]; today: string; onClose: () => void; onSaved: (text: string, next?: Open | null) => void }) {
 // New dates follow the last window of the group: the same day of the month, as long, delivered as many days later.
 const [form, setForm] = useState(() => {
  if (w) return { from: w.from, to: w.to, deliver: w.deliver, repeat: 0 };
  const last = all.filter(v => v.group_id === g.id && v.from.slice(0, 7) < month).sort(byDay).at(-1);
  const gap = last ? (Number(month.slice(0, 4)) - Number(last.from.slice(0, 4))) * 12 + Number(month.slice(5)) - Number(last.from.slice(5, 7)) : 0;
  const start = last ? addMonths(last.from, gap) : `${month}-10`, from = start < today ? today : start;
  return { from, to: addDays(from, last ? daysBetween(last.from, last.to) : 2), deliver: last ? last.deliver && addDays(from, daysBetween(last.from, last.deliver)) : addDays(from, 9), repeat: 0 };
 });
 const [error, setError] = useState("");
 const [busy, setBusy] = useState(false);
 const set = (v: Partial<typeof form>) => setForm(f => ({ ...f, ...v }));
 const back: Open | null = w?.nominal ? { kind: "week", group: g.id, month } : null;
 async function save() {
  const { from, to, deliver, repeat } = form, others = all.filter(v => v.group_id === g.id && v.id !== w?.id);
  if (!from || !to) return setError("Укажите даты приёма");
  if (to < from) return setError("Последний день приёма раньше первого");
  if (daysBetween(from, to) > 31) return setError("Приём длиннее месяца");
  if (deliver && deliver <= to) return setError("Доставка должна быть позже окончания приёма");
  if (!w && to < today) return setError("Эти даты уже прошли");
  const same = w?.nominal ? undefined : others.find(v => v.from.slice(0, 7) === from.slice(0, 7));
  if (same) return setError(`Приём раз в месяц: на ${monthName(from).toLowerCase()} уже назначен ${dayRange(same.from, same.to)}`);
  const cross = others.find(v => from <= v.to && to >= v.from);
  if (cross) return setError(`Пересекается с приёмом ${dayRange(cross.from, cross.to)}`);
  setBusy(true); setError("");
  try {
   const { left } = await saveSupplyWindow(w?.id ?? 0, { group_id: g.id, from, to, deliver, repeat });
   onSaved(left ? `График сохранён, уже назначенные месяцы не изменены: ${left}` : from <= today && today <= to ? "График сохранён, приём открыт" : "График сохранён", back);
  } catch (e) { setError((e as Error).message); setBusy(false); }
 }
 async function remove() {
  if (!w) return;
  setBusy(true); setError("");
  try { await deleteSupplyWindow(w.id); onSaved(w.nominal ? "Приём в этот день отменён" : "Даты удалены", back); } catch (e) { setError((e as Error).message); setBusy(false); }
 }
 return <SupplyDialog title={g.name} error={error} busy={busy} onClose={onClose} onSubmit={() => void save()} footer={<>
  {w && <button type="button" className="eq-btn danger" disabled={busy || w.submitted > 0} title={w.submitted ? "По этим датам уже есть оформленные заявки" : undefined} onClick={() => void remove()}>{w.nominal ? "Отменить приём" : "Удалить"}</button>}
  <span className="sp" /><button type="button" className="eq-btn" disabled={busy} onClick={onClose}>{w?.nominal ? "Назад" : "Отмена"}</button><button type="submit" className="eq-btn pri" disabled={busy}>Сохранить</button></>}>
  <label>Приём заявок с<input type="date" className="eq-inp" value={form.from} disabled={Boolean(w?.requests)} title={w?.requests ? "Приём уже открыт" : undefined} onChange={e => set({ from: e.target.value })} /></label>
  <label>по<input data-autofocus type="date" className="eq-inp" value={form.to} onChange={e => set({ to: e.target.value })} /></label>
  <label>Доставить до<input type="date" className="eq-inp" value={form.deliver} onChange={e => set({ deliver: e.target.value })} /></label>
  {!w && <label>Повторить ежемесячно<select className="eq-inp" value={form.repeat} onChange={e => set({ repeat: Number(e.target.value) })}><option value={0}>не повторять</option>{[1, 2, 3, 6, 11].map(n => <option key={n} value={n}>ещё {n} {plural(n, "месяц", "месяца", "месяцев")}</option>)}</select></label>}
  <p className="sp-hnt full">{nearestHint}</p>
  <div className="eq-note full">Магазинов в группе: {g.stores.length}. {w?.nominal ? "Изменится только эта дата, остальные недели останутся по графику." : "Бланк заявки откроется у всех в первый день приёма."}</div>
  {w && w.requests > 0 && !w.submitted && <div className="eq-note sp-w full">Приём уже открыт: если удалить даты, незаполненные бланки у магазинов исчезнут.</div>}
 </SupplyDialog>;
}

function GroupDialog({ group: g, setup, today, onClose, onSaved }: { group: SupplyGroup | null; setup: SupplySetup; today: string; onClose: () => void; onSaved: (text: string) => void }) {
 const [form, setForm] = useState({ name: g?.name ?? "", weekly: g?.weekly ?? false, order_day: g?.order_day ?? 1, delivery_day: g?.delivery_day ?? 0 });
 const [stores, setStores] = useState<ReadonlySet<string>>(new Set(g?.stores ?? []));
 const [query, setQuery] = useState("");
 const [error, setError] = useState("");
 const [busy, setBusy] = useState(false);
 const set = (v: Partial<typeof form>) => setForm(f => ({ ...f, ...v }));
 // The dates already past and the ones open today stay; the later ones are made again by the new order.
 const changed = g !== null && (g.weekly !== form.weekly || form.weekly && (g.order_day !== form.order_day || g.delivery_day !== form.delivery_day));
 const note = `${form.weekly ? `Бланк открыт один день — ${dayNames[form.order_day]}. Доставка — ${form.delivery_day ? `${dayNames[form.delivery_day]}${form.delivery_day > form.order_day ? " той же недели" : " следующей недели"}` : nearest}.` : "Даты приёма назначаются в графике на каждый месяц."}${changed ? ` Будущие даты этой группы ${form.weekly ? "заменятся новыми" : "удалятся"}, заявки останутся.` : ""}`;
 const q = query.trim().toLowerCase(), shown = setup.stores.filter(s => !q || s.name.toLowerCase().includes(q));
 const other = (id: number) => id && id !== g?.id ? setup.groups.find(v => v.id === id)?.name : undefined;
 const locked = g !== null && (g.requests || g.windows);
 async function save() {
  const name = form.name.trim();
  if (!name) return setError("Введите название");
  if (setup.groups.some(v => v.id !== g?.id && v.name.toLowerCase() === name.toLowerCase())) return setError("Такая группа уже есть");
  setBusy(true); setError("");
  try {
   await saveSupplyGroup(g?.id ?? 0, { ...form, name, stores: [...stores] });
   const next = addDays(today, (form.order_day - weekdayOf(today) + 7) % 7);
   onSaved(form.weekly ? `Группа сохранена. Ближайший приём — ${longDay(next)}` : "Группа сохранена");
  } catch (e) { setError((e as Error).message); setBusy(false); }
 }
 async function remove() {
  if (!g) return;
  setBusy(true); setError("");
  try { await deleteSupplyGroup(g.id); onSaved("Группа удалена"); } catch (e) { setError((e as Error).message); setBusy(false); }
 }
 return <SupplyDialog title={g ? "Группа магазинов" : "Новая группа"} error={error} busy={busy} onClose={onClose} onSubmit={() => void save()} footer={<>
  {g && <button type="button" className="eq-btn danger" disabled={busy || locked} title={g.requests ? "По этой группе уже есть заявки" : g.windows ? "Сначала удалите даты этой группы из графика" : undefined} onClick={() => void remove()}>Удалить</button>}
  <span className="sp" /><button type="button" className="eq-btn" disabled={busy} onClick={onClose}>Отмена</button><button type="submit" className="eq-btn pri" disabled={busy}>Сохранить</button></>}>
  <label className="full">Название<input data-autofocus className="eq-inp" maxLength={40} value={form.name} onChange={e => set({ name: e.target.value })} /></label>
  <div className="full sp-lab"><span>Приём заявок</span><div className="eq-seg" role="group" aria-label="Приём заявок">{([[false, "Раз в месяц"], [true, "Раз в неделю"]] as const).map(([k, name]) => <button key={name} type="button" className={form.weekly === k ? "on" : ""} aria-pressed={form.weekly === k} onClick={() => set({ weekly: k })}>{name}</button>)}</div></div>
  {form.weekly && <><label>День заказа<select className="eq-inp" value={form.order_day} onChange={e => set({ order_day: Number(e.target.value) })}>{dayNames.slice(1).map((n, i) => <option key={n} value={i + 1}>{n}</option>)}</select></label>
   <label>День доставки<select className="eq-inp" value={form.delivery_day} onChange={e => set({ delivery_day: Number(e.target.value) })}><option value={0}>{nearest}</option>{dayNames.slice(1).map((n, i) => <option key={n} value={i + 1}>{n}</option>)}</select></label></>}
  <div className={`eq-note full${changed ? " sp-w" : ""}`}>{note}</div>
  <div className="full sp-lab"><span>Магазины: отмечено {stores.size}</span><Search value={query} placeholder="Найти магазин" onChange={setQuery} /></div>
  <div className="sp-stl full">{shown.map(s => <label key={s.id}><input type="checkbox" checked={stores.has(s.id)} onChange={e => { const on = e.target.checked; setStores(v => { const next = new Set(v); if (on) next.add(s.id); else next.delete(s.id); return next; }); }} /><span>{s.name}{other(s.group_id) && <small>сейчас: {other(s.group_id)}</small>}</span></label>)}{!shown.length && <p>Магазины не найдены</p>}</div>
  <div className="eq-note full">Магазин может быть только в одной группе: если отметить его здесь, из прежней он уйдёт.</div>
 </SupplyDialog>;
}
