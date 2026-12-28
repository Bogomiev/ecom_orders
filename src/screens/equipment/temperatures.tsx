"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type KeyboardEvent, type ReactNode } from "react";
import { formatRange } from "@/entities/equipment-type/model";
import { plural } from "@/entities/storage-group/model";
import { loadTemperatureDay, loadTemperatureSheet } from "@/entities/temperature/api";
import {
 actionText, anyMissed, clock, daysBetween, formatValue, groupStores, longDay, noData, notMeasured, notSet, relativeDay, shiftDay, shortDay, sortProblems, storeMatches, unitState, weekday,
 type Grouping, type Slot, type StoreNode, type TemperatureDay, type TemperatureSheet, type TemperatureStore, type TemperatureUnit,
} from "@/entities/temperature/model";
import type { EquipmentRequest, RequestOffice } from "@/entities/equipment-request/model";
import { Drawer } from "./drawer";
import { Help } from "./equipment-ui";
import { AssignDrawer } from "./request-assign";
import { UnitLog, type LoggedUnit } from "./temperature-log";
import { SlotChip, thermometer, UnitMark, unitLabel, type References } from "./temperature-ui";
import "./temperatures.css";

const REFRESH_MS = 60_000;
type View = "problems" | "stores";
type Pick = "" | "off" | "alarm" | "nodata";
type StoreFilter = "all" | "problems" | "missed" | "notset";
const filters: [StoreFilter, string, (s: TemperatureStore) => boolean][] = [["all", "Все точки", () => true], ["problems", "С проблемами", s => s.off + s.alarm > 0], ["missed", "Не сдали замер", anyMissed], ["notset", "Не настроено", notSet]];

const storesCount = (n: number) => `${n} ${plural(n, "точке", "точках", "точках")}`;
// A row of a table that opens a card: by a click, Enter or the space bar.
const opens = (open: () => void) => ({ className: "row", tabIndex: 0, onClick: open, onKeyDown: (e: KeyboardEvent) => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); open(); } } });

