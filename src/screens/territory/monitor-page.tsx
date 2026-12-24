"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { loadFavoriteStores, loadFranchiseDays, loadFranchiseHours, loadFranchiseMonitor, loadStoreCard, loadStoreDays, loadStoreHours, loadStoreMonitor, saveFavoriteStores, saveStoreCard } from "@/entities/store-monitor/api";
import { cardPatch, fieldErrors, fieldsOf, type StoreCard, type StoreFields } from "@/entities/store-directory/model";
import {
 cardFacts, specialText, weekHours, dayBars, hourBars, minutesOf, openedAt, openingSummary, storeIssues, storeState, taskBoard, type StoreDays, type StoreHours, type StoreState,
 belowPlan, byPeople, done, ecomShare, fact, filterStores, forDay, peopleOf, UNSET, sellerState, taskList, taskState, inScope, isFavorite, networkSummary, openTasks, pace, paceTone, searchStores, sellersOf, sellerTimes, sortStores, taskLine,
 toggleFavorite, withoutCash, type FranchiseMonitor, type MonitorDay, type MonitorFilter, type MonitorLayout, type MonitorScope, type MonitorSort, type MonitorStore, type MonitorTask, type StoreMonitor,
} from "@/entities/store-monitor/model";
import { millions, rubles, thousands } from "@/entities/sales-plan/model";
import { Dialog } from "@/shared/ui/dialog";
import { ManagerShell } from "../admin/manager-shell";
import { Help } from "../equipment/equipment-ui";
import { StoreCardFields } from "../admin/store-card-fields";
import "./monitor.css";

// «Мониторинг магазинов» of «АРМ ТУ» (from the «АРМ территориального управляющего» prototype): the network today or
// yesterday — the sales against the plan of the day, the receipts, the tasks of the day and the sellers of every open
// store — or since the 1st of the month added up, as cards or as a table; all the stores or the favourite ones («Мои»),
// a store found by the search; the state of a store by its hours (the stores directory), its problems, its card with the
// sales by hour; the tasks of the day across the stores (?section=tasks). Only what RMS has: no incidents with their
// states, schedules or link with the cash desks yet. For the admins and the roles given «АРМ ТУ».
export function MonitorPage() {
 const tasks = useSearchParams().get("section") === "tasks";
 return <ManagerShell active={tasks ? "storeTasks" : "monitor"} title={tasks ? "Задания магазинов" : "Мониторинг магазинов"}>{() => <Monitor section={tasks ? "tasks" : "monitor"} />}</ManagerShell>;
}

// «АРМ УФ»: the same monitoring of the stores of the owner (franchise) given to the user in the administration; the
// card of a store is read only.
export function FranchisePage() {
 return <ManagerShell active="franchiseMonitor" title="Мониторинг магазинов">{() => <Monitor section="monitor" franchise />}</ManagerShell>;
}

// RMS takes the sales from 1C every 30 minutes; the page asks again every minute and on coming back to the window.
const refreshEvery = 60_000;
const layoutKey = "territory-layout", scopeKey = "territory-scope", sortKey = "territory-sort", tuKey = "territory-tu", ownerKey = "territory-owner";
const storedText = (key: string) => { if (typeof window === "undefined") return ""; try { return localStorage.getItem(key) ?? ""; } catch { return ""; } };
const stored = <T extends string>(key: string, values: readonly T[], fallback: T): T => {
 if (typeof window === "undefined") return fallback;
 const v = localStorage.getItem(key) as T | null;
 return v !== null && values.includes(v) ? v : fallback;
};
const remember = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* the browser keeps nothing */ } };
const money = (v: number) => v >= 1e6 ? `${millions(v, 2)} млн` : `${thousands(v)} тыс`;
const pct = (v: number | null) => v === null ? "—" : `${Math.round(v * 100)}%`;
// A share: under 10% with a tenth, so a small e-com share is not 0%.
const share = (v: number | null) => v === null ? "—" : v > 0 && v < 0.1 ? `${(Math.round(v * 1000) / 10).toLocaleString("ru-RU")}%` : pct(v);
const dayMonth = (date: string) => { const m = date.match(/^\d{4}-(\d{2})-(\d{2})$/); return m ? `${m[2]}.${m[1]}` : date; };
const star = <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z" /></svg>;

