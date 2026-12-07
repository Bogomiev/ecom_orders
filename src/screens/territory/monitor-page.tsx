"use client";

import { useEffect, useState } from "react";
import { loadFavoriteStores, loadStoreMonitor, saveFavoriteStores } from "@/entities/store-monitor/api";
import {
 belowPlan, done, fact, filterStores, forDay, taskList, taskState, inScope, isFavorite, networkSummary, openTasks, pace, paceTone, searchStores, sellersOf, sellerTimes, sortStores, taskLine,
 toggleFavorite, type MonitorDay, type MonitorFilter, type MonitorLayout, type MonitorScope, type MonitorSort, type MonitorStore, type MonitorTask, type StoreMonitor,
} from "@/entities/store-monitor/model";
import { millions, rubles, thousands } from "@/entities/sales-plan/model";
import { Dialog } from "@/shared/ui/dialog";
import { ManagerShell } from "../admin/manager-shell";
import { Help } from "../equipment/equipment-ui";
import "./monitor.css";

// «Мониторинг магазинов» of «АРМ ТУ» (from the «АРМ территориального управляющего» prototype): the network today or
// yesterday — the sales against the plan of the day, the receipts, the tasks of the day and the sellers of every open
// store — or since the 1st of the month added up, as cards or as a table; all the stores or the favourite ones («Мои»),
// a store found by the search. Only what RMS has: no opening hours,
// incidents or link with the cash desks yet. For admins only.
export function MonitorPage() {
 return <ManagerShell active="monitor" title="Мониторинг магазинов">{() => <Monitor />}</ManagerShell>;
}

// RMS takes the sales from 1C every 30 minutes; the page asks again every minute and on coming back to the window.
const refreshEvery = 60_000;
const layoutKey = "territory-layout", scopeKey = "territory-scope";
const stored = <T extends string>(key: string, values: readonly T[], fallback: T): T => {
 if (typeof window === "undefined") return fallback;
 const v = localStorage.getItem(key) as T | null;
 return v !== null && values.includes(v) ? v : fallback;
};
const remember = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* the browser keeps nothing */ } };
const money = (v: number) => v >= 1e6 ? `${millions(v, 2)} млн` : `${thousands(v)} тыс`;
const pct = (v: number | null) => v === null ? "—" : `${Math.round(v * 100)}%`;
const dayMonth = (date: string) => { const m = date.match(/^\d{4}-(\d{2})-(\d{2})$/); return m ? `${m[2]}.${m[1]}` : date; };
const star = <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z" /></svg>;