// «Журналы температур» (from the equipment prototype): what is out of order now and who has handed in the checks of a day. A
// store opens its sheet of the day, a unit — its journal for two weeks.
export function Temperatures({ references, office, onAssigned, onCount }: { references: References; office: RequestOffice | null; onAssigned: () => void; onCount: (n: number) => void }) {
 const [view, setView] = useState<View>("problems");
 const [day, setDay] = useState("");
 const [loaded, setLoaded] = useState<{ asked: string; value: TemperatureDay } | null>(null);
 const [error, setError] = useState("");
 const [query, setQuery] = useState("");
 const [pick, setPick] = useState<Pick>("");
 const [filter, setFilter] = useState<StoreFilter>("all");
 const [grouping, setGrouping] = useState<Grouping>("admin");
 const [sheet, setSheet] = useState<{ store: string; day: string } | null>(null);
 const [log, setLog] = useState<LoggedUnit | null>(null);
 const [assign, setAssign] = useState<EquipmentRequest | null>(null);
 const asked = view === "problems" ? "" : day;
 const load = useCallback((alive: () => boolean) => loadTemperatureDay(asked).then(value => {
  if (!alive()) return;
  setLoaded({ asked, value }); setError("");
  if (value.day === value.today) onCount(value.problems.length);
 }, (e: Error) => { if (alive()) setError(e.message); }), [asked, onCount]);
 // Today changes while the page is open: it is loaded again every minute.
 useEffect(() => {
  let active = true;
  const alive = () => active;
  void load(alive);
  const timer = asked ? undefined : setInterval(() => void load(alive), REFRESH_MS);
  return () => { active = false; clearInterval(timer); };
 }, [load, asked]);
 // The day shown stays under the new one till it comes.
 const data = loaded?.value ?? null, waiting = loaded !== null && loaded.asked !== asked;
 const byID = useMemo(() => new Map(data?.stores.map(s => [s.id, s])), [data]);

 return <>
  <div className="eq-head"><div><h1>Журналы температур <Help>
   <p>Магазины измеряют температуру холодильного оборудования дважды в день: утром — до истечения часа после открытия, вечером — с часа до закрытия и не позже 15 минут после него. Время — часового пояса сети.</p>
   <p><b>Не работает</b> — так оборудование отметил магазин. <b>Аварийный режим</b> — оборудование работает, но температура не в норме: магазин повторяет замер каждые 30 минут. При критичной температуре магазин перезапускает оборудование.</p>
   <p>Заявка в техслужбу уходит сама, если оборудование не работает или перезапуск не помог. «Что сделано» показывает, кто её взял и когда приедет, или какому подрядчику она передана и до какого срока. Нажмите на эту ячейку, чтобы назначить мастера или передать заявку подрядчику.</p>
   <p>Состояние держится, пока новый замер не покажет норму. <b>Нет данных</b> — срок замера прошёл, магазин его не сдал.</p>
   <p><b>Не настроено</b> — в точку не внесено холодильное оборудование или не задан режим работы, поэтому измерять нечего.</p>
  </Help></h1></div><span className="sp" />
   <div className="eq-seg" role="group" aria-label="Вид">{([["problems", "Проблемы сейчас"], ["stores", "Замеры по точкам"]] as const).map(([k, l]) => <button key={k} type="button" className={view === k ? "on" : ""} aria-pressed={view === k} onClick={() => setView(k)}>{l}</button>)}</div>
  </div>
  {error && <p role="alert" className="eq-error">{error}</p>}
  {!data && !error && <p role="status" className="eq-empty">Загрузка…</p>}
  {data && !data.started && <div className="eq-note">Замеров пока нет: задание «Журнал температур» в магазинах ещё не включено. Пропущенные замеры начнут считаться со дня первого сданного.</div>}
  {data && (view === "problems"
   ? <Problems data={data} byID={byID} references={references} query={query} onQuery={setQuery} pick={pick} onPick={setPick} onStore={store => setSheet({ store, day: data.today })} onLog={setLog} onAssign={setAssign} />
   : <Stores data={data} waiting={waiting} query={query} onQuery={setQuery} filter={filter} onFilter={setFilter} grouping={grouping} onGrouping={setGrouping}
      onDay={v => setDay(v === data.today ? "" : v)} onStore={store => setSheet({ store, day: data.day })} />)}
  {assign ? <AssignDrawer request={assign} office={office} references={references} onClose={() => setAssign(null)} onDone={() => { setAssign(null); void load(() => true); onAssigned(); }} />
   : log ? <UnitLog unit={log} references={references} onClose={() => setLog(null)} />
   : sheet && <Sheet key={`${sheet.store}${sheet.day}`} store={sheet.store} day={sheet.day} references={references} onLog={setLog} onClose={() => setSheet(null)} />}
 </>;
}

const Search = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => <input type="search" className="eq-inp eq-search" placeholder="Код, адрес, регион, управляющий" aria-label="Код, адрес, регион, управляющий" value={value} onChange={e => onChange(e.target.value)} />;
const StoreName = ({ store }: { store: TemperatureStore }) => <td className="nm"><b>{store.name} <span className="eq-code num">{store.code}</span></b><small>{[store.region, store.tu].filter(Boolean).join(" · ") || store.address}</small></td>;

type ProblemsProps = { data: TemperatureDay; byID: Map<string, TemperatureStore>; references: References; query: string; onQuery: (v: string) => void; pick: Pick; onPick: (v: Pick) => void; onStore: (id: string) => void; onLog: (u: TemperatureUnit) => void; onAssign: (q: EquipmentRequest) => void };

