"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { formatRange } from "@/entities/equipment-type/model";
import { actRequest, loadRequestCard, loadTechnicianView, loadUnitCard } from "@/entities/equipment-request/api";
import {
 callLink, mapLink, problemName, requestText, stampText, technicianList, technicianTab, technicianTabs, visitText,
 type EquipmentRequest, type RequestAction, type RequestCard, type TechnicianTab, type TechnicianView,
} from "@/entities/equipment-request/model";
import { typeGroup } from "@/entities/equipment-type/model";
import { daysBetween, formatValue, scannedUnit, shortDay } from "@/entities/temperature/model";
import { StoreSelector } from "@/features/store-selector";
import { logout } from "@/shared/api/auth";
import { canRepair } from "@/shared/lib/permissions";
import { useOpened } from "@/shared/lib/use-opened";
import { useSignedUser } from "@/shared/lib/use-signed-user";
import { useTheme } from "@/shared/lib/use-theme";
import { TemperatureChart } from "@/screens/equipment/temperature-chart";
import { Glyph, UnitBadge, unitTitle } from "@/widgets/temperatures";
import { ContractorSheet, FinishSheet, ScanSheet, VisitSheet } from "./sheets";
import "./service.css";

const REFRESH_MS = 60_000;
const upper = (v: string) => v[0].toUpperCase() + v.slice(1);
const daysText = (n: number) => n < 1 ? "сегодня" : `${n} ${n % 10 === 1 && n % 100 !== 11 ? "день" : n % 10 > 1 && n % 10 < 5 && (n % 100 < 10 || n % 100 > 20) ? "дня" : "дней"}`;
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(v => v[0].toUpperCase()).join("") || "?";

// The page of a technician (/service), out of the office panel: a phone signs in once by the personal link and the PIN of a
// user whose role opens «Заявки мастера» (the position «Мастер»). RMS checks it.
export function ServicePage() {
 useTheme();
 const user = useSignedUser();
 return <div className="sv">
  {user && canRepair(user) ? <Service /> : <main className="sv-in"><span className="sv-logo"><Glyph name="wrench" /></span><h1>Заявки мастера</h1>
   <p>{user ? "У вашей должности нет доступа к заявкам. Его даёт администратор: должность «Мастер» или роль с приложением «Заявки мастера»." : "Откройте личную ссылку и введите PIN. Их выдаёт администратор."}</p>
   {user && <button type="button" className="sv-btn" onClick={() => void logout()}>Выйти</button>}</main>}
  {/* The sign-in by a link with a token and the PIN is the one of the whole site. */}
  <StoreSelector hideTrigger />
 </div>;
}

type Sheet = "visit" | "contractor" | "finish" | "scan" | null;
// The address: #12 — the request 12, #u42 — the unit 42 (by its label).
function Service() {
 const [view, setView] = useState<TechnicianView | null>(null), [error, setError] = useState(""), [version, setVersion] = useState(0);
 const [tab, setTab] = useState<TechnicianTab>("my"), [toast, setToast] = useState(""), [scan, setScan] = useState(false);
 const [opened, open] = useOpened();
 const reload = useCallback(() => setVersion(v => v + 1), []);
 useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 3500); return () => clearTimeout(t); }, [toast]);
 useEffect(() => {
  let alive = true;
  loadTechnicianView().then(v => { if (alive) { setView(v); setError(""); } }, (e: Error) => { if (alive) setError(e.message); });
  return () => { alive = false; };
 }, [version]);
 useEffect(() => {
  const refresh = () => { if (document.visibilityState === "visible") reload(); };
  const t = setInterval(refresh, REFRESH_MS);
  document.addEventListener("visibilitychange", refresh);
  return () => { clearInterval(t); document.removeEventListener("visibilitychange", refresh); };
 }, [reload]);
 if (!view) return <main className="sv-in">{error ? <><p role="alert">{error}</p><button type="button" className="sv-btn" onClick={reload}>Повторить</button></> : <p role="status">Загружаем заявки…</p>}</main>;
 const known = /^u?\d{1,9}$/.test(opened);
 return <>
  {known ? <Card key={opened} opened={opened} view={view} onBack={() => open("")} onDone={(q, text) => { setTab(technicianTab(q)); setToast(text); reload(); }} />
   : <List view={view} tab={tab} error={error} onTab={setTab} onOpen={q => open(String(q.id))} onScan={() => setScan(true)} />}
  {scan && !known && <ScanSheet onClose={() => setScan(false)} onFind={code => {
   const id = scannedUnit(code);
   if (id === null) return "Код с ярлыка выглядит так: EQ-42";
   setScan(false); open(`u${id}`);
   return "";
  }} />}
  {toast && <div className="sv-toast" role="status">{toast}</div>}
 </>;
}