function Monitor() {
 const [day, setDay] = useState<MonitorDay>("today");
 const [data, setData] = useState<StoreMonitor | null>(null);
 const [error, setError] = useState("");
 const [filter, setFilter] = useState<MonitorFilter>("all");
 const [sort, setSort] = useState<MonitorSort>("pct");
 const [layout, setLayoutState] = useState<MonitorLayout>(() => stored(layoutKey, ["cards", "table"], "table"));
 const setLayout = (v: MonitorLayout) => { setLayoutState(v); remember(layoutKey, v); };
 const [scope, setScopeState] = useState<MonitorScope>(() => stored(scopeKey, ["all", "mine"], "all"));
 const setScope = (v: MonitorScope) => { setScopeState(v); remember(scopeKey, v); };
 const [favorites, setFavorites] = useState<string[] | null>(null);
 const [picking, setPicking] = useState(false);
 const [version, setVersion] = useState(0);
 const [query, setQuery] = useState("");
 const [tasksOf, setTasksOf] = useState<MonitorStore | null>(null);

 useEffect(() => {
  let active = true, asked = 0;
  const load = () => { asked = Date.now(); loadStoreMonitor(day).then(v => { if (active) { setData(forDay(v)); setError(""); } }, (e: Error) => { if (active) setError(e.message); }); };
  load();
  // Yesterday does not change: today and the month are asked again every minute and on coming back.
  const live = day !== "yesterday";
  const timer = live ? setInterval(load, refreshEvery) : undefined;
  const back = () => { if (live && document.visibilityState === "visible" && Date.now() - asked > 5_000) load(); };
  document.addEventListener("visibilitychange", back);
  window.addEventListener("focus", back);
  return () => { active = false; clearInterval(timer); document.removeEventListener("visibilitychange", back); window.removeEventListener("focus", back); };
 }, [version, day]);
 useEffect(() => {
  let active = true;
  loadFavoriteStores().then(v => { if (active) setFavorites(v.stores); }, (e: Error) => { if (active) { setFavorites([]); setError(e.message); } });
  return () => { active = false; };
 }, []);

 // The favourites are saved as a whole; a failure brings the list back.
 function saveFavorites(next: string[]) {
  const before = favorites;
  setFavorites(next);
  saveFavoriteStores(next).catch((e: Error) => { setFavorites(before); setError(e.message); });
 }
 const mine = favorites ?? [];
 // «Мои» without favourites opens the choice of the stores.
 function chooseScope(v: MonitorScope) { setScope(v); if (v === "mine" && favorites !== null && !favorites.length) setPicking(true); }

 const all = data?.stores ?? [];
 const stores = inScope(all, scope, mine);
 const period = data?.day ?? "today", today = period === "today", month = period === "month";
 // The search looks through all the stores, «Мои» or not.
 const found = query.trim() ? searchStores(all, query) : stores;
 const sum = networkSummary(stores);
 const counts: Record<MonitorFilter, number> = { all: stores.length, low: sum.below, tasks: sum.withTasks, ok: filterStores(stores, "ok").length };
 const list = sortStores(filterStores(found, filter), sort);
 const toggle = (f: MonitorFilter) => setFilter(v => v === f ? "all" : f);
 const tone = sum.done !== null && sum.expected ? paceTone(sum.done / sum.expected) : "";
 const pin = (id: string) => saveFavorites(toggleFavorite(mine, id));

 return <>
  <div className="eq-head"><div><h1>Мониторинг магазинов <Help>
   <p><b>Что здесь.</b> Открытые магазины сегодня или вчера: продажи к плану дня, чеки, задания дня и продавцы. Закрытые магазины («ЯЯЯ…» в 1С) не показываются. Данные о продажах приходят из 1С каждые 30 минут, «Сегодня» обновляется само раз в минуту.</p>
   <p><b>С начала месяца</b> — накопительно с 1-го числа по сейчас: выручка против плана этих дней (сегодняшний день — целиком), риска и темп — сколько обычно набрано к этому часу; ниже — план всего месяца и его выполнение. Заданий и продавцов здесь нет: они за день.</p>
   <p><b>Поиск</b> — по названию, коду или адресу, по всем магазинам, даже в режиме «Мои».</p>
   <p><b>Выручка</b> — чеки магазина и заказы e-com с доставкой на этот день. <b>План дня</b> — из плана магазина на месяц. Полоса — выполнение плана, риска — сколько плана магазин обычно набирает к этому часу (по чекам последних четырёх недель). <b>Вчера</b> — итог дня: процент считается от всего плана дня.</p>
   <p><b>Темп</b> — % плана против обычного к этому часу: не хуже обычного — зелёный, до 85% от обычного — жёлтый, ниже — красный. «Ниже плана» — темп ниже 85%.</p>
   <p><b>Продавцы</b> — кто отметился в магазине (скан бейджа) и во сколько, и кто вышел («Выйти») и во сколько.</p>
   <p><b>Мои магазины</b> — звёздочка у магазина или «Настроить». Список хранится у вашего пользователя и одинаков на любом устройстве; в режиме «Мои» плитки и список считаются только по ним.</p>
   <p>Режима работы, инцидентов и связи с кассой пока нет: эти данные ещё не приходят в систему.</p>
  </Help></h1><p>{data ? `${month ? `С ${dayMonth(data.from ?? data.date)} по ${dayMonth(data.date)}` : `${today ? "Сегодня" : "Вчера"}, ${dayMonth(data.date)}`} · ${stores.length} ${plural(stores.length, "магазин", "магазина", "магазинов")}${today || month ? ` · данные на ${data.now}` : " · итог дня"}` : "Загрузка…"}</p></div>
   <span className="sp" />
   <div className="eq-seg" role="radiogroup" aria-label="День">{([["today", "Сегодня"], ["yesterday", "Вчера"], ["month", "С начала месяца"]] as [MonitorDay, string][]).map(([k, l]) =>
    <button key={k} type="button" role="radio" aria-checked={day === k} className={day === k ? "on" : ""} onClick={() => { setDay(k); setData(null); if (k === "month" && filter === "tasks") setFilter("all"); }}>{l}</button>)}</div>
   <button type="button" className="eq-btn" onClick={() => setVersion(v => v + 1)}>Обновить</button></div>
  {error && <p role="alert" className="eq-error">{error}</p>}
  <div className="mon-scope">
   <div className="eq-seg" role="radiogroup" aria-label="Какие магазины показывать">
    <button type="button" role="radio" aria-checked={scope === "all"} className={scope === "all" ? "on" : ""} onClick={() => chooseScope("all")}>Все магазины<span className="mon-c">{all.length || ""}</span></button>
    <button type="button" role="radio" aria-checked={scope === "mine"} className={scope === "mine" ? "on" : ""} onClick={() => chooseScope("mine")}><span className="mon-star on">{star}</span>Мои<span className="mon-c">{mine.length}</span></button>
   </div>
   <button type="button" className="eq-btn" disabled={!data || favorites === null} title="Выбрать магазины, которые закреплены за вами" onClick={() => setPicking(true)}>Настроить</button>
  </div>
  {data && <>
   <div className="eq-tiles mon-tiles">
    <div className="eq-tile"><span className="l">Выручка {month ? "с начала месяца" : today ? "сегодня" : "вчера"}</span><span className="v num">{money(sum.fact)}<small> ₽</small></span>
     <span className={`mon-bar ${tone}`} role="img" aria-label={`Выполнение плана ${pct(sum.done)}`}><i style={{ width: `${Math.min(100, (sum.done ?? 0) * 100)}%` }} />{(today || month) && sum.expected !== null && <b style={{ left: `${Math.min(100, sum.expected * 100)}%` }} />}</span>
     <span className="s">{sum.plan ? <><span className="num">{pct(sum.done)}</span> плана{month ? " на сегодня" : ""} {money(sum.plan)} ₽{(today || month) && sum.expected !== null && ` · обычно к ${data.now} ${pct(sum.expected)}`}</> : "планов на месяц нет"}</span></div>
    <div className="eq-tile"><span className="l">Чеки</span><span className="v num">{rubles(sum.checks)}</span><span className="s">средний чек <span className="num">{sum.average === null ? "—" : `${rubles(sum.average)} ₽`}</span> · e-com заказов {sum.orders}</span></div>
    <button type="button" className={`eq-tile click${sum.below ? " c" : ""}${filter === "low" ? " sel" : ""}`} aria-pressed={filter === "low"} onClick={() => toggle("low")}>
     <span className="l">Ниже плана</span><span className="v num">{sum.below}<small> из {sum.planned}</small></span><span className="s">{filter === "low" ? "фильтр включён · нажмите для сброса" : today || month ? "темп ниже 85% от обычного" : "меньше 85% плана дня"}</span></button>
    {month ? <div className="eq-tile"><span className="l">План месяца</span><span className="v num">{pct(sum.monthDone)}</span>
     <span className="mon-bar" role="img" aria-label={`Выполнение плана месяца ${pct(sum.monthDone)}`}><i style={{ width: `${Math.min(100, (sum.monthDone ?? 0) * 100)}%` }} /></span>
     <span className="s">{sum.monthPlan ? <>план {money(sum.monthPlan)} ₽ · осталось {money(Math.max(0, sum.monthPlan - sum.fact))} ₽</> : "планов на месяц нет"}</span></div>
    : <button type="button" className={`eq-tile click${sum.withTasks ? " w" : ""}${filter === "tasks" ? " sel" : ""}`} aria-pressed={filter === "tasks"} onClick={() => toggle("tasks")}>
     <span className="l">Задания дня не выполнены</span><span className="v num">{sum.withTasks}<small> из {stores.length}</small></span><span className="s">{filter === "tasks" ? "фильтр включён · нажмите для сброса" : "магазинов с невыполненными заданиями"}</span></button>}
   </div>
   <div className="mon-filters">
    <input className="eq-inp mon-search" type="search" placeholder="Найти магазин" aria-label="Найти магазин по названию, коду или адресу" value={query} onChange={e => setQuery(e.target.value)} />
    <div className="eq-seg" role="radiogroup" aria-label="Фильтр">{([["all", "Все"], ["low", "Ниже плана"], ...(month ? [] : [["tasks", "Задания не выполнены"]]), ["ok", "В норме"]] as [MonitorFilter, string][]).map(([k, l]) =>
     <button key={k} type="button" role="radio" aria-checked={filter === k} className={filter === k ? "on" : ""} onClick={() => setFilter(k)}>{l}<span className="mon-c">{counts[k]}</span></button>)}</div>
    <span className="sp" />
    <div className="eq-seg" role="radiogroup" aria-label="Вид">{([["cards", "Карточки"], ["table", "Таблица"]] as [MonitorLayout, string][]).map(([k, l]) =>
     <button key={k} type="button" role="radio" aria-checked={layout === k} className={layout === k ? "on" : ""} onClick={() => setLayout(k)}>{l}</button>)}</div>
    <select className="eq-inp" aria-label="Сортировка" value={sort} onChange={e => setSort(e.target.value as MonitorSort)}>
     <option value="pct">% плана ↑</option><option value="pctd">% плана ↓</option><option value="rev">По выручке</option><option value="name">По названию</option>
    </select>
   </div>
   {query.trim() && <p className="mon-found">Поиск по всем магазинам: {list.length ? `найдено ${list.length}` : "ничего не найдено"}{filter !== "all" && " (с фильтром)"} · <button type="button" className="mon-link" onClick={() => setQuery("")}>сбросить</button></p>}
   {!list.length ? <p className="eq-empty">{query.trim() ? `Магазин «${query.trim()}» не найден` : scope === "mine" && !mine.length ? "Мои магазины не выбраны — нажмите «Настроить»" : "Нет магазинов по этому фильтру"}</p> : layout === "cards"
    ? <div className="mon-cards">{list.map(s => <StoreCard key={s.store_id} s={s} now={data.now} today={today} month={month} favorite={isFavorite(mine, s.store_id)} onPin={() => pin(s.store_id)} onTasks={() => setTasksOf(s)} />)}</div>
    : <StoreTable list={list} today={today} month={month} favorites={mine} onPin={pin} onTasks={setTasksOf} />}
  </>}
  {tasksOf && <TasksDialog s={tasksOf} today={today} onClose={() => setTasksOf(null)} />}
  {picking && data && <MineDialog stores={all} favorites={mine} onClose={() => setPicking(false)} onSave={next => { saveFavorites(next); setPicking(false); if (next.length) setScope("mine"); }} />}
 </>;
}