function Monitor({ section, franchise = false }: { section: "monitor" | "tasks"; franchise?: boolean }) {
 const [day, setDay] = useState<MonitorDay>("today");
 const [data, setData] = useState<StoreMonitor | null>(null);
 // «АРМ УФ»: the owner of the user ("" — none given: the stores of every franchise, the owner is chosen) and whether it
 // is known yet.
 const [franchiseOwner, setFranchiseOwner] = useState<string | null>(null);
 const [error, setError] = useState("");
 const [filter, setFilter] = useState<MonitorFilter>("all");
 const [sort, setSortState] = useState<MonitorSort>(() => stored(sortKey, ["pct", "pctd", "risk", "rev", "ecomd", "ecom", "name"], "pct"));
 const setSort = (v: MonitorSort) => { setSortState(v); remember(sortKey, v); };
 const [layout, setLayoutState] = useState<MonitorLayout>(() => stored(layoutKey, ["cards", "table"], "table"));
 const setLayout = (v: MonitorLayout) => { setLayoutState(v); remember(layoutKey, v); };
 const [scope, setScopeState] = useState<MonitorScope>(() => stored(scopeKey, ["all", "mine"], "all"));
 const setScope = (v: MonitorScope) => { setScopeState(v); remember(scopeKey, v); };
 const [favorites, setFavorites] = useState<string[] | null>(null);
 const [picking, setPicking] = useState(false);
 const [version, setVersion] = useState(0);
 const [query, setQuery] = useState("");
 // The territorial manager and the owner chosen ("" — all), kept in the browser.
 const [tuPick, setTuPick] = useState(() => storedText(tuKey));
 const [ownerPick, setOwnerPick] = useState(() => storedText(ownerKey));
 const pickTu = (v: string) => { setTuPick(v); remember(tuKey, v); };
 const pickOwner = (v: string) => { setOwnerPick(v); remember(ownerKey, v); };
 const [tasksOf, setTasksOf] = useState<MonitorStore | null>(null);
 const [sellersAt, setSellersAt] = useState<MonitorStore | null>(null);
 const [sheetId, setSheetId] = useState<string | null>(null);

 useEffect(() => {
  let active = true, asked = 0;
  const load = () => { asked = Date.now(); (franchise ? loadFranchiseMonitor(day) : loadStoreMonitor(day)).then(v => { if (active) { setData(forDay(v)); setError(""); if (franchise) setFranchiseOwner((v as FranchiseMonitor).franchise_owner_id ? (v as FranchiseMonitor).franchise_owner : ""); } }, (e: Error) => { if (active) setError(e.message); }); };
  load();
  // Yesterday does not change: today and the month are asked again every minute and on coming back.
  const live = day !== "yesterday";
  const timer = live ? setInterval(load, refreshEvery) : undefined;
  const back = () => { if (live && document.visibilityState === "visible" && Date.now() - asked > 5_000) load(); };
  document.addEventListener("visibilitychange", back);
  window.addEventListener("focus", back);
  return () => { active = false; clearInterval(timer); document.removeEventListener("visibilitychange", back); window.removeEventListener("focus", back); };
 }, [version, day, franchise]);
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

 const all = section === "tasks" ? data?.stores ?? [] : withoutCash(data?.stores ?? []);
 const tus = peopleOf(all, "tu"), owners = franchise && franchiseOwner !== "" ? [] : peopleOf(all, "owner");
 // A choice no store has any more (the directory changed) shows all of them.
 const tu = tus.some(([v]) => v === tuPick) ? tuPick : "", owner = owners.some(([v]) => v === ownerPick) ? ownerPick : "";
 const stores = byPeople(inScope(all, scope, mine), tu, owner);
 const period = data?.day ?? "today", today = period === "today", month = period === "month";
 // The search looks through all the stores, «Мои» or not.
 const found = query.trim() ? searchStores(all, query) : stores;
 const sum = networkSummary(stores);
 // The state and the problems of the stores are of today (the time of the data).
 const now = today ? data?.now ?? "" : "";
 const opening = openingSummary(stores, now);
 const counts: Record<MonitorFilter, number> = { all: stores.length, problems: filterStores(stores, "problems", now).length, low: sum.below, tasks: sum.withTasks, ok: filterStores(stores, "ok").length };
 const list = sortStores(filterStores(found, today ? filter : filter === "problems" ? "all" : filter, now), today || sort !== "risk" ? sort : "pct", now);
 const sheet = sheetId ? all.find(s => s.store_id === sheetId) ?? null : null;
 const toggle = (f: MonitorFilter) => setFilter(v => v === f ? "all" : f);
 const tone = sum.done !== null && sum.expected ? paceTone(sum.done / sum.expected) : "";
 const pin = (id: string) => saveFavorites(toggleFavorite(mine, id));

 return <>
  <div className="eq-head"><div><h1>{section === "tasks" ? "Задания магазинов" : "Мониторинг магазинов"} <Help>
   <p><b>Что здесь.</b> Открытые магазины сегодня или вчера: продажи к плану дня, чеки, задания дня и продавцы. Закрытые магазины («ЯЯЯ…» в 1С) не показываются. Данные о продажах приходят из 1С каждые 30 минут, «Сегодня» обновляется само раз в минуту.</p>
   <p><b>С начала месяца</b> — накопительно с 1-го числа по сейчас: выручка против плана этих дней (сегодняшний день — целиком), риска и темп — сколько обычно набрано к этому часу; ниже — план всего месяца и его выполнение. Заданий и продавцов здесь нет: они за день.</p>
   <p><b>Поиск</b> — по названию, коду или адресу, по всем магазинам, даже в режиме «Мои».</p>
   <p><b>Выручка</b> — чеки магазина и заказы e-com с доставкой на этот день. <b>План дня</b> — из плана магазина на месяц. Полоса — выполнение плана, риска — сколько плана магазин обычно набирает к этому часу (по чекам последних четырёх недель). <b>Вчера</b> — итог дня: процент считается от всего плана дня.</p>
   <p><b>Темп</b> — % плана против обычного к этому часу: не хуже обычного — зелёный, до 85% от обычного — жёлтый, ниже — красный. «Ниже плана» — темп ниже 85%.</p>
   <p><b>Продавцы</b> — кто отметился в магазине (скан бейджа) и во сколько, когда был активен (последнее действие на устройстве магазина) и когда вышел («Выйти»). «Без отметки» — работает без скана бейджа в этот день. В 23:30 все, кто не вышел, выходят автоматически — временем последней активности; на устройстве продавец сбрасывается, утром нужно отсканировать бейдж.</p>
   <p><b>ТУ и собственник</b> — выбор рядом с «Мои»: плитки, список и задания магазинов считаются только по магазинам этого территориального управляющего и (или) собственника из справочника магазинов. Выбор запоминается в этом браузере.</p>
   <p><b>Мои магазины</b> — звёздочка у магазина или «Настроить». Список хранится у вашего пользователя и одинаков на любом устройстве; в режиме «Мои» плитки и список считаются только по ним.</p>
   <p><b>Статус магазина</b> (сегодня) — по режиму работы из справочника магазинов (особый день его перекрывает) и первым признакам работы: первому чеку или первому скану бейджа. «Не открыт» — время открытия прошло, а признаков работы нет. <b>Проблемы</b>: магазин не открыт, позднее открытие (больше 5 минут), магазин открыт, а продавец не отметился.</p>
   <p><b>Карточка магазина</b> — по нажатию на название: режим, регион и ТУ, проблемы, продажи по часам против плана часа (план дня × обычная доля часа за четыре недели), продавцы и задания. Инкассация в мониторинге не показывается. <b>Задания магазинов</b> — в меню слева: каждое задание дня по всем магазинам.</p>
   <p>Инцидентов со статусами «в работе / закрыт», графиков смен и связи с кассой пока нет: эти данные ещё не приходят в систему.</p>
  </Help></h1><p>{franchise && franchiseOwner !== null ? franchiseOwner ? `Франшиза «${franchiseOwner}» · ` : owner ? `Франшиза «${owner === UNSET ? "не указана" : owner}» · ` : "Все франшизы · " : ""}{data ? `${month ? `С ${dayMonth(data.from ?? data.date)} по ${dayMonth(data.date)}` : `${today ? "Сегодня" : "Вчера"}, ${dayMonth(data.date)}`} · ${stores.length} ${plural(stores.length, "магазин", "магазина", "магазинов")}${today || month ? ` · данные на ${data.now}` : " · итог дня"}` : "Загрузка…"}</p></div>
   <span className="sp" />
   <div className="eq-seg" role="radiogroup" aria-label="День">{([["today", "Сегодня"], ["yesterday", "Вчера"], ...(section === "tasks" ? [] : [["month", "С начала месяца"]])] as [MonitorDay, string][]).map(([k, l]) =>
    <button key={k} type="button" role="radio" aria-checked={day === k} className={day === k ? "on" : ""} onClick={() => { setDay(k); setData(null); if (k === "month" && filter === "tasks") setFilter("all"); }}>{l}</button>)}</div>
   <button type="button" className="eq-btn" onClick={() => setVersion(v => v + 1)}>Обновить</button></div>
  {error && <p role="alert" className="eq-error">{error}</p>}
  <div className="mon-scope">
   <div className="eq-seg" role="radiogroup" aria-label="Какие магазины показывать">
    <button type="button" role="radio" aria-checked={scope === "all"} className={scope === "all" ? "on" : ""} onClick={() => chooseScope("all")}>Все магазины<span className="mon-c">{all.length || ""}</span></button>
    <button type="button" role="radio" aria-checked={scope === "mine"} className={scope === "mine" ? "on" : ""} onClick={() => chooseScope("mine")}><span className="mon-star on">{star}</span>Мои<span className="mon-c">{mine.length}</span></button>
   </div>
   <button type="button" className="eq-btn" disabled={!data || favorites === null} title="Выбрать магазины, которые закреплены за вами" onClick={() => setPicking(true)}>Настроить</button>
   {tus.length > 1 && <select className={`eq-inp mon-pick${tu ? " on" : ""}`} aria-label="Территориальный управляющий" value={tu} onChange={e => pickTu(e.target.value)}>
    <option value="">Все ТУ</option>{tus.map(([v, n]) => <option key={v} value={v}>{v === UNSET ? "ТУ не указан" : v} ({n})</option>)}</select>}
   {owners.length > 1 && <select className={`eq-inp mon-pick${owner ? " on" : ""}`} aria-label={franchise ? "Франшиза" : "Собственник"} value={owner} onChange={e => pickOwner(e.target.value)}>
    <option value="">{franchise ? "Все франшизы" : "Все собственники"}</option>{owners.map(([v, n]) => <option key={v} value={v}>{v === UNSET ? "Собственник не указан" : v} ({n})</option>)}</select>}
   {(tu || owner) && <button type="button" className="mon-link" onClick={() => { pickTu(""); pickOwner(""); }}>сбросить</button>}
  </div>
  {data && section === "tasks" && <TaskBoardView stores={found} today={today} month={month} onStore={setSheetId} />}
  {data && section === "monitor" && <>
   <div className="eq-tiles mon-tiles">
    <div className="eq-tile"><span className="l">Выручка {month ? "с начала месяца" : today ? "сегодня" : "вчера"}</span><span className="v num">{money(sum.fact)}<small> ₽</small></span>
     <span className={`mon-bar ${tone}`} role="img" aria-label={`Выполнение плана ${pct(sum.done)}`}><i style={{ width: `${Math.min(100, (sum.done ?? 0) * 100)}%` }} />{(today || month) && sum.expected !== null && <b style={{ left: `${Math.min(100, sum.expected * 100)}%` }} />}</span>
     <span className="s">{sum.plan ? <><span className="num">{pct(sum.done)}</span> плана{month ? " на сегодня" : ""} {money(sum.plan)} ₽{(today || month) && sum.expected !== null && ` · обычно к ${data.now} ${pct(sum.expected)}`}</> : "планов на месяц нет"}</span></div>
    <div className="eq-tile"><span className="l">Чеки</span><span className="v num">{rubles(sum.checks)}</span><span className="s">средний чек <span className="num">{sum.average === null ? "—" : `${rubles(sum.average)} ₽`}</span> · e-com заказов {sum.orders}{sum.ecomShare !== null && <>, доля <span className="num">{share(sum.ecomShare)}</span></>}</span></div>
    {today && <button type="button" className={`eq-tile click${opening.late ? " c" : ""}${filter === "problems" ? " sel" : ""}`} aria-pressed={filter === "problems"} onClick={() => toggle("problems")}>
     <span className="l">Открыты</span><span className="v num">{opening.opened}<small> из {opening.expected}</small></span>
     <span className="s">{filter === "problems" ? "показаны проблемные · нажмите для сброса" : [opening.late ? `${opening.late} не открыт с опозданием` : "", opening.before ? `${opening.before} откроется позже` : ""].filter(Boolean).join(" · ") || "все открыты вовремя"}</span></button>}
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
    <div className="eq-seg" role="radiogroup" aria-label="Фильтр">{([["all", "Все"], ...(today ? [["problems", "Проблемы"]] : []), ["low", "Ниже плана"], ...(month ? [] : [["tasks", "Задания не выполнены"]]), ["ok", "В норме"]] as [MonitorFilter, string][]).map(([k, l]) =>
     <button key={k} type="button" role="radio" aria-checked={filter === k} className={filter === k ? "on" : ""} onClick={() => setFilter(k)}>{l}<span className="mon-c">{counts[k]}</span></button>)}</div>
    <span className="sp" />
    <div className="eq-seg" role="radiogroup" aria-label="Вид">{([["cards", "Карточки"], ["table", "Таблица"]] as [MonitorLayout, string][]).map(([k, l]) =>
     <button key={k} type="button" role="radio" aria-checked={layout === k} className={layout === k ? "on" : ""} onClick={() => setLayout(k)}>{l}</button>)}</div>
    <select className="eq-inp" aria-label="Сортировка" value={sort} onChange={e => setSort(e.target.value as MonitorSort)}>
     <option value="pct">% плана ↑</option><option value="pctd">% плана ↓</option>{today && <option value="risk">Сначала проблемные</option>}<option value="rev">По выручке</option><option value="ecomd">Доля e-com ↓</option><option value="ecom">Доля e-com ↑</option><option value="name">По названию</option>
    </select>
   </div>
   {query.trim() && <p className="mon-found">Поиск по всем магазинам: {list.length ? `найдено ${list.length}` : "ничего не найдено"}{filter !== "all" && " (с фильтром)"} · <button type="button" className="mon-link" onClick={() => setQuery("")}>сбросить</button></p>}
   {!list.length ? <p className="eq-empty">{query.trim() ? `Магазин «${query.trim()}» не найден` : scope === "mine" && !mine.length ? "Мои магазины не выбраны — нажмите «Настроить»" : "Нет магазинов по этому фильтру"}</p> : layout === "cards"
    ? <div className="mon-cards">{list.map((s, i) => <StoreCard key={s.store_id} no={i + 1} s={s} now={data.now} today={today} month={month} onOpen={() => setSheetId(s.store_id)} favorite={isFavorite(mine, s.store_id)} onPin={() => pin(s.store_id)} onTasks={() => setTasksOf(s)} onSellers={() => setSellersAt(s)} />)}</div>
    : <StoreTable list={list} now={now} today={today} month={month} favorites={mine} onOpen={setSheetId} onPin={pin} onTasks={setTasksOf} onSellers={setSellersAt} />}
  </>}
  {sheet && data && <StoreSheet franchise={franchise} s={sheet} now={now} date={data.date} today={today} month={month} day={period} favorite={isFavorite(mine, sheet.store_id)} onPin={() => pin(sheet.store_id)} onClose={() => setSheetId(null)} onChanged={() => setVersion(v => v + 1)} />}
  {tasksOf && <TasksDialog s={tasksOf} today={today} onClose={() => setTasksOf(null)} />}
  {sellersAt && <SellersDialog s={sellersAt} today={today} onClose={() => setSellersAt(null)} />}
  {picking && data && <MineDialog stores={all} favorites={mine} onClose={() => setPicking(false)} onSave={next => { saveFavorites(next); setPicking(false); if (next.length) setScope("mine"); }} />}
 </>;
}

