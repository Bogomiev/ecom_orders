"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { formatRange } from "@/entities/equipment-type/model";
import { loadRequest } from "@/entities/equipment-request/api";
import { callLink, dueText, executorName, openedText, pickRequests, problemName, requestFilters, stampText, statusNames, type EquipmentRequest, type RequestOffice, type RequestPick } from "@/entities/equipment-request/model";
import { formatValue } from "@/entities/temperature/model";
import { Contractors } from "./contractors";
import { Drawer } from "./drawer";
import { Help } from "./equipment-ui";
import { AssignDrawer, History } from "./request-assign";
import { UnitLog, type LoggedUnit } from "./temperature-log";
import { UnitMark, type References } from "./temperature-ui";
import "./temperatures.css";
import "./requests.css";

// A row of a table that opens a card: by a click, Enter or the space bar.
export const opens = (open: () => void, more = "") => ({ className: `row${more}`, tabIndex: 0, onClick: open, onKeyDown: (e: KeyboardEvent) => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); open(); } } });
const loggedUnit = (q: EquipmentRequest): LoggedUnit | null => q.unit.mode && { ...q.unit, mode: q.unit.mode };
const noPick: RequestPick = { filter: "open", late: false, executor: "", query: "" };

// «Заявки» (from the equipment prototype): what the technical service does with the units out of order; «Настройки» (?view=settings)
// — the contractors.
export function Requests({ references, office, error, reload }: { references: References; office: RequestOffice | null; error: string; reload: () => void }) {
 const settings = useSearchParams().get("view") === "settings", router = useRouter();
 const [pick, setPick] = useState<RequestPick>(noPick);
 const [opened, setOpened] = useState<EquipmentRequest | null>(null), [assign, setAssign] = useState<EquipmentRequest | null>(null), [log, setLog] = useState<LoggedUnit | null>(null);
 const show = (view: "list" | "settings") => router.replace(`/equipment?section=equipmentRequests${view === "settings" ? "&view=settings" : ""}`);
 const tabs = <div className="eq-seg" role="group" aria-label="Вид">{([["list", "Заявки"], ["settings", "Настройки"]] as const).map(([k, l]) => { const on = (k === "settings") === settings; return <button key={k} type="button" className={on ? "on" : ""} aria-pressed={on} onClick={() => show(k)}>{l}</button>; })}</div>;
 return <>
  <div className="eq-head"><div><h1>{settings ? "Настройки заявок" : "Заявки"} <Help>{settings ? <>
   <p>Справочник подрядчиков, которым можно передать заявку. Их видят центральный офис и мастера.</p>
   <p>К каждому магазину привязывается один подрядчик. В заявке он предлагается первым, при необходимости можно выбрать другого. Срок подставляется по обычному сроку подрядчика, его можно изменить в заявке.</p>
   <p>Телефоны и регионы мастеров — в «Администрировании», раздел «Исполнители».</p></> : <>
   <p>Заявка создаётся сама, когда магазин отметил «Не работает» или перезапуск не помог. При любом отклонении температуры магазин может создать её и сам. Её берёт мастер, либо исполнителя назначает центральный офис: свой мастер или подрядчик.</p>
   <p>После ремонта магазин делает контрольный замер. Температура в норме — заявка закрывается, критичная — возвращается исполнителю.</p>
   <p><b>Просрочено</b> — прошло время выезда мастера, срок у подрядчика или срок поставки запчасти.</p>
   <p>Сейчас заявки работают только для холодильного оборудования.</p></>}</Help></h1></div><span className="sp" />{tabs}</div>
  {error && <p role="alert" className="eq-error">{error}</p>}
  {!office && !error && <p role="status" className="eq-empty">Загрузка…</p>}
  {office && (settings ? <Contractors office={office} reload={reload} onShow={executor => { setPick({ ...noPick, executor }); show("list"); }} />
   : <List office={office} references={references} pick={pick} onPick={v => setPick(p => ({ ...p, ...v }))} onOpen={setOpened} onAssign={setAssign} />)}
  {assign ? <AssignDrawer request={assign} office={office} references={references} onClose={() => setAssign(null)} onDone={() => { setAssign(null); setOpened(null); reload(); }} />
   : log ? <UnitLog unit={log} references={references} onClose={() => setLog(null)} />
   : opened && office && <Card key={opened.id} request={opened} now={office.now} references={references} onClose={() => setOpened(null)} onAssign={setAssign} onLog={setLog} />}
 </>;
}