function plural(n: number, one: string, few: string, many: string) {
 const m10 = n % 10, m100 = n % 100;
 return m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20) ? few : many;
}

// The level of a store: below the plan — critical, tasks not done — warning (the stripe on the left of the card).
const level = (s: MonitorStore) => belowPlan(s) ? "c" : openTasks(s).length ? "w" : "";
const average = (s: MonitorStore) => s.retail.count ? `${rubles(s.retail.sum / s.retail.count)} ₽` : "—";
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join("").toUpperCase();

function Pin({ on, name, onPin }: { on: boolean; name: string; onPin: () => void }) {
 return <button type="button" className={`mon-pin${on ? " on" : ""}`} aria-pressed={on} aria-label={on ? `Открепить «${name}»` : `Закрепить «${name}» за собой`}
  title={on ? "Открепить: убрать из «Моих магазинов»" : "Закрепить за собой: добавить в «Мои магазины»"} onClick={onPin}>{star}</button>;
}

// The sellers of a store: those in the store first; none — a mark (today: nobody scanned the badge in yet).
function Sellers({ s, today, short }: { s: MonitorStore; today: boolean; short?: boolean }) {
 const list = sellersOf(s);
 if (!list.length) return <div className={`mon-crew none${today ? " w" : ""}`}><span>{today ? "Продавец не отметился" : "Отметок продавцов нет"}</span></div>;
 const shown = short ? list.slice(0, 1) : list.slice(0, 2);
 return <div className="mon-crew">{shown.map(v => <div key={v.seller_id} className={`mon-seller${v.out ? " out" : ""}`}>
  <span className="mon-av">{initials(v.name) || "?"}</span>
  <span className="mon-sn"><b>{v.name || "Продавец"}</b><small>{sellerTimes(v)}</small></span>
 </div>)}{list.length > shown.length && <em className="mon-more">ещё {list.length - shown.length}</em>}</div>;
}

