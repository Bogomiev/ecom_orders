"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { plural } from "@/entities/storage-group/model";
import { assignRequest, loadRequest } from "@/entities/equipment-request/api";
import {
 assignDraft, assignInput, assignReady, dueOptions, problemName, splitContractors, splitTechnicians, stampText, statusNames, termOf, visitOptions, visitText, workOf,
 type AssignDraft, type Contractor, type EquipmentRequest, type RequestEvent, type RequestOffice, type Technician,
} from "@/entities/equipment-request/model";
import { shortDay } from "@/entities/temperature/model";
import { Drawer } from "./drawer";
import { UnitMark, type References } from "./temperature-ui";
import "./requests.css";

const upper = (v: string) => v[0].toUpperCase() + v.slice(1);
const daysText = (n: number) => `${n} ${plural(n, "день", "дня", "дней")}`;

// The history of a request, the last event first.
export const History = ({ events, now }: { events: RequestEvent[]; now: string }) => <div className="rq-f"><span className="rq-sec">История</span>
 <ol className="rq-hist">{events.toReversed().map((e, i) => <li key={i}><small>{stampText(e.at, now)} · {e.author}</small>{e.text}</li>)}</ol></div>;

type Props = { request: EquipmentRequest; office: RequestOffice | null; references: References; onClose: () => void; onDone: (q: EquipmentRequest) => void };
// «Кто выполнит заявку»: a technician of the company or a contractor. The people come with the list of the requests.
export function AssignDrawer({ office, onClose, ...props }: Props) {
 if (!office) return <Drawer label="Кто выполнит заявку" title="Кто выполнит заявку" onClose={onClose}><p role="status" className="eq-empty">Загрузка…</p></Drawer>;
 return <Assign {...props} office={office} onClose={onClose} />;
}
function Assign({ request: q, office, references, onClose, onDone }: Props & { office: RequestOffice }) {
 const { now, contractors } = office;
 const [draft, setDraft] = useState<AssignDraft>(() => assignDraft(q, contractors, now));
 // A term typed or chosen stays when another contractor is chosen.
 const [termSet, setTermSet] = useState(q.status === "ext" && !q.late);
 const [events, setEvents] = useState<RequestEvent[]>(q.events);
 const [busy, setBusy] = useState(false), [error, setError] = useState("");
 useEffect(() => {
  let active = true;
  loadRequest(q.id).then(v => { if (active) setEvents(v.events); }, () => {});
  return () => { active = false; };
 }, [q.id]);
 const patch = (v: Partial<AssignDraft>) => setDraft(d => ({ ...d, ...v }));
 const people = splitTechnicians(office.technicians, q.store), companies = splitContractors(contractors, q.store.id, draft.contractor);
 const usual = contractors.find(c => c.id === draft.contractor)?.days, terms = dueOptions(now, usual), visits = [...new Set([...(draft.visit ? [draft.visit] : []), ...visitOptions(now)])].sort();
 async function save() {
  if (busy || !assignReady(draft, now)) return;
  setBusy(true); setError("");
  try { onDone(await assignRequest(q.id, assignInput(draft))); }
  catch (e) { setError((e as Error).message); setBusy(false); }
 }
 const choice = (on: boolean, label: string, pick: () => void) => <button key={label} type="button" className={`eq-btn${on ? " pri" : ""}`} aria-pressed={on} disabled={busy} onClick={pick}>{label}</button>;
 const person = (t: Technician) => { const n = workOf(office.requests, t.id); return <button key={t.id} type="button" className={`rq-who${draft.technician === t.id ? " on" : ""}`} aria-pressed={draft.technician === t.id} disabled={busy} onClick={() => patch({ technician: t.id })}>
  <b>{t.name}</b><small>{t.regions.join(", ") || "все регионы"}</small><span>{n ? `заявок: ${n}` : "свободен"}</span></button>; };
 const company = (c: Contractor) => <button key={c.id} type="button" className={`rq-who${draft.contractor === c.id ? " on" : ""}`} aria-pressed={draft.contractor === c.id} disabled={busy}
  onClick={() => patch({ contractor: c.id, ...(termSet ? {} : { due: termOf(now, c.days) }) })}><b>{c.name}</b><small>{c === companies.own ? "обслуживает этот магазин" : c.phone || c.contact || "контакт не указан"}</small><span>обычно {daysText(c.days)}</span></button>;
 const technician = draft.to === "technician";
 return <Drawer label="Кто выполнит заявку" title="Кто выполнит заявку" busy={busy} onClose={onClose}
  head={<><UnitMark unit={q.unit} references={references} /><div className="eq-chips"><span className="eq-chip">№ {q.number}</span><span className="eq-chip">{q.store.name}</span><span className={`eq-chip ${q.off ? "c" : "w"}`}>{problemName(q)} с {shortDay(q.opened_at)}</span><span className={`eq-chip ${statusNames[q.status][1]}`}>{statusNames[q.status][0]}</span></div></>}
  footer={<>{error && <span role="alert" className="rq-err">{error}</span>}<button type="button" className="eq-btn" disabled={busy} onClick={onClose}>Отмена</button><button type="button" className="eq-btn pri" disabled={busy || !assignReady(draft, now)} onClick={() => void save()}>{technician ? "Назначить мастера" : "Передать подрядчику"}</button></>}>
  <div className="eq-seg rq-seg" role="group" aria-label="Кто выполнит">{([["technician", "Свой мастер"], ["contractor", "Подрядчик"]] as const).map(([k, l]) => <button key={k} type="button" className={draft.to === k ? "on" : ""} aria-pressed={draft.to === k} disabled={busy} onClick={() => patch({ to: k })}>{l}</button>)}</div>
  {technician ? <>
   <div className="rq-f"><span className="rq-sec">Мастера в этом регионе</span>
    {people.near.length ? <div className="rq-list">{people.near.map(person)}</div> : <span className="dim">{office.technicians.length ? "Мастеров в этом регионе нет." : "Мастеров пока нет. Их заводит администратор: пользователь с должностью «Мастер»."}</span>}
    {people.far.length > 0 && <details open={people.far.some(t => t.id === draft.technician)}><summary>Мастера других регионов</summary><div className="rq-list">{people.far.map(person)}</div></details>}</div>
   <div className="rq-f"><span className="rq-sec">Когда приедет</span><div className="eq-toolbar">{choice(!draft.visit, "Время укажет мастер", () => patch({ visit: "" }))}{visits.map(v => choice(draft.visit === v, upper(visitText(v, now)), () => patch({ visit: v })))}</div></div>
  </> : <>
   <div className="rq-f"><span className="rq-sec">Кому</span>
    {companies.near.length > 0 && <div className="rq-list">{companies.near.map(company)}</div>}
    {!companies.own && <span className="dim">К этому магазину подрядчик не привязан.</span>}
    {companies.far.length > 0 && <details open={!companies.near.length}><summary>Другие подрядчики</summary><div className="rq-list">{companies.far.map(company)}</div></details>}
    <Link className="rq-link" href="/equipment?section=equipmentRequests&view=settings" onClick={onClose}>Справочник подрядчиков</Link></div>
   <div className="rq-f"><span className="rq-sec">Ориентировочный срок выполнения</span><div className="eq-toolbar">{terms.map(d => choice(draft.due === d, `до ${shortDay(d)}`, () => { setTermSet(true); patch({ due: d }); }))}
    <label className="eq-rlab">Другая дата <input type="date" className="eq-inp" min={now.slice(0, 10)} value={draft.due} disabled={busy} onChange={e => { setTermSet(true); patch({ due: e.target.value }); }} /></label></div></div>
  </>}
  <label className="rq-f"><span className="rq-sec">{technician ? "Комментарий мастеру" : "Номер заявки у подрядчика или комментарий"}</span><textarea className="eq-inp" rows={2} maxLength={500} value={draft.comment} disabled={busy} onChange={e => patch({ comment: e.target.value })} /></label>
  {events.length > 0 && <History events={events} now={now} />}
 </Drawer>;
}