function Problems({ data, byID, references, query, onQuery, pick, onPick, onStore, onLog, onAssign }: ProblemsProps) {
 const off = data.problems.filter(u => u.problem!.off), alarm = data.problems.filter(u => !u.problem!.off), lost = data.stores.filter(noData);
 const inStores = (list: TemperatureUnit[]) => `в ${storesCount(new Set(list.map(u => u.store_id)).size)}`;
 const crit = alarm.filter(u => u.problem!.crit).length, free = off.filter(u => u.request?.status === "new").length, none = off.filter(u => !u.request).length;
 const overdue = (list: TemperatureUnit[]) => { const n = list.filter(u => u.request?.status === "ext" && u.request.late).length; return n ? ` · срок у подрядчика прошёл: ${n}` : ""; };
 const tile = (key: Exclude<Pick, "">, label: string, n: number, note: string, tone: string) => <button type="button" className={`eq-tile click tj-tile ${n ? tone : "g"}`} aria-pressed={pick === key} onClick={() => onPick(pick === key ? "" : key)}><span className="l">{label}</span><span className="v">{n}</span><span className="s">{note}</span></button>;
 const list = sortProblems(data.problems, byID, data.now).filter(u => (!pick || (pick === "off") === u.problem!.off) && storeMatches(byID.get(u.store_id)!, query));
 return <>
  <div className="eq-tiles">
   {tile("off", "Не работает", off.length, off.length ? `${inStores(off)}${free ? ` · заявка не взята: ${free}` : none ? "" : " · все заявки взяты"}${none ? ` · без заявки: ${none}` : ""}${overdue(off)}` : "неработающего оборудования нет", "c")}
   {tile("alarm", "Аварийный режим", alarm.length, alarm.length ? `${inStores(alarm)}${crit ? ` · критичная температура: ${crit}` : ""}${overdue(alarm)}` : "отклонений температуры нет", "w")}
   {tile("nodata", "Нет данных", lost.length, lost.length ? `${plural(lost.length, "точка не сдала", "точки не сдали", "точек не сдали")} замер в срок` : "пропущенных замеров нет", "w")}
  </div>
  <div className="eq-toolbar"><Search value={query} onChange={onQuery} />{pick && <button type="button" className="eq-btn ghost" onClick={() => onPick("")}>Показать всё оборудование</button>}</div>
  {pick === "nodata" ? <NoData stores={lost.filter(s => storeMatches(s, query))} today={data.today} onStore={onStore} />
   : <div className="eq-card"><div className="eq-tw"><table className="eq-t">
    <thead><tr><th>Торговая точка</th><th>Оборудование</th><th>Состояние</th><th>Температура</th><th>Норма</th><th>С какого времени</th><th>Что сделано</th><th /></tr></thead>
    <tbody>{list.map(u => { const s = byID.get(u.store_id)!, p = u.problem!, days = daysBetween(p.since, data.today), [tone, text] = actionText(u, s.morning.state, data.now);
     return <tr key={u.id} {...opens(() => onStore(s.id))}>
      <StoreName store={s} />
      <td><UnitMark unit={u} references={references} /></td>
      <td><span className={`eq-chip ${p.off ? "c" : "w"}`}>{p.off ? "Не работает" : "Аварийный режим"}</span></td>
      <td className="nw">{p.off ? <span className="dim">—</span> : <b className={`num tj-v ${p.crit ? "crit" : "warn"}`}>{formatValue(p.value)} °C</b>}<small className="tj-sm num">{relativeDay(p.at, data.today)}, {clock(p.at)}</small></td>
      <td className="num nw">{formatRange(u.mode)}</td>
      <td className="num nw">{relativeDay(p.since, data.today)}{days < 2 ? `, ${clock(p.since)}` : <small className="tj-sm">{days} {plural(days, "день", "дня", "дней")}</small>}</td>
      <td className={`tj-act ${tone}`}>{u.request ? <button type="button" className="rq-asg" title="Назначить мастера или передать подрядчику" onClick={e => { e.stopPropagation(); onAssign(u.request!); }}><span>{text}</span><small>{u.request.status === "new" ? "Назначить" : "Изменить"}</small></button> : text}</td>
      <td className="r"><button type="button" className="eq-btn ico" title="Журнал температур" aria-label={`Журнал температур ${unitLabel(u, references)}`} onClick={e => { e.stopPropagation(); onLog(u); }}>{thermometer}</button></td>
     </tr>; })}</tbody>
   </table>{!list.length && <p className="eq-empty">{query.trim() ? "По этому запросу проблем с оборудованием нет." : "Проблем с оборудованием нет."}</p>}</div>
   <div className="eq-pager"><span>Единиц оборудования: {list.length}</span></div></div>}
 </>;
}