const monthDone = (s: MonitorStore) => s.month_plan ? fact(s) / s.month_plan : null;

// The line of the tasks of a store: with tasks — a button that opens all of them.
function TaskLine({ s, today, onTasks }: { s: MonitorStore; today: boolean; onTasks: () => void }) {
 const task = taskLine(s, !today);
 const body = <><span>{task.text}</span>{task.more > 0 && <em>ещё {task.more}</em>}</>;
 return s.tasks.length ? <button type="button" className={`mon-task click ${task.tone}`} title="Показать все задания" aria-label={`Задания «${s.name}»: ${task.text}${task.more ? `, ещё ${task.more}` : ""}`} onClick={onTasks}>{body}</button>
  : <div className={`mon-task ${task.tone}`}>{body}</div>;
}

// All the tasks of a store on the day: the name, the time it starts and the state.
function TasksDialog({ s, today, onClose }: { s: MonitorStore; today: boolean; onClose: () => void }) {
 const list = taskList(s), left = openTasks(s).length;
 return <Dialog ariaLabelledBy="mon-tasks-title" onClose={onClose} className="mon-mine mon-tasks">
  <div className="mon-mine-h"><h3 id="mon-tasks-title">Задания {today ? "дня" : "за вчера"}</h3><button type="button" className="eq-btn" aria-label="Закрыть" onClick={onClose}>×</button></div>
  <p className="mon-mine-p"><b>{s.name}</b> · {left ? `не выполнено ${left} из ${list.length}` : `все выполнены (${list.length})`}</p>
  <div className="mon-mine-l">{list.map((t: MonitorTask, i) => { const st = taskState(t); return <div key={i} className="mon-tk">
   <span className="mon-tk-n"><b>{t.name || t.short_name}</b><small>{t.start ? `начало ${t.start}` : ""}</small></span>
   <span className={`mon-tk-s ${st.tone}`}>{st.text}</span>
  </div>; })}</div>
 </Dialog>;
}