type ListProps = { office: RequestOffice; references: References; pick: RequestPick; onPick: (v: Partial<RequestPick>) => void; onOpen: (q: EquipmentRequest) => void; onAssign: (q: EquipmentRequest) => void };
function List({ office, references, pick, onPick, onOpen, onAssign }: ListProps) {
 const { requests, now } = office, late = requests.filter(q => q.late).length, done = pick.filter === "done";
 const list = useMemo(() => { const names = new Map(references.types.map(t => [t.id, t.name])); return pickRequests(requests, pick, id => names.get(id) ?? ""); }, [requests, pick, references.types]);
 // The contractors the company does not work with any more stay while they have requests.
 const companies = office.contractors.filter(c => c.active || requests.some(q => q.contractor_id === c.id));
 return <>
  <div className="eq-toolbar"><div className="eq-seg" role="group" aria-label="Статус">{requestFilters.map(([k, l, f]) => <button key={k} type="button" className={pick.filter === k ? "on" : ""} aria-pressed={pick.filter === k} onClick={() => onPick({ filter: k, ...(k === "done" ? { late: false } : {}) })}>{l} <span className="num">{requests.filter(f).length}</span></button>)}</div></div>
  <div className="eq-toolbar">
   <button type="button" className={`eq-btn${pick.late ? " pri" : ""}`} aria-pressed={pick.late} onClick={() => onPick({ late: !pick.late, ...(done ? { filter: "open" } : {}) })}>Просроченные <span className="num">{late}</span></button>
   <label className="eq-rlab">Исполнитель <select className="eq-inp" value={pick.executor} onChange={e => onPick({ executor: e.target.value })}><option value="">Все</option>
    {office.technicians.length > 0 && <optgroup label="Свои мастера">{office.technicians.map(t => <option key={t.id} value={`t${t.id}`}>{t.name}</option>)}</optgroup>}
    {companies.length > 0 && <optgroup label="Подрядчики">{companies.map(c => <option key={c.id} value={`c${c.id}`}>{c.name}</option>)}</optgroup>}</select></label>
   <input type="search" className="eq-inp eq-search" placeholder="Номер, адрес, регион, управляющий" aria-label="Номер, адрес, регион, управляющий" value={pick.query} onChange={e => onPick({ query: e.target.value })} />
  </div>
  <div className="eq-card"><div className="eq-tw"><table className="eq-t">
   <thead><tr><th>Заявка</th><th>Торговая точка</th><th>Оборудование</th><th>Проблема</th><th>Статус</th><th>Исполнитель</th><th>{done ? "Закрыта" : "Срок"}</th></tr></thead>
   <tbody>{list.map(q => <tr key={q.id} {...opens(() => onOpen(q))}>
    <td className="nm"><b className="num">№ {q.number}</b><small>{openedText(q, now)}</small></td>
    <td className="nm"><b>{q.store.name} <span className="eq-code num">{q.store.code}</span></b><small>{[q.store.region, q.store.tu].filter(Boolean).join(" · ") || q.store.address}</small></td>
    <td><UnitMark unit={q.unit} references={references} /></td>
    <td>{problemName(q)}{q.status !== "done" && q.unit.value !== null && <div className={`num tj-v ${q.unit.state}`}>{formatValue(q.unit.value)} °C</div>}</td>
    <td><span className={`eq-chip ${statusNames[q.status][1]}`}>{statusNames[q.status][0]}</span></td>
    <td>{executorName(q) ? <>{executorName(q)}{q.contractor && <small className="tj-sm">подрядчик</small>}</> : q.status === "done" ? <span className="dim">—</span> : <button type="button" className="eq-btn" onClick={e => { e.stopPropagation(); onAssign(q); }}>Назначить</button>}</td>
    <td className="nw">{q.late ? <span className="tj-v crit">{dueText(q, now)}<small className="rq-late">просрочено</small></span> : dueText(q, now)}</td>
   </tr>)}</tbody></table>{!list.length && <p className="eq-empty">Таких заявок нет.</p>}</div>
   <div className="eq-pager"><span>Заявок: {list.length}{done && " за последние 90 дней"}</span></div></div>
 </>;
}

