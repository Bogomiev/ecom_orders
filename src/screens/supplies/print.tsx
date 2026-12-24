"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { byDue, codeOf, kindNames, longDay, nearest, numberOf, plural, positions, S, shortDay, supplyStatuses, type SupplyCatalog, type SupplyRequest } from "@/entities/supply/model";
import { SupplyQR } from "@/entities/supply/ui";
import { chunks, invoicePages } from "./print-model";
import "./print.css";

// The sheets for the warehouse, A4 landscape: the invoices, two on a sheet, or the markers, eight on a sheet. A marker is
// the head of an invoice without its lines: the picker scans its QR and sticks it on the box when all is gathered.
type Mode = "invoices" | "markers";
const modeKey = "supplies-print-mode";
const storedMode = (): Mode => { try { return localStorage.getItem(modeKey) === "markers" ? "markers" : "invoices"; } catch { return "invoices"; } };
const SHEET_PX = 1123;
const subscribeWidth = (changed: () => void) => { window.addEventListener("resize", changed); return () => window.removeEventListener("resize", changed); };

export function SupplyPrint({ requests, catalog, today, onClose }: { requests: SupplyRequest[]; catalog: SupplyCatalog; today: string; onClose: () => void }) {
 const [mode, setMode] = useState<Mode>(storedMode);
 const [off, setOff] = useState<ReadonlySet<number>>(new Set());
 const width = useSyncExternalStore(subscribeWidth, () => document.documentElement.clientWidth, () => SHEET_PX);
 const ref = useRef<HTMLDivElement>(null);
 useEffect(() => {
  const back = document.activeElement as HTMLElement | null, overflow = document.body.style.overflow;
  document.documentElement.classList.add("supplies-printing");
  document.body.style.overflow = "hidden";
  ref.current?.querySelector<HTMLElement>("[aria-pressed=true]")?.focus();
  return () => { document.documentElement.classList.remove("supplies-printing"); document.body.style.overflow = overflow; back?.focus?.(); };
 }, []);
 useEffect(() => {
  // Before the card under it: Escape closes only the preview.
  const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopImmediatePropagation(); onClose(); } };
  window.addEventListener("keydown", key, true);
  return () => window.removeEventListener("keydown", key, true);
 }, [onClose]);
 const ready = requests.filter(r => r.status > S.new).sort(byDue), statuses = [...new Set(ready.map(r => r.status))].sort();
 const chosen = ready.filter(r => !off.has(r.status)), invoices = mode === "invoices";
 const parts = invoices ? chosen.flatMap(r => invoiceParts(r, catalog, today)) : chosen.map(r => <Marker key={r.id} request={r} />);
 const sheets = chunks(parts, invoices ? 2 : 8);
 function choose(v: Mode) { setMode(v); try { localStorage.setItem(modeKey, v); } catch { /* the browser keeps nothing */ } }
 return createPortal(<div ref={ref} className="sp-print" role="dialog" aria-modal="true" aria-label="Печать для склада">
  <div className="bar">
   <div className="seg" role="group" aria-label="Что печатать"><button type="button" className={invoices ? "on" : ""} aria-pressed={invoices} onClick={() => choose("invoices")}>Накладные</button><button type="button" className={invoices ? "" : "on"} aria-pressed={!invoices} onClick={() => choose("markers")}>Маркеры на коробки</button></div>
   {statuses.length > 1 && statuses.map(s => <label key={s}><input type="checkbox" checked={!off.has(s)} onChange={e => { const on = e.target.checked; setOff(v => { const next = new Set(v); if (on) next.delete(s); else next.add(s); return next; }); }} />{supplyStatuses[s]}: {ready.filter(r => r.status === s).length}</label>)}
   <span>{chosen.length} {invoices ? plural(chosen.length, "накладная", "накладные", "накладных") : plural(chosen.length, "маркер", "маркера", "маркеров")}, листов А4: {sheets.length}</span><i />
   <button type="button" className="go" disabled={!sheets.length} onClick={() => window.print()}>Печать</button><button type="button" onClick={onClose}>Закрыть</button>
  </div>
  <div className="sheets" style={{ "--z": Math.min(1, (width - 32) / SHEET_PX).toFixed(3) } as React.CSSProperties}>
   {sheets.map((list, i) => <div key={i} className={`sheet${invoices ? "" : " marks"}`}>{list}{invoices && list.length < 2 && <section className="half" />}</div>)}
   {!sheets.length && <p className="nothing">{ready.length ? "Не выбран ни один статус" : "Печатать нечего: магазин ещё не оформил заявку"}</p>}
  </div>
 </div>, document.body);
}

const Delivery = ({ request: r }: { request: SupplyRequest }) => <>Доставить {r.deliver ? <>до <b>{longDay(r.deliver)}</b></> : <b>{nearest}</b>}</>;

function Marker({ request: r }: { request: SupplyRequest }) {
 return <section className="mark"><div><div className={`store${r.store.length > 14 ? " long" : ""}`}>{r.store}</div><div className="no"><b>{numberOf(r)}</b>{r.kind && <span>{kindNames[r.kind]}</span>}</div><div className="due"><Delivery request={r} /></div></div><SupplyQR code={codeOf(r)} /></section>;
}

function invoiceParts(r: SupplyRequest, catalog: SupplyCatalog, today: string) {
 const { pages, count } = invoicePages(r, catalog), sent = r.status > S.picking, received = new Map((r.lines ?? []).map(l => [l.item_id, l.received]));
 return pages.map((page, i) => <section key={`${r.id}-${i}`} className="half inv">
  <div className="head"><div><div className={`store${r.store.length > 21 ? " long" : ""}`}>{r.store}</div><div className="grp">{[r.group, kindNames[r.kind]].filter(Boolean).join(" · ")}</div>
   <div className="no">Накладная <b>{numberOf(r)}</b> от {shortDay(today)}.{today.slice(0, 4)}{pages.length > 1 && ` · лист ${i + 1} из ${pages.length}`}</div><div className="no"><Delivery request={r} /></div></div><SupplyQR code={codeOf(r)} /></div>
  <table><thead><tr><th className="c">№</th><th>Позиция</th><th>Ед.</th><th className="q">{sent ? "Отгружено" : "К отгрузке"}</th><th className="q">{sent ? "Получено" : "Собрано"}</th></tr></thead>
   <tbody>{page.map(v => v.kind === "category" ? <tr key={v.name} className="g"><td colSpan={3}>{v.name}</td><td colSpan={2} className="q">{positions(v.count)}</td></tr>
    : <tr key={v.no} className={`w${v.height}`}><td className="c">{v.no}</td><td>{v.row.item.name}</td><td>{v.row.item.unit}</td><td className="q"><b>{v.quantity}</b></td><td className="q">{r.status === S.received ? received.get(v.row.item.id) : ""}</td></tr>)}</tbody></table>
  {i === pages.length - 1 ? <div className="foot">{r.comment && <p>Комментарий: {r.comment}</p>}<div className="tot"><span>Всего: <b>{positions(count)}</b></span><span className="place">Место<i />из<i /></span></div><div className="sign"><span>Собрал</span><span>Принял</span></div></div>
   : <div className="foot next">Продолжение на следующей половине листа</div>}
 </section>);
}