function StoreCard({ s, now, today, month, favorite, onPin, onTasks }: { s: MonitorStore; now: string; today: boolean; month: boolean; favorite: boolean; onPin: () => void; onTasks: () => void }) {
 const d = done(s), tone = paceTone(pace(s));
 return <article className={`mon-card${level(s) ? ` lv-${level(s)}` : ""}`}>
  <div className="mon-h"><Pin on={favorite} name={s.name} onPin={onPin} /><div className="mon-nm"><b>{s.name}</b><small>{s.address || s.code}</small></div>
   <span className={`mon-st${s.last_receipt ? "" : " none"}`}>{s.last_receipt ? <><b>посл. чек</b><small className="num">{s.last_receipt}</small></> : <b>чеков нет</b>}</span></div>
  <div className="mon-sales">
   <div className="mon-sr"><span className="mon-f num">{rubles(fact(s))} ₽</span><span className={`mon-pct ${tone}`}>{pct(d)}</span><span className="mon-p">{s.plan ? <>из <span className="num">{rubles(s.plan)} ₽</span></> : "плана нет"}</span></div>
   <span className={`mon-bar ${tone}`}><i style={{ width: `${Math.min(100, (d ?? 0) * 100)}%` }} />{(today || month) && s.pace !== null && s.pace >= 0.01 && <b style={{ left: `${Math.min(100, s.pace * 100)}%` }} title={`Обычно к ${now}: ${pct(s.pace)} плана`} />}</span>
   <div className="mon-meta"><span>Чеки <b className="num">{s.retail.count}</b></span><span>Ср. чек <b className="num">{average(s)}</b></span><span>E-com <b className="num">{s.ecom.count}</b></span></div>
  </div>
  {month ? <div className="mon-task"><span>{s.month_plan ? <>План месяца <b className="num">{rubles(s.month_plan)} ₽</b> · выполнено <b className="num">{pct(monthDone(s))}</b></> : "Плана на месяц нет"}</span></div> : <>
   <Sellers s={s} today={today} />
   <TaskLine s={s} today={today} onTasks={onTasks} />
  </>}
 </article>;
}