function plural(n: number, one: string, few: string, many: string) {
 const m10 = n % 10, m100 = n % 100;
 return m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20) ? few : many;
}

// The level of a store: a critical problem or below the plan — critical, a problem or tasks not done — warning (the
// stripe on the left of the card); now — the time of the data today ("" — not today).
const level = (s: MonitorStore, now = "") => {
 const issues = storeIssues(s, now);
 return issues.some(i => i.tone === "c") || belowPlan(s) ? "c" : issues.length || openTasks(s).length ? "w" : "";
};
// The state of a store today: the chip (Открыт до 22:00, Не открыт · опоздание…, Закрыт · открытие в…).
// ОРП of yesterday: in, missing, or nothing to report (the store did not sell yesterday).
const reportTitle = "Отчёт о розничных продажах за вчера";
const ReportMark = ({ s }: { s: MonitorStore }) => s.report === undefined ? <span className="dim" title={`${reportTitle}: продаж не было`}>—</span>
 : <span className={`mon-orp ${s.report ? "g" : "w"}`} title={`${reportTitle} ${s.report ? "сформирован" : "не сформирован"}`}>{s.report ? "есть" : "нет"}</span>;
// compact (the cards): the label only, the details in the hint — the name of the store keeps the room.
const StateChip = ({ st, compact }: { st: StoreState; compact?: boolean }) => compact
 ? <span className={`mon-stc mon-stc-s ${st.tone}`} title={st.sub || undefined}><b>{st.label}</b></span>
 : <span className={`mon-stc ${st.tone}`}><b>{st.label}</b><small>{st.sub}</small></span>;
