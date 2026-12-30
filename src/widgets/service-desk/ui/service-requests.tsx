"use client";

import { useEffect, useMemo, useState } from "react";
import { formatRange } from "@/entities/equipment-type/model";
import { loadStoreRequests } from "@/entities/equipment-request/api";
import { stampText, storeText, type EquipmentRequest, type StoreRequests } from "@/entities/equipment-request/model";
import { formatValue, notMeasured, scannedUnit } from "@/entities/temperature/model";
import { Dialog } from "@/shared/ui/dialog";
import { Glyph, TemperatureWindow, UnitBadge, unitTitle, useStoreTemperatures } from "@/widgets/temperatures";
import "./service-requests.css";

const REFRESH_MS = 60_000;
type Opened = { request: number } | { unit: number; ask?: boolean; works?: boolean };

// «Заявки» in «Сервис-деск» of the store: the open requests of its equipment and the ones closed today; «+» of the tile
// marks a temperature out of the norm — the reading goes to the journal, the request to the technical service.
export function ServiceRequests({ storeID }: { storeID: string }) {
 const { view, error: journalError, save } = useStoreTemperatures(storeID);
 const [data, setData] = useState<StoreRequests | null>(null), [error, setError] = useState("");
 const [listed, setListed] = useState(false), [creating, setCreating] = useState(false), [opened, setOpened] = useState<Opened | null>(null), [message, setMessage] = useState("");
 useEffect(() => {
  let active = true;
  const load = () => void loadStoreRequests(storeID).then(v => { if (active) { setData(v); setError(""); } }, (e: Error) => { if (active) setError(e.message); });
  load();
  const timer = setInterval(load, REFRESH_MS);
  return () => { active = false; clearInterval(timer); };
  // A check saved here or in «Задания» changes the requests: they are loaded again with the journal.
 }, [storeID, view]);
 useEffect(() => { if (!message) return; const timer = setTimeout(() => setMessage(""), 6000); return () => clearTimeout(timer); }, [message]);

 const list = useMemo(() => (data?.requests ?? []).toSorted((a, b) => Number(a.status === "done") - Number(b.status === "done") || b.opened_at.localeCompare(a.opened_at)), [data]);
 const open = list.filter(q => q.status !== "done"), counts = new Map<string, number>();
 for (const q of open) { const name = storeText(q, data!.now)[1]; counts.set(name, (counts.get(name) ?? 0) + 1); }
 const close = () => { setOpened(null); setCreating(false); };
 const card = opened && "request" in opened ? list.find(q => q.id === opened.request) : undefined;
 return <div className="tt sr">
  <div className="sr-top"><button type="button" className="tt-tile" aria-expanded={listed} onClick={() => setListed(v => !v)}><span className="ico"><Glyph name="wrench" /></span>
   <span className="txt"><b>Заявки</b><small>{[...counts].map(([name, n]) => `${name}: ${n}`).join(" · ") || "Открытых нет"}</small></span>
   {open.length > 0 && <span className="sr-n">{open.length}</span>}<span className="sr-ch" aria-hidden="true">›</span></button>
   <button type="button" className="sr-add" title="Новая заявка: несоответствие температуры" aria-label="Новая заявка: несоответствие температуры" onClick={() => setCreating(true)}>+</button></div>
  {listed && data && <div className="sr-list">{list.map(q => { const [tone, status, next] = storeText(q, data.now); return <button key={q.id} type="button" className="tt-tile" onClick={() => setOpened({ request: q.id })}>
   <span className="ico"><Glyph name="thermometer" /></span><span className="txt"><b>{unitTitle(q.unit, data)}</b><span className="un"><UnitBadge unit={q.unit} view={data} /><span>№ {q.number}</span></span><small>{next}</small></span><span className={`sr-st ${tone}`}>{status}</span></button>; })}
   {!list.length && <p className="sr-none">Заявок нет. Новая — кнопка «+».</p>}</div>}
  {(error || journalError) && <p role="alert" className="tt-err">Заявки: {error || journalError}</p>}
  {message && <p role="status" className="tt-msg">{message}</p>}
  {opened && "unit" in opened ? view && <TemperatureWindow opened={opened} view={view} onBack={creating ? () => setOpened(null) : undefined} onClose={close} onSaved={(v, text) => { save(v); close(); setMessage(text); }} />
   : card ? <Card request={card} data={data!} onClose={close} onMeasure={view?.units.some(u => u.id === card.unit.id) ? works => { setCreating(false); setOpened({ unit: card.unit.id, works }); } : undefined} />
   : creating && <Pick view={view} onClose={close} onPick={(unit, request) => setOpened(request ? { request } : { unit, ask: true })} />}
 </div>;
}