// The table (for a computer): no horizontal scroll — relative columns, long text cut.
function StoreTable({ list, today, month, favorites, onPin, onTasks }: { list: MonitorStore[]; today: boolean; month: boolean; favorites: string[]; onPin: (id: string) => void; onTasks: (s: MonitorStore) => void }) {
 return <div className="eq-card"><table className="eq-t mon-t"><colgroup><col style={{ width: "24%" }} /><col style={{ width: "12%" }} /><col style={{ width: "7%" }} /><col style={{ width: "10%" }} /><col className="mon-x" style={{ width: "6%" }} /><col className="mon-x" style={{ width: "8%" }} /><col style={{ width: "15%" }} /><col style={{ width: "18%" }} /></colgroup>
  <thead><tr><th>Магазин</th><th className="r">Выручка / план</th><th className="r">% плана</th><th className="r">Чеки / ср.</th><th className="r mon-x">E-com</th><th className="r mon-x">Посл. чек</th>{month ? <><th className="r">План месяца</th><th className="r">% плана месяца</th></> : <><th>Продавцы</th><th>Задания дня</th></>}</tr></thead>
  <tbody>{list.map(s => { return <tr key={s.store_id} className={level(s) ? `lv-${level(s)}` : ""}>
   <td><div className="mon-tn"><Pin on={isFavorite(favorites, s.store_id)} name={s.name} onPin={() => onPin(s.store_id)} /><span className="mon-tnm"><b className="mon-cut">{s.name}</b><small className="mon-cut dim">{s.address || s.code}</small></span></div></td>
   <td className="r"><b className="num">{rubles(fact(s))} ₽</b><small className="dim num">{s.plan ? `из ${rubles(s.plan)} ₽` : "плана нет"}</small></td>
   <td className="r"><span className={`mon-pct ${paceTone(pace(s))}`}>{pct(done(s))}</span></td>
   <td className="r"><b className="num">{s.retail.count}</b><small className="dim num">ср. {average(s)}</small></td>
   <td className="r num mon-x">{s.ecom.count}</td>
   <td className="r num mon-x">{s.last_receipt || <span className="dim">—</span>}</td>
   {month ? <><td className="r num">{s.month_plan ? `${rubles(s.month_plan)} ₽` : <span className="dim">—</span>}</td><td className="r num">{pct(monthDone(s))}</td></> : <>
    <td><Sellers s={s} today={today} short /></td>
    <td><TaskLine s={s} today={today} onTasks={() => onTasks(s)} /></td>
   </>}
  </tr>; })}</tbody>
 </table></div>;
}

// «Мои магазины»: all the stores with ticks, «Отметить все», «Сохранить» (the list is saved as a whole).
function MineDialog({ stores, favorites, onClose, onSave }: { stores: MonitorStore[]; favorites: string[]; onClose: () => void; onSave: (next: string[]) => void }) {
 const [ticked, setTicked] = useState<string[]>(favorites);
 const [query, setQuery] = useState("");
 const q = query.trim().toLowerCase();
 const shown = [...stores].sort((a, b) => a.name.localeCompare(b.name, "ru", { numeric: true })).filter(s => !q || s.name.toLowerCase().includes(q) || s.address.toLowerCase().includes(q));
 const allTicked = stores.length > 0 && stores.every(s => isFavorite(ticked, s.store_id));
 return <Dialog ariaLabelledBy="mon-mine-title" onClose={onClose} className="mon-mine">
  <div className="mon-mine-h"><h3 id="mon-mine-title">Мои магазины</h3><button type="button" className="eq-btn" aria-label="Закрыть" onClick={onClose}>×</button></div>
  <p className="mon-mine-p">Отметьте магазины, которые закреплены за вами. В режиме «Мои» плитки и список считаются только по ним.</p>
  <input className="eq-inp" type="search" placeholder="Найти магазин" aria-label="Найти магазин" value={query} onChange={e => setQuery(e.target.value)} />
  <div className="mon-mine-l">{shown.map(s => <label key={s.store_id} className="mon-mine-r"><input type="checkbox" checked={isFavorite(ticked, s.store_id)} onChange={() => setTicked(v => toggleFavorite(v, s.store_id))} /><span><b>{s.name}</b><small>{s.address}</small></span></label>)}</div>
  <div className="mon-mine-f"><button type="button" className="eq-btn" onClick={() => setTicked(allTicked ? [] : stores.map(s => s.store_id))}>{allTicked ? "Снять все" : "Отметить все"}</button><span className="sp" />
   <span className="dim">Отмечено: {ticked.length}</span><button type="button" className="eq-btn" onClick={onClose}>Отмена</button><button type="button" className="eq-btn pri" onClick={() => onSave(ticked)}>Сохранить</button></div>
 </Dialog>;
}