const hoursText = (s: MonitorStore) => s.day_off ? "выходной" : s.opens ? `${s.opens}–${s.closes}` : "не задан";
const average = (s: MonitorStore) => s.retail.count ? `${rubles(s.retail.sum / s.retail.count)} ₽` : "—";
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join("").toUpperCase();

function Pin({ on, name, onPin }: { on: boolean; name: string; onPin: () => void }) {
 return <button type="button" className={`mon-pin${on ? " on" : ""}`} aria-pressed={on} aria-label={on ? `Открепить «${name}»` : `Закрепить «${name}» за собой`}
  title={on ? "Открепить: убрать из «Моих магазинов»" : "Закрепить за собой: добавить в «Мои магазины»"} onClick={onPin}>{star}</button>;
}

// The sellers of a store: those in the store first; none — a mark (today: nobody scanned the badge in yet). With sellers
// — a button that opens all of them.
function Sellers({ s, today, short, onOpen }: { s: MonitorStore; today: boolean; short?: boolean; onOpen: () => void }) {
 const list = sellersOf(s);
 if (!list.length) return <div className={`mon-crew none${today ? " w" : ""}`}><span>{today ? "Продавец не отметился" : "Отметок продавцов нет"}</span></div>;
 const shown = short ? list.slice(0, 1) : list.slice(0, 2);
 return <button type="button" className="mon-crew click" title="Показать всех продавцов" aria-label={`Продавцы «${s.name}»: ${list.length}`} onClick={onOpen}>{shown.map(v => <span key={v.seller_id} className={`mon-seller${v.out ? " out" : ""}`}>
  <span className="mon-av">{initials(v.name) || "?"}</span>
  <span className="mon-sn"><b>{v.name || "Продавец"}</b><small>{sellerTimes(v)}</small></span>
 </span>)}{list.length > shown.length && <em className="mon-more">ещё {list.length - shown.length}</em>}</button>;
}