function NoData({ stores, today, onStore }: { stores: TemperatureStore[]; today: string; onStore: (id: string) => void }) {
 return <div className="eq-card"><div className="eq-tw"><table className="eq-t">
  <thead><tr><th>Торговая точка</th><th>Не сдан замер</th><th>Последний сданный</th><th>Проблемы по прошлым замерам</th></tr></thead>
  <tbody>{stores.map(s => { const evening = s.evening.state === "missed"; return <tr key={s.id} {...opens(() => onStore(s.id))}>
   <StoreName store={s} />
   <td>{evening ? "Вечерний" : "Утренний"}, срок был до <span className="num">{evening ? s.evening.due : s.morning.due}</span></td>
   <td className="num">{s.last ? `${relativeDay(s.last, today)}, ${clock(s.last)}` : "—"}</td>
   <td>{s.off + s.alarm ? <div className="eq-chips">{s.off > 0 && <span className="eq-chip c">не работает {s.off}</span>}{s.alarm > 0 && <span className="eq-chip w">аварийный режим {s.alarm}</span>}</div> : <span className="dim">не было</span>}</td>
  </tr>; })}</tbody>
 </table>{!stores.length && <p className="eq-empty">Таких точек нет.</p>}</div><div className="eq-pager"><span>Точек: {stores.length}</span></div></div>;
}

type StoresProps = { data: TemperatureDay; waiting: boolean; query: string; onQuery: (v: string) => void; filter: StoreFilter; onFilter: (v: StoreFilter) => void; grouping: Grouping; onGrouping: (v: Grouping) => void; onDay: (v: string) => void; onStore: (id: string) => void };