const Problem = ({ request: q }: { request: EquipmentRequest }) => <span className={`sv-pill ${q.off ? "c" : "w"}`}>{problemName(q)}</span>;

function List({ view, tab, error, onTab, onOpen, onScan }: { view: TechnicianView; tab: TechnicianTab; error: string; onTab: (t: TechnicianTab) => void; onOpen: (q: EquipmentRequest) => void; onScan: () => void }) {
 const { me, now, requests } = view, list = technicianList(requests, tab);
 const inStore = (q: EquipmentRequest) => requests.filter(r => r.store.id === q.store.id && r.status !== "done").length;
 return <>
  <header className="sv-head"><span className="sv-me">{initials(me.name)}</span><span className="ttl"><b>{me.name}</b><small>{me.regions.join(", ") || "Все регионы"}</small></span>
   <details className="sv-help"><summary aria-label="Пояснение">?</summary><div><p>Заявку создаёт магазин вместе с замером температуры. Если в обычном замере оборудование не работает или перезапуск не помог, она приходит сама.</p>
    <p>После ремонта магазин делает контрольный замер. Температура в норме — заявка закрывается. Нет — возвращается вам.</p>
    <p>Заявку можно передать подрядчику и указать срок. Если срок прошёл, она выделится красным здесь и в центральном офисе.</p>
    <button type="button" className="sv-btn" onClick={() => void logout()}>Выйти</button></div></details></header>
  <nav className="sv-tabs" aria-label="Заявки">{technicianTabs.map(([k, l]) => <button key={k} type="button" className={tab === k ? "on" : ""} aria-pressed={tab === k} onClick={() => onTab(k)}>{l}<i>{technicianList(requests, k).length}</i></button>)}</nav>
  <main className="sv-list">
   {error && <p role="alert" className="sv-err">{error}</p>}
   {list.map(q => { const [tone, text] = requestText(q, now), done = q.status === "done", more = inStore(q); return <button key={q.id} type="button" className={`sv-card${!done && q.off ? " off" : ""}`} onClick={() => onOpen(q)}>
    <span className="row">{done ? <span className="sv-pill g">Закрыта</span> : <Problem request={q} />}<small>{done ? stampText(q.closed_at, now) : daysText(daysBetween(q.opened_at, now))}</small></span>
    <span className="eq"><UnitBadge unit={q.unit} view={view} /><b>{unitTitle(q.unit, view)}</b>{q.unit.value !== null && (done || !q.off) && <em className={q.unit.state}>{formatValue(q.unit.value)} °C</em>}</span>
    <span className="at">{q.store.name}<small>{[q.store.region, q.store.opens && `${q.store.opens}–${q.store.closes}`, !done && more > 1 && `в точке заявок: ${more}`].filter(Boolean).join(" · ")}</small></span>
    {q.status !== "new" && !done && <span className={`st ${tone}`}>{q.status === "work" ? q.visit ? upper(visitText(q.visit, now)) : "Назначено офисом, укажите время" : text}</span>}</button>; })}
   {!list.length && <p className="sv-none">{technicianTabs.find(t => t[0] === tab)![2]}</p>}
  </main>
  <footer className="sv-foot"><button type="button" className="sv-btn acc" onClick={onScan}><Glyph name="scan" />Сканировать QR</button></footer>
 </>;
}