// All the sellers of a store on the day: who scanned the badge (or works with no badge scanned), when came in, was last
// active and went out.
function SellerRows({ s }: { s: MonitorStore }) {
 return <div className="mon-mine-l">{sellersOf(s).map(v => { const st = sellerState(v); return <div key={v.seller_id} className="mon-tk mon-sl">
  <span className="mon-av">{initials(v.name) || "?"}</span>
  <span className="mon-tk-n"><b>{v.name || "Продавец"}</b>
   <span className="mon-sl-t"><span>Вход <b>{v.in || "—"}</b></span><span>Активен <b>{v.active || "—"}</b></span><span>Выход <b>{v.out || "—"}</b></span></span></span>
  <span className={`mon-tk-s ${st.tone}`}>{st.text}</span>
 </div>; })}</div>;
}
function TaskRows({ s }: { s: MonitorStore }) {
 return <div className="mon-mine-l">{taskList(s).map((t: MonitorTask, i) => { const st = taskState(t); return <div key={i} className="mon-tk">
  <span className="mon-tk-n"><b>{t.name || t.short_name}</b><small>{t.start ? `начало ${t.start}` : ""}</small></span>
  <span className={`mon-tk-s ${st.tone}`}>{st.text}</span>
 </div>; })}</div>;
}

function SellersDialog({ s, today, onClose }: { s: MonitorStore; today: boolean; onClose: () => void }) {
 const list = sellersOf(s), inside = list.filter(v => !v.out).length;
 return <Dialog ariaLabelledBy="mon-sellers-title" onClose={onClose} className="mon-mine mon-tasks">
  <div className="mon-mine-h"><h3 id="mon-sellers-title">Продавцы {today ? "сегодня" : "за вчера"}</h3><button type="button" className="eq-btn" aria-label="Закрыть" onClick={onClose}>×</button></div>
  <p className="mon-mine-p"><b>{s.name}</b> · всего {list.length}{today ? ` · в магазине ${inside}` : ""}</p>
  <SellerRows s={s} />
  <p className="mon-mine-p">Вход — первый скан бейджа за день, выход — «Выйти» или автоматически в 23:30 по последней активности.</p>
 </Dialog>;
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
  <TaskRows s={s} />
 </Dialog>;
}

function StoreCard({ no, s, now, today, month, favorite, onPin, onTasks, onSellers, onOpen }: { no: number; s: MonitorStore; now: string; today: boolean; month: boolean; favorite: boolean; onPin: () => void; onTasks: () => void; onSellers: () => void; onOpen: () => void }) {
 const d = done(s), tone = paceTone(pace(s)), lv = level(s, today ? now : "");
 // The problems of the card: «Продавец не отметился» is said by the sellers block when nobody is there.
 const issues = today ? storeIssues(s, now).filter(i => i.kind !== "seller" || sellersOf(s).length > 0) : [], issue = issues[0];
 return <article className={`mon-card${lv ? ` lv-${lv}` : ""}`}>
  <div className="mon-h"><span className="mon-no num" title="Порядковый номер в списке">{no}</span><Pin on={favorite} name={s.name} onPin={onPin} /><button type="button" className="mon-nm mon-open" title="Открыть карточку магазина" onClick={onOpen}><b>{s.name}</b><small>{s.address || s.code}</small></button>
   {today ? <StateChip st={storeState(s, now)} compact /> : <span className={`mon-st${s.last_receipt ? "" : " none"}`}>{s.last_receipt ? <><b>посл. чек</b><small className="num">{s.last_receipt}</small></> : <b>чеков нет</b>}</span>}</div>
  <div className="mon-sales">
   <div className="mon-sr"><span className="mon-f num">{rubles(fact(s))} ₽</span><span className={`mon-pct ${tone}`}>{pct(d)}</span><span className="mon-p">{s.plan ? <>из <span className="num">{rubles(s.plan)} ₽</span></> : "плана нет"}</span></div>
   <span className={`mon-bar ${tone}`}><i style={{ width: `${Math.min(100, (d ?? 0) * 100)}%` }} />{(today || month) && s.pace !== null && s.pace >= 0.01 && <b style={{ left: `${Math.min(100, s.pace * 100)}%` }} title={`Обычно к ${now}: ${pct(s.pace)} плана`} />}</span>
   <div className="mon-meta"><span>Чеки <b className="num">{s.retail.count}</b></span><span>Ср. чек <b className="num">{average(s)}</b></span><span title="Заказов e-com">E-com <b className="num">{s.ecom.count}</b></span><span title="Доля e-com от общей выручки магазина">Доля e-com <b className="num">{share(ecomShare(s))}</b></span>{today && <span>Посл. чек <b className="num">{s.last_receipt || "—"}</b></span>}{!month && s.report !== undefined && <span title={reportTitle}>ОРП за вчера <ReportMark s={s} /></span>}</div>
  </div>
  {issue && <div className={`mon-task ${issue.tone === "c" ? "c" : "w"}`}><span>{issue.text}</span>{issues.length > 1 && <em>ещё {issues.length - 1}</em>}</div>}
  {month ? <div className="mon-task"><span>{s.month_plan ? <>План месяца <b className="num">{rubles(s.month_plan)} ₽</b> · выполнено <b className="num">{pct(monthDone(s))}</b></> : "Плана на месяц нет"}</span></div> : <>
   <Sellers s={s} today={today} onOpen={onSellers} />
   <TaskLine s={s} today={today} onTasks={onTasks} />
  </>}
 </article>;
}