function Stores({ data, waiting, query, onQuery, filter, onFilter, grouping, onGrouping, onDay, onStore }: StoresProps) {
 // The groups the user has folded or unfolded; the regions are open from the beginning, a search opens all.
 const [turned, setTurned] = useState<Record<string, boolean>>({});
 const list = data.stores.filter(s => filters.find(f => f[0] === filter)![2](s) && storeMatches(s, query));
 const all = filter !== "all" || query.trim() !== "";
 const count = (n: number, tone: string) => n ? <span className={`eq-chip ${tone} num`}>{n}</span> : <span className="dim">—</span>;
 const summary = (stores: TemperatureStore[], pickSlot: (s: TemperatureStore) => Slot): ReactNode => {
  const slots = stores.filter(s => !s.na).map(pickSlot), missed = slots.filter(s => s.state === "missed").length;
  if (!slots.length || slots.every(s => s.state === "none")) return <span className="dim">—</span>;
  if (slots.every(s => s.state === "ahead")) return <span className="dim">ещё не время</span>;
  return <><span className="num">{slots.filter(s => s.at).length}/{slots.length}</span>{missed > 0 && <> <span className="eq-chip c">не сдали {missed}</span></>}</>;
 };
 const rows = (nodes: StoreNode[], depth: number): ReactNode => nodes.map(n => {
  const open = all || (turned[n.key] ?? (depth === 0 && n.children.length > 0)), unset = n.stores.filter(notSet).length;
  const sum = (f: (s: TemperatureStore) => number) => n.stores.reduce((v, s) => v + f(s), 0);
  const turn = () => setTurned(v => ({ ...v, [n.key]: !open }));
  return [<tr key={n.key} className={`grow d${depth}`} onClick={turn}>
   <td><div className="tj-tn" style={{ paddingLeft: depth * 20 }}><button type="button" className={`eq-car${open ? " open" : ""}`} aria-expanded={open} aria-label={`${open ? "Свернуть" : "Развернуть"}: ${n.label}`} onClick={e => { e.stopPropagation(); turn(); }}>›</button>
    <span><b>{n.label}</b><small>{n.note && `${n.note} · `}{n.stores.length} {plural(n.stores.length, "точка", "точки", "точек")}{unset > 0 && <> · <span className="tj-un">не настроено: {unset}</span></>}</small></span></div></td>
   <td>{count(sum(s => s.off), "c")}</td><td>{count(sum(s => s.alarm), "w")}</td><td>{summary(n.stores, s => s.morning)}</td><td>{summary(n.stores, s => s.evening)}</td>
  </tr>, open && (n.children.length ? rows(n.children, depth + 1) : n.stores.map(s => <StoreRow key={s.id} store={s} depth={depth + 1} onStore={onStore} count={count} />))];
 });
 const today = data.day === data.today;
 return <>
  <div className="eq-toolbar">
   <div className="tj-days"><button type="button" className="eq-btn ico" disabled={waiting || data.day <= data.first} aria-label="Предыдущий день" onClick={() => onDay(shiftDay(data.day, -1))}>‹</button>
    <b aria-live="polite">{longDay(data.day)}, {today ? "сегодня" : weekday(data.day)}</b>
    <button type="button" className="eq-btn ico" disabled={waiting || today} aria-label="Следующий день" onClick={() => onDay(shiftDay(data.day, 1))}>›</button></div>
   <label className="eq-rlab">Группировка <select className="eq-inp" value={grouping} onChange={e => onGrouping(e.target.value as Grouping)}><option value="admin">Управляющие</option><option value="format">Форматы</option></select></label>
   <div className="eq-seg" role="group" aria-label="Точки">{filters.map(([k, l, f]) => <button key={k} type="button" className={filter === k ? "on" : ""} aria-pressed={filter === k} onClick={() => onFilter(k)}>{l} <span className="num">{data.stores.filter(f).length}</span></button>)}</div>
   <Search value={query} onChange={onQuery} />
  </div>
  <div className="eq-card" aria-busy={waiting}><div className="eq-tw"><table className="eq-t tree eq-hier tj-tree">
   <thead><tr><th>{grouping === "admin" ? "Регион → территориальный управляющий" : "Формат торговой точки"}</th><th>Не работает</th><th>Аварийный режим</th><th>Утро</th><th>Вечер</th></tr></thead>
   <tbody>{rows(groupStores(list, grouping), 0)}</tbody>
  </table>{!list.length && <p className="eq-empty">Таких точек за этот день нет.</p>}</div><div className="eq-pager"><span>Показано точек: {list.length} из {data.stores.length}</span></div></div>
 </>;
}

function StoreRow({ store: s, depth, onStore, count }: { store: TemperatureStore; depth: number; onStore: (id: string) => void; count: (n: number, tone: string) => ReactNode }) {
 const name = <td><div className="tj-tn" style={{ paddingLeft: depth * 20 }}><span className="eq-car-sp" /><span><b>{s.name} <span className="eq-code num">{s.code}</span></b><small>{s.opens && !s.na ? <span className="num">{s.opens}–{s.closes}</span> : s.address}</small></span></div></td>;
 if (s.na === "no_units" || s.na === "no_cold") return <tr>{name}<td colSpan={4}><Link className="eq-chip w eq-link" href={`/equipment?section=stores&store=${s.id}`}>{notMeasured[s.na]}</Link></td></tr>;
 if (s.na) return <tr>{name}<td colSpan={4}><span className={`eq-chip${s.na === "no_hours" ? " w" : ""}`}>{notMeasured[s.na]}</span></td></tr>;
 return <tr {...opens(() => onStore(s.id))}>{name}<td>{count(s.off, "c")}</td><td>{count(s.alarm, "w")}</td><td><SlotChip slot={s.morning} /></td><td><SlotChip slot={s.evening} /></td></tr>;
}