// The tone and the words of the state of a request for the technician.
function stateOf(q: EquipmentRequest, mine: boolean, now: string): [string, string] {
 const [tone, text] = requestText(q, now);
 if (q.status === "done") return ["g", `Закрыта: ${stampText(q.closed_at, now)}`];
 if (mine && q.status === "work") return [tone, q.visit ? `У вас в работе, ${visitText(q.visit, now)}` : "Назначено офисом, укажите время выезда"];
 return [tone, q.status === "ext" ? `Передано подрядчику. ${text}` : q.status === "part" && q.part ? `${text}: ${q.part}` : text];
}

function Card({ opened, view, onBack, onDone }: { opened: string; view: TechnicianView; onBack: () => void; onDone: (q: EquipmentRequest, text: string) => void }) {
 const [card, setCard] = useState<RequestCard | null>(null), [error, setError] = useState(""), [sheet, setSheet] = useState<Sheet>(null), [busy, setBusy] = useState(false);
 const sending = useRef(false);
 // The card is loaded again with the list, but not under an open sheet or a step being sent.
 const quiet = sheet === null;
 useEffect(() => {
  if (!quiet) return;
  let alive = true;
  (opened[0] === "u" ? loadUnitCard(Number(opened.slice(1))) : loadRequestCard(Number(opened))).then(v => { if (alive && !sending.current) { setCard(v); setError(""); } }, (e: Error) => { if (alive) setError(e.message); });
  return () => { alive = false; };
 }, [opened, view, quiet]);
 useEffect(() => { window.scrollTo(0, 0); }, []);
 // "" — done, otherwise why not.
 async function act(action: RequestAction, text: string) {
  if (sending.current) return "";
  sending.current = true; setBusy(true); setError("");
  try { const next = await actRequest(card!.request!.id, action); setCard(next); setSheet(null); onDone(next.request!, text); return ""; }
  catch (e) { return (e as Error).message; }
  finally { sending.current = false; setBusy(false); }
 }
 const head = (title: string, note: string, badge = false) => <header className="sv-head"><button type="button" className="sv-back" aria-label="К списку заявок" onClick={onBack}><Glyph name="back" /></button><span className="ttl"><b>{title}</b><small>{note}</small></span>{badge && <UnitBadge unit={card!.unit} view={view} />}</header>;
 if (!card) return <>{head("Заявка", "")}<main className="sv-list">{error ? <p role="alert" className="sv-err">{error}</p> : <p role="status" className="sv-none">Загрузка…</p>}</main></>;

 const { unit, store, request: q, now } = card, status = q?.status, mode = unit.mode;
 // The technician goes on with an own request and with any one the contractors have.
 const mine = q !== null && q.technician_id === view.me.id, ext = status === "ext", working = mine && (status === "work" || status === "back");
 const waits = mine && (status === "part" || status === "repl"), state = q && stateOf(q, mine, now);
 const type = view.types.find(t => t.id === unit.type_id), group = type && typeGroup(type, view.groups), broken = q ? q.status !== "done" && q.off : unit.state === "off";
 const direct = (action: RequestAction, text: string) => void act(action, text).then(setError);
 const kv = (label: string, value: string) => value && <div><small>{label}</small><b>{value}</b></div>;
 const button = (text: string, press: () => void, tone = "") => <button type="button" className={`sv-btn ${tone}`} disabled={busy} onClick={press}>{text}</button>;
 return <>
  {head(unitTitle(unit, view), store.name, true)}
  <main className="sv-list">
   {error && <p role="alert" className="sv-err">{error}</p>}
   <section className={`sv-state ${!q || q.status === "done" ? "g" : q.off ? "c" : "w"}`}>
    {q && q.status !== "done" && <div className="row"><Problem request={q} /><small>с {shortDay(q.opened_at)}{daysBetween(q.opened_at, now) > 0 && `, ${daysText(daysBetween(q.opened_at, now))}`}</small></div>}
    {!broken && unit.value !== null && mode && <div className="big"><b className={unit.state}>{formatValue(unit.value)} °C</b><small>норма {formatRange(mode)}<br />замер: {stampText(unit.at, now)}</small></div>}
    <p className={state?.[0]}>{state ? state[1] : "По этому оборудованию заявок нет"}</p>
    {(working || waits) && button("Передать подрядчику", () => setSheet("contractor"))}
    {ext && <>{q!.contractor_phone && <a className="sv-btn" href={callLink(q!.contractor_phone)}><Glyph name="phone" />Позвонить подрядчику</a>}{button("Забрать в свою работу", () => setSheet("visit"))}</>}
   </section>
   <section><h2>Куда ехать</h2><p><b>{store.address || store.name}</b><small>{[store.code, store.region, q && `заявка № ${q.number}`, store.opens && `открыто ${store.opens}–${store.closes}`].filter(Boolean).join(" · ")}</small></p>
    <a className="sv-btn" target="_blank" rel="noopener noreferrer" href={mapLink(store)}><Glyph name="pin" />Маршрут</a></section>
   <section><h2>Оборудование</h2><div className="kv">{kv("Модель", unit.model)}{kv("Инв. №", unit.inv_no || "—")}{mode && kv("Норма", formatRange(mode))}{kv("Что хранится", group?.name ?? "")}{kv("Место в зале", unit.place || "не указано")}</div></section>
   {mode && card.readings.length > 0 && <section><h2>Температура за 14 дней</h2><TemperatureChart mode={mode} from={card.from} today={now.slice(0, 10)} readings={card.readings} narrow /></section>}
   {q && <section><h2>История</h2><ol>{q.events.toReversed().map((e, i) => <li key={i}><small>{stampText(e.at, now)} · {e.author}</small>{e.text}</li>)}</ol></section>}
  </main>
  {status === "new" ? <footer className="sv-foot">{button("Подрядчику", () => setSheet("contractor"))}{button("Взять в работу", () => setSheet("visit"), "acc")}</footer>
   : working ? <footer className="sv-foot">{button(q!.visit ? "Перенести" : "Указать время", () => setSheet("visit"))}{button("Завершить", () => setSheet("finish"), "go")}</footer>
   : ext ? <footer className="sv-foot">{button("Изменить срок", () => setSheet("contractor"))}{button("Завершить", () => setSheet("finish"), "go")}</footer>
   : waits ? <footer className="sv-foot">{button(status === "part" ? "Запчасть есть, назначить выезд" : "Назначить выезд", () => setSheet("visit"), "acc")}</footer>
   : mine && status === "check" ? <footer className="sv-foot">{button("Вернуть в работу", () => direct({ action: "reopen" }, "Заявка снова в работе"))}</footer> : null}
  {q && sheet === "visit" && <VisitSheet now={now} busy={busy} onClose={() => setSheet(null)} onPick={visit => act({ action: status === "new" || ext ? "take" : "visit", visit }, status === "new" || ext ? "Заявка у вас" : q.visit ? "Время изменено" : "Время указано")} />}
  {q && sheet === "contractor" && <ContractorSheet request={q} view={view} busy={busy} onClose={() => setSheet(null)} onSave={(contractor_id, due, comment) => act({ action: "contractor", contractor_id, due, comment }, ext && contractor_id === q.contractor_id ? "Срок изменён" : "Передано подрядчику")} />}
  {q && sheet === "finish" && <FinishSheet now={now} mode={mode} busy={busy} onClose={() => setSheet(null)} onSave={act} />}
 </>;
}