// The choice of the unit: by the list or by the code of its label. A unit with an open request opens it.
function Pick({ view, onClose, onPick }: { view: ReturnType<typeof useStoreTemperatures>["view"]; onClose: () => void; onPick: (unit: number, request: number | undefined) => void }) {
 const [scan, setScan] = useState(""), [error, setError] = useState("");
 const units = useMemo(() => { const place = (id: number) => view!.types.findIndex(t => t.id === id); return view ? view.units.toSorted((a, b) => place(a.type_id) - place(b.type_id) || a.no - b.no) : []; }, [view]);
 function find() {
  const id = scannedUnit(scan), unit = units.find(u => u.id === id);
  setScan("");
  if (unit) onPick(unit.id, unit.request?.id); else setError(`Оборудования с кодом «${scan.trim()}» в этом магазине нет`);
 }
 const na = view?.store.na;
 return <Dialog ariaLabelledBy="sr-title" className="tt tt-win small" onClose={onClose}>
  <header className="tt-head"><span className="ico"><Glyph name="thermometer" /></span><div><h2 id="sr-title">Новая заявка</h2><small>Несоответствие температуры. Выберите оборудование</small></div><button type="button" className="tt-x" aria-label="Закрыть" onClick={onClose}>×</button></header>
  {view && !na && <div className="tt-scan"><Glyph name="scan" /><input data-autofocus placeholder="Сканируйте QR на ярлыке" aria-label="Код с ярлыка" autoComplete="off" value={scan} onChange={e => { setScan(e.target.value); setError(""); }} onKeyDown={e => { if (e.key === "Enter" && scan.trim()) { e.preventDefault(); find(); } }} />{error && <span role="alert">{error}</span>}</div>}
  <div className="tt-body">{!view ? <p role="status" className="sr-none">Загрузка…</p> : na ? <p className="sr-none">{notMeasured[na]}</p> : units.map(u => <button key={u.id} type="button" className="sr-pick" onClick={() => onPick(u.id, u.request?.id)}>
   <UnitBadge unit={u} view={view} /><span className="nm"><b>{unitTitle(u, view)}</b><small>{u.place && `${u.place} · `}норма {formatRange(u.mode)}</small></span>{u.request && <span className="sr-st w">уже есть заявка</span>}<span aria-hidden="true">›</span></button>)}</div>
 </Dialog>;
}

function Card({ request: q, data, onClose, onMeasure }: { request: EquipmentRequest; data: StoreRequests; onClose: () => void; onMeasure?: (works: boolean) => void }) {
 const [tone, status, next] = storeText(q, data.now), works = q.off && q.status !== "check";
 return <Dialog ariaLabelledBy="sr-title" className="tt tt-win small" onClose={onClose}>
  <header className="tt-head"><span className="ico"><Glyph name="wrench" /></span><div><h2 id="sr-title">Заявка № {q.number}</h2><small>Несоответствие температуры</small></div><button type="button" className="tt-x" aria-label="Закрыть" onClick={onClose}>×</button></header>
  <div className="tt-body">
   <div className="sr-unit"><UnitBadge unit={q.unit} view={data} /><span className="nm"><b>{unitTitle(q.unit, data)}</b><small>{q.unit.place && `${q.unit.place} · `}{q.unit.mode && `норма ${formatRange(q.unit.mode)}`}</small></span></div>
   <div className="sr-sec"><span className={`sr-st ${tone}`}>{status}</span><b>{next}</b>{q.unit.at && <small>{q.unit.value === null ? "Не работает" : <>Последний замер: <em className={q.unit.state}>{formatValue(q.unit.value)} °C</em></>}, {stampText(q.unit.at, data.now)}</small>}</div>
   <div className="sr-sec"><small>История</small><ol>{q.events.toReversed().map((e, i) => <li key={i}><small>{stampText(e.at, data.now)} · {e.author}</small>{e.text}</li>)}</ol></div></div>
  <footer className="tt-foot"><span />{q.status === "done" || !onMeasure ? <button type="button" onClick={onClose}>Закрыть</button> : <button type="button" className="pri" onClick={() => onMeasure(works)}>{works ? "Заработало" : "Внести замер"}</button>}</footer>
 </Dialog>;
}