// The day of a store: the same sheet as in the paper journal.
function Sheet({ store, day, references, onLog, onClose }: { store: string; day: string; references: References; onLog: (u: LoggedUnit) => void; onClose: () => void }) {
 const [data, setData] = useState<TemperatureSheet | null>(null);
 const [error, setError] = useState("");
 useEffect(() => {
  let active = true;
  loadTemperatureSheet(store, day).then(v => { if (active) setData(v); }, (e: Error) => { if (active) setError(e.message); });
  return () => { active = false; };
 }, [store, day]);
 const s = data?.store, today = data !== null && data.day === data.today;
 const place = (u: TemperatureUnit) => { const i = references.types.findIndex(t => t.id === u.type_id); return i < 0 ? 1e6 : i; };
 const units = [...data?.units ?? []].sort((a, b) => place(a) - place(b) || a.no - b.no);
 const head = (label: string, slot: Slot) => <div className="tj-sl"><b>{label}</b><SlotChip slot={slot} />{slot.employee && <small>{slot.employee}{slot.fixed_at && `, исправлено в ${clock(slot.fixed_at)}`}</small>}</div>;
 const value = (u: TemperatureUnit, slot: string) => { const r = u.readings.findLast(v => v.slot === slot); return r ? <b className={`num tj-v ${r.state}`}>{r.value === null ? "не работает" : formatValue(r.value)}</b> : <span className="dim">—</span>; };
 const room = (slot: Slot) => slot.room === null ? <span className="dim">—</span> : <b className="num">{formatValue(slot.room)}</b>;
 return <Drawer wide label="Журнал точки" title={s ? <>{s.name} <span className="eq-code num">{s.code}</span></> : "Журнал точки"} onClose={onClose}
  head={s && <div className="eq-chips"><span className="eq-chip">{longDay(day)}</span>{s.opens && <span className="eq-chip num">{s.opens}–{s.closes}</span>}{s.tu && <span className="eq-chip">{s.tu}</span>}<Link className="eq-chip a eq-link" href={`/equipment?section=stores&store=${s.id}`}>Оборудование точки</Link></div>}>
  {error && <p role="alert" className="eq-error">{error}</p>}
  {!data && !error && <p role="status" className="eq-empty">Загрузка…</p>}
  {s && s.na && <div className="eq-note">{notMeasured[s.na]}: замеров в этот день не ждём.</div>}
  {s && !s.na && <div className="tj-sls">{head("Утро", s.morning)}{head("Вечер", s.evening)}</div>}
  {s && units.length > 0 && <div className="eq-card"><div className="eq-tw"><table className="eq-t">
   <thead><tr><th>Оборудование</th><th>Норма</th><th className="r">Утро, °C</th><th className="r">Вечер, °C</th><th>Контроль</th><th>Состояние</th><th /></tr></thead>
   <tbody>{units.map(u => { const control = u.readings.filter(r => r.slot === "control"), [tone, text] = unitState(u, today);
    return <tr key={u.id} className={u.problem && (u.problem.crit || u.problem.off) ? "tj-al" : ""}>
     <td><UnitMark unit={u} references={references} /></td><td className="num nw">{formatRange(u.mode)}</td><td className="r">{value(u, "morning")}</td><td className="r">{value(u, "evening")}</td>
     <td className="num nw">{control.length > 2 && <small className="tj-sm">всего {control.length}, последние:</small>}{control.slice(-2).map((r, i) => <div key={i}><span className={`tj-v ${r.state}`}>{r.value === null ? "не работает" : formatValue(r.value)}</span> <span className="dim">в {clock(r.at)}</span></div>)}{!control.length && <span className="dim">—</span>}</td>
     <td>{tone ? <span className={`eq-chip tj-wrap ${tone}`}>{text}</span> : <span className="dim">{text}</span>}</td>
     <td className="r"><button type="button" className="eq-btn ico" title="Журнал температур" aria-label={`Журнал температур ${unitLabel(u, references)}`} onClick={() => onLog(u)}>{thermometer}</button></td>
    </tr>; })}
    <tr><td><b className="tj-room">Температура помещения</b></td><td className="dim">—</td><td className="r">{room(s.morning)}</td><td className="r">{room(s.evening)}</td><td colSpan={3} /></tr></tbody>
  </table></div></div>}
  {s && today && s.last && !s.morning.at && !s.evening.at && <p className="tj-last dim">Последний сданный замер: {shortDay(s.last)} в {clock(s.last)}</p>}
 </Drawer>;
}