// The table (for a computer): no horizontal scroll — relative columns, long text cut.
function StoreTable({ list, now, today, month, favorites, onPin, onTasks, onSellers, onOpen }: { list: MonitorStore[]; now: string; today: boolean; month: boolean; favorites: string[]; onPin: (id: string) => void; onTasks: (s: MonitorStore) => void; onSellers: (s: MonitorStore) => void; onOpen: (id: string) => void }) {
 const w = today ? ["16%", "12%", "11%", "6%", "9%", "5%", "6%", "12%", "15%"] : ["19%", "", "12%", "7%", "10%", "6%", "8%", "14%", "16%"];
 return <div className="eq-card"><table className="eq-t mon-t"><colgroup><col style={{ width: "3%" }} /><col style={{ width: w[0] }} />{today && <col style={{ width: w[1] }} />}<col style={{ width: w[2] }} /><col style={{ width: w[3] }} /><col style={{ width: w[4] }} /><col className="mon-x" style={{ width: w[5] }} /><col className="mon-x" style={{ width: w[6] }} />{!month && <col style={{ width: "5%" }} />}<col style={{ width: w[7] }} /><col style={{ width: w[8] }} /></colgroup>
  <thead><tr><th className="r" title="Порядковый номер в списке">№</th><th>Магазин</th>{today && <th>Статус</th>}<th className="r">Выручка / план</th><th className="r">% плана</th><th className="r">Чеки / ср.</th><th className="r mon-x" title="Заказы e-com и их доля от общей выручки магазина">E-com</th><th className="r mon-x">Посл. чек</th>{!month && <th className="c" title={reportTitle}>ОРП</th>}{month ? <><th className="r">План месяца</th><th className="r">% плана месяца</th></> : <><th>Продавцы</th><th>Задания дня</th></>}</tr></thead>
  <tbody>{list.map((s, i) => { const lv = level(s, now); return <tr key={s.store_id} className={lv ? `lv-${lv}` : ""}>
   <td className="r num dim mon-no-t">{i + 1}</td>
   <td><div className="mon-tn"><Pin on={isFavorite(favorites, s.store_id)} name={s.name} onPin={() => onPin(s.store_id)} /><button type="button" className="mon-tnm mon-open" title="Открыть карточку магазина" onClick={() => onOpen(s.store_id)}><b className="mon-cut">{s.name}</b><small className="mon-cut dim">{s.address || s.code}</small></button></div></td>
   {today && <td><StateChip st={storeState(s, now)} /></td>}
   <td className="r"><b className="num">{rubles(fact(s))} ₽</b><small className="dim num">{s.plan ? `из ${rubles(s.plan)} ₽` : "плана нет"}</small></td>
   <td className="r"><span className={`mon-pct ${paceTone(pace(s))}`}>{pct(done(s))}</span></td>
   <td className="r"><b className="num">{s.retail.count}</b><small className="dim num">ср. {average(s)}</small></td>
   <td className="r mon-x"><b className="num" title="Заказов e-com">{s.ecom.count}</b><small className="dim num mon-esh" title="Доля e-com от общей выручки магазина">доля {share(ecomShare(s))}</small></td>
   <td className="r num mon-x">{s.last_receipt || <span className="dim">—</span>}</td>
   {!month && <td className="c"><ReportMark s={s} /></td>}
   {month ? <><td className="r num">{s.month_plan ? `${rubles(s.month_plan)} ₽` : <span className="dim">—</span>}</td><td className="r num">{pct(monthDone(s))}</td></> : <>
    <td><Sellers s={s} today={today} short onOpen={() => onSellers(s)} /></td>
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

// The card of a store (from the prototype's sheet): the hours of the day, the card from the stores directory (the code,
// the status, the format, the region, the manager, the owner, the address, the hours of the week, the special days), the
// problems of today, the sales with the hours against the plan of the hour (in the month — the days against the plan
// of the day), the sellers and the tasks of the day.
function StoreSheet({ franchise, s, now, date, today, month, day, favorite, onPin, onClose, onChanged }: { franchise: boolean; s: MonitorStore; now: string; date: string; today: boolean; month: boolean; day: MonitorDay; favorite: boolean; onPin: () => void; onClose: () => void; onChanged: () => void }) {
 const [editing, setEditing] = useState(false);
 const [hours, setHours] = useState<StoreHours | null>(null);
 const [days, setDays] = useState<StoreDays | null>(null);
 const [error, setError] = useState("");
 const hoursDay = day === "yesterday" ? "yesterday" : "today";
 useEffect(() => {
  let active = true;
  const failed = (e: Error) => { if (active) setError(e.message); };
  if (month) (franchise ? loadFranchiseDays : loadStoreDays)(s.store_id).then(v => { if (active) { setDays(v); setError(""); } }, failed);
  else (franchise ? loadFranchiseHours : loadStoreHours)(s.store_id, hoursDay).then(v => { if (active) { setHours(v); setError(""); } }, failed);
  return () => { active = false; };
 }, [franchise, s.store_id, month, hoursDay, s.retail.sum]);
 const st = today ? storeState(s, now) : null, issues = storeIssues(s, now), d = done(s), tone = paceTone(pace(s));
 // The hours of the day: the plan of the hour from the plan of the day.
 const bars = hourBars(hours, s);
 const max = Math.max(1, ...bars.map(b => Math.max(b.fact, b.plan ?? 0)));
 const opened = openedAt(s), clock = minutesOf(now) ?? -1;
 const week = weekHours(s, date), specials = s.special_days ?? [];
 return <Dialog ariaLabelledBy="mon-sheet-title" onClose={onClose} className="mon-mine mon-sheet">
  <div className="mon-mine-h"><Pin on={favorite} name={s.name} onPin={onPin} /><h3 id="mon-sheet-title">{s.name}</h3>{st && <StateChip st={st} />}<button type="button" className="eq-btn" aria-label="Закрыть" onClick={onClose}>×</button></div>
  <p className="mon-mine-p">{[`режим ${today ? "сегодня" : day === "yesterday" ? "вчера" : "дня"} ${hoursText(s)}${s.special ? ` (${s.special})` : ""}`, today && opened ? `открыт в ${opened}` : ""].filter(Boolean).join(" · ")}</p>
  {editing ? <CardEditor store={s.store_id} onCancel={() => setEditing(false)} onSaved={() => { setEditing(false); onChanged(); }} /> : <div className="mon-sheet-b">
   <section><h4>Карточка магазина<span className="mon-sp" />{!franchise && <button type="button" className="eq-btn" onClick={() => setEditing(true)}>Изменить</button>}</h4>
    <dl className="mon-facts">{cardFacts(s).map(f => <div key={f.label}><dt>{f.label}</dt><dd className={f.value ? "" : "dim"}>{f.value || "не задано"}</dd></div>)}</dl>
    {week.length ? <div className="mon-week" role="list" aria-label="Режим работы">{week.map(w => <div key={w.day} role="listitem" className={`${w.off ? "off" : ""}${w.today ? " now" : ""}`} aria-current={w.today ? "date" : undefined}><span>{w.day}</span><b>{w.text}</b></div>)}</div>
     : <p className="mon-ok">Режим работы не задан</p>}
    {specials.length > 0 && <div className="mon-specials"><span>Особые дни</span>{specials.map(d => <div key={d.day}>{specialText(d)}</div>)}</div>}
   </section>
   {today && <section><h4>Проблемы {issues.length > 0 && <span className="mon-c">{issues.length}</span>}</h4>
    {issues.length ? <div className="mon-issues">{issues.map(i => <div key={i.text} className={`mon-task ${i.tone}`}><span>{i.text}</span></div>)}</div> : <p className="mon-ok">Проблем нет</p>}</section>}
   <section><h4>Продажи {month ? "с начала месяца" : today ? "сегодня" : "вчера"}</h4>
    <div className="mon-kpi">
     <div><span>Выручка</span><b className="num">{rubles(fact(s))} ₽</b><small>{s.plan ? `план ${rubles(s.plan)} ₽` : "плана нет"}</small></div>
     <div><span>Выполнение</span><b className={`mon-pct ${tone}`}>{pct(d)}</b><small>{(today || month) && s.pace !== null && s.pace >= 0.01 ? `обычно к ${now || "сейчас"} ${pct(s.pace)}` : month ? "" : "от плана дня"}</small></div>
     <div><span>Магазин</span><b className="num">{rubles(s.retail.sum)} ₽</b><small>чеков {s.retail.count} · ср. {average(s)}</small></div>
     <div><span>E-com</span><b className="num mon-ec">{rubles(s.ecom.sum)} ₽</b><small>заказов {s.ecom.count}{s.ecom.sum > 0 ? ` · доля ${share(ecomShare(s))}` : ""}</small></div>
    </div>
    {error ? <p className="eq-error">{error}</p> : month ? <DaysChart days={days} last={s.last_receipt} /> : !hours ? <p className="mon-ok">Загрузка продаж по часам…</p> : !bars.some(b => b.fact > 0 || (b.plan ?? 0) > 0) ? <p className="mon-ok">Продаж по часам нет{s.plan ? " — и нет истории продаж за четыре недели для плана часа" : ""}</p> : <>
     <div className="mon-hours" role="img" aria-label="Продажи по часам против плана часа">{bars.map(b => <div key={b.hour} className={`mon-hr${today && Math.floor(clock / 60) === b.hour ? " now" : ""}`}
      title={`${b.hour}:00 — ${b.plan !== null ? `план ${rubles(b.plan)} ₽, ` : ""}факт ${rubles(b.fact)} ₽`}>
      {b.plan !== null && <i className="pl" style={{ height: `${(b.plan / max) * 100}%` }} />}<i className="fa" style={{ height: `${(b.fact / max) * 100}%` }} /></div>)}</div>
     <div className="mon-hlab">{bars.map(b => <span key={b.hour}>{b.hour}</span>)}</div>
     <div className="mon-legend"><span><i className="fa" />чеки по часам</span>{s.plan ? <span><i className="pl" />план часа</span> : null}<span>последний чек {s.last_receipt || "—"}</span>{s.ecom.sum > 0 && <span>e-com {rubles(s.ecom.sum)} ₽ — по часам не делится: у заказа только дата доставки</span>}</div>
    </>}
   </section>
   {!month && <section><h4>Продавцы <span className="mon-c">{sellersOf(s).length}</span></h4>{sellersOf(s).length ? <SellerRows s={s} /> : <p className="mon-ok">{today ? "Продавец не отметился" : "Отметок продавцов нет"}</p>}</section>}
   {!month && <section><h4>Задания {today ? "дня" : "за вчера"} <span className="mon-c">{s.tasks.length}</span></h4>{s.tasks.length ? <TaskRows s={s} /> : <p className="mon-ok">Заданий нет</p>}</section>}
  </div>}
 </Dialog>;
}

// The days of the month in the store card: the sales of each day — the receipts and the e-com orders as two columns —
// against the plan of the day, the days after today with the plan only.
function DaysChart({ days, last }: { days: StoreDays | null; last: string }) {
 if (!days) return <p className="mon-ok">Загрузка продаж по дням…</p>;
 const bars = dayBars(days);
 if (!bars.some(b => b.fact > 0 || (b.plan ?? 0) > 0)) return <p className="mon-ok">Продаж и плана в этом месяце нет</p>;
 const max = Math.max(1, ...bars.map(b => Math.max(b.retail, b.ecom, b.plan ?? 0)));
 return <>
  <div className="mon-hours mon-days" role="img" aria-label="Продажи по дням против плана дня">{bars.map(b => <div key={b.day} className={`mon-hr${b.today ? " now" : ""}`}
   title={`${b.day} число — ${b.plan !== null ? `план ${rubles(b.plan)} ₽` : "плана нет"}${b.future ? "" : `, факт ${rubles(b.fact)} ₽: магазин ${rubles(b.retail)} ₽, e-com ${rubles(b.ecom)} ₽`}`}>
   {b.plan !== null && <i className="pl" style={{ height: `${(b.plan / max) * 100}%` }} />}{!b.future && <><i className="fa rt" style={{ height: `${(b.retail / max) * 100}%` }} /><i className="ec" style={{ height: `${(b.ecom / max) * 100}%` }} /></>}</div>)}</div>
  <div className="mon-hlab mon-days">{bars.map(b => <span key={b.day}>{b.day}</span>)}</div>
  <div className="mon-legend"><span><i className="fa" />магазин</span><span><i className="ec" />e-com</span>{days.plan ? <span><i className="pl" />план дня</span> : null}<span>последний чек {last || "—"}</span></div>
 </>;
}

// The change of the card of a store (by the button «Изменить»; everyone given «АРМ ТУ»): the card from the stores
// directory with all its special days, saved as a whole; the monitoring is read again after.
function CardEditor({ store, onCancel, onSaved }: { store: string; onCancel: () => void; onSaved: () => void }) {
 const [card, setCard] = useState<StoreCard | null>(null);
 const [v, setV] = useState<StoreFields | null>(null);
 const [busy, setBusy] = useState(false);
 const [error, setError] = useState("");
 useEffect(() => {
  let active = true;
  loadStoreCard(store).then(c => { if (active) { setCard(c); setV(fieldsOf(c.store)); } }, (e: Error) => { if (active) setError(e.message); });
  return () => { active = false; };
 }, [store]);
 const dirty = Boolean(card && v && JSON.stringify(cardPatch(v)) !== JSON.stringify(cardPatch(fieldsOf(card.store))));
 async function save() {
  if (!v) return;
  const errors = fieldErrors(v);
  if (errors.length) { setError(errors.join("\n")); return; }
  setBusy(true); setError("");
  try { await saveStoreCard(store, cardPatch(v)); onSaved(); } catch (e) { setError((e as Error).message); setBusy(false); }
 }
 const cancel = () => { if (!dirty || window.confirm("Есть несохранённые изменения. Отменить их?")) onCancel(); };
 return <section className="mon-card-edit" aria-label="Изменение карточки магазина">
  <h4>Карточка магазина — изменение</h4>
  {/* Only the fields scroll: the title above and the buttons below stay in place. */}
  <div className="mon-card-edit-b">
   {error && <p role="alert" className="eq-error mon-pre">{error}</p>}
   {card && v ? <fieldset disabled={busy} className="sd sd-fs"><StoreCardFields v={v} set={p => setV(x => x && { ...x, ...p })} lists={card} /></fieldset> : !error && <p className="mon-ok">Загрузка карточки…</p>}
  </div>
  <div className="mon-mine-f mon-card-edit-f">{dirty && !busy && <span className="dim">Есть несохранённые изменения</span>}<span className="sp" /><button type="button" className="eq-btn" disabled={busy} onClick={cancel}>Отмена</button>
   <button type="button" className="eq-btn pri" disabled={busy || !dirty} onClick={save}>{busy ? "Сохранение…" : "Сохранить"}</button></div>
 </section>;
}

// The tasks of the day across the stores (the prototype's «Задания»): every task — in how many stores it is done, the
// stores where it is not (a store opens its card).
function TaskBoardView({ stores, today, month, onStore }: { stores: MonitorStore[]; today: boolean; month: boolean; onStore: (id: string) => void }) {
 if (month) return <p className="eq-empty">Задания — за день: выберите «Сегодня» или «Вчера»</p>;
 const board = taskBoard(stores);
 if (!board.length) return <p className="eq-empty">{today ? "Заданий на сегодня нет" : "Заданий за вчера не было"}</p>;
 return <div className="mon-board">{board.map(b => <TaskBoardCard key={b.name} b={b} today={today} onStore={onStore} />)}</div>;
}
// The icon of a task by its service (the prototype: an icon on a soft tile).
const taskIcons: Record<string, ReactNode> = {
 price_print: <><path d="M20.6 13.4l-7.2 7.2a2 2 0 01-2.8 0L3 13V3h10l7.6 7.6a2 2 0 010 2.8z" /><circle cx="7.5" cy="7.5" r="1.5" /></>,
 stoppers: <><path d="M8 3h8l5 5v8l-5 5H8l-5-5V8z" /><path d="M8 12h8" /></>,
 goods_receipt: <><path d="M21 8l-9-5-9 5 9 5 9-5z" /><path d="M3 8v8l9 5 9-5V8" /><path d="M12 13v8" /></>,
 cash_collection: <><rect x="2.5" y="6" width="19" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /><path d="M6 9.5v5M18 9.5v5" /></>,
};
const listIcon = <><path d="M9 6h11M9 12h11M9 18h11" /><path d="M4 6h.01M4 12h.01M4 18h.01" /></>;
const SHOWN = 10;
function TaskBoardCard({ b, today, onStore }: { b: ReturnType<typeof taskBoard>[number]; today: boolean; onStore: (id: string) => void }) {
 const [all, setAll] = useState(false);
 const share = b.total ? b.done / b.total : 0, rows = all ? b.left : b.left.slice(0, SHOWN);
 return <article className="eq-card mon-tb">
  <div className="mon-tb-h">
   <span className="mon-tb-ic"><svg viewBox="0 0 24 24" aria-hidden="true">{taskIcons[b.service] ?? listIcon}</svg></span>
   <div className="mon-tb-t"><b>{b.name}</b><small>{b.start ? `${today ? "с" : "началось в"} ${b.start} · ` : ""}{b.left.length ? `не выполнено в ${b.left.length}` : "выполнено везде"}</small></div>
   <span className={`mon-tb-n ${b.left.length ? "" : "g"}`}>{b.done}<i>/{b.total}</i></span>
  </div>
  <span className={`mon-bar ${b.left.length ? share < 0.7 ? "c" : "w" : "g"}`}><i style={{ width: `${share * 100}%` }} /></span>
  {b.left.length ? <div className="mon-tb-l">{rows.map(x => { const st = taskState(x.task); return <button key={x.store.store_id} type="button" className="mon-tb-r" onClick={() => onStore(x.store.store_id)}>
   <span>{x.store.name}</span><span className={`mon-tk-s ${st.tone}`}>{st.text}</span></button>; })}
   {b.left.length > SHOWN && <button type="button" className="mon-tb-more" onClick={() => setAll(!all)}>{all ? "Свернуть" : `Показать все ${b.left.length}`}</button>}</div>
   : <p className="mon-ok mon-tb-ok">Выполнено во всех магазинах</p>}
 </article>;
}