// The card of a request with its history.
function Card({ request, now, references, onClose, onAssign, onLog }: { request: EquipmentRequest; now: string; references: References; onClose: () => void; onAssign: (q: EquipmentRequest) => void; onLog: (u: LoggedUnit) => void }) {
 const [loaded, setLoaded] = useState<EquipmentRequest | null>(null), [error, setError] = useState("");
 useEffect(() => {
  let active = true;
  loadRequest(request.id).then(v => { if (active) setLoaded(v); }, (e: Error) => { if (active) setError(e.message); });
  return () => { active = false; };
 }, [request.id]);
 const q = loaded ?? request, unit = loggedUnit(q), done = q.status === "done", phone = q.contractor ? q.contractor_phone : q.technician_phone;
 return <Drawer label={`Заявка № ${q.number}`} title={<>Заявка № <span className="num">{q.number}</span></>} onClose={onClose}
  head={<div className="eq-chips"><span className={`eq-chip ${statusNames[q.status][1]}`}>{statusNames[q.status][0]}</span>{q.late && <span className="eq-chip c">просрочено</span>}</div>}
  footer={<>{unit && <button type="button" className="eq-btn" onClick={() => onLog(unit)}>Журнал температур</button>}{!done && <button type="button" className="eq-btn pri" onClick={() => onAssign(q)}>{q.status === "new" ? "Назначить исполнителя" : "Изменить исполнителя"}</button>}</>}>
  <UnitMark unit={q.unit} references={references} />
  <dl className="rq-kv">
   <dt>Модель</dt><dd>{q.unit.model}{q.unit.inv_no && `, инв. № ${q.unit.inv_no}`}</dd>
   <dt>Торговая точка</dt><dd>{q.store.name}{q.store.address && <small>{q.store.address}</small>}</dd>
   {q.store.tu && <><dt>Управляющий</dt><dd>{q.store.tu}</dd></>}
   <dt>Вид заявки</dt><dd>Холодильное оборудование</dd>
   <dt>Проблема</dt><dd>{problemName(q)}, {stampText(q.opened_at, now)}</dd>
   {q.unit.value !== null && q.unit.mode && <><dt>{done ? "Последний замер" : "Температура"}</dt><dd><b className={`num tj-v ${q.unit.state}`}>{formatValue(q.unit.value)} °C</b>, норма {formatRange(q.unit.mode)}</dd></>}
   <dt>Исполнитель</dt><dd>{executorName(q) || "не назначен"}{q.contractor && " (подрядчик)"}{phone && <>, <a className="rq-link" href={callLink(phone)}>{phone}</a></>}</dd>
   <dt>{done ? "Закрыта" : "Срок"}</dt><dd className={q.late ? "tj-v crit" : ""}>{dueText(q, now)}</dd>
   {q.status === "part" && q.part && <><dt>Запчасть</dt><dd>{q.part}</dd></>}
  </dl>
  {error ? <p role="alert" className="eq-error">{error}</p> : loaded ? <History events={q.events} now={now} /> : <p role="status" className="eq-empty">Загрузка…</p>}
 </Drawer>;
}
