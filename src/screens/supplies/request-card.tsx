"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
 backSupplyRequest, deleteSupplyRequest, extendSupplyRequest, loadSupplyRequest, nextSupplyRequests, returnSupplyRequest, setSupplyLine, submitSupplyRequest,
} from "@/entities/supply/api";
import {
 addDays, byCategory, dayRange, daysBetween, daysText, deadlineOf, isLate, kindNames, longDay, nearest, numberOf, quantity, rowsOf, S, shortDay, supplyStatuses,
 type SupplyRequest, type SupplyRow, type SupplySetup,
} from "@/entities/supply/model";
import { SupplyGlyph, SupplyPath } from "@/entities/supply/ui";
import { Drawer } from "../equipment/drawer";
import { Quantity, SupplyDialog } from "./parts";
import type { SupplyData } from "./use-supplies";

const dash = <span className="dim">—</span>;
// A quantity that is only shown; less than before it is highlighted.
const Shown = ({ value, before = 0, tone = "sp-wrn" }: { value: number | null; before?: number; tone?: string }) => value === null ? dash : <span className={`num${value < before ? ` ${tone}` : ""}`}>{value}</span>;
// Received less the ordered; before the receipt it is not known.
function Difference({ row: { line: l } }: { row: SupplyRow }) {
 if (l.received === null) return dash;
 const d = l.received - l.ordered;
 return <span className={d < 0 ? "sp-bad" : "dim"}>{d < 0 ? "−" : d > 0 ? "+" : ""}{Math.abs(d)}</span>;
}

// The card of a request: its way, the dates, the lines the office corrects, the history and the next step.
export function SupplyCard({ id, data, setup, onClose, onPrint }: { id: number; data: SupplyData; setup: SupplySetup; onClose: () => void; onPrint: (id: number) => void }) {
 const [request, setRequest] = useState<SupplyRequest | null>(null);
 const [error, setError] = useState("");
 const [busy, setBusy] = useState(false);
 const [asking, setAsking] = useState<"return" | "delete" | null>(null);
 const { list, reload, say } = data;
 // Loaded with every refresh of the list: a picker marks the lines and a store fills them meanwhile.
 useEffect(() => {
  let alive = true;
  loadSupplyRequest(id).then(v => { if (alive) { setRequest(v); setError(""); } }).catch((e: Error) => { if (alive) setError(e.message); });
  return () => { alive = false; };
 }, [id, list]);

 // The changes go one after another: a quantity just typed is saved before the button pressed after it. When one fails,
 // the ones asked after it are not done.
 const chain = useRef<Promise<boolean>>(Promise.resolve(true));
 function run(step: () => Promise<SupplyRequest | null>, done?: string, lock = false) {
  if (lock) setBusy(true);
  const next = chain.current.then(async ok => {
   if (!ok) return false;
   try {
    const v = await step();
    if (v) setRequest(v);
    if (done) say(done);
    return true;
   } catch (e) { say((e as Error).message); return false; }
   finally { if (lock) setBusy(false); }
  });
  chain.current = next;
  void next.then(() => { if (chain.current === next) { chain.current = Promise.resolve(true); reload(); } });
  return next;
 }

 if (!request) return <Drawer title={`Заявка К-${id}`} label={`Заявка К-${id}`} onClose={onClose}>{error ? <div className="eq-error" role="alert">{error}</div> : <p className="eq-empty" role="status">Загружаем…</p>}</Drawer>;
 const r = request, today = data.today, late = isLate(r, today), number = numberOf(r);
 // A request out of the schedule the office may fill itself.
 const own = r.kind !== "" && r.status === S.new, editable = own || r.status === S.submitted || r.status === S.picking;
 const rows = rowsOf(r.lines, setup).filter(({ line: l }) => l.ordered > 0 || l.to_ship > 0 || (l.shipped ?? 0) > 0);
 const rest = setup.items.filter(i => i.active && !rows.some(row => row.item.id === i.id));
 const save = (row: SupplyRow, v: number) => void run(() => setSupplyLine(id, row.item.id, own ? quantity(row.item, v, true) : v));
 const step = () => void run(async () => {
  if (r.status === S.picking && !rows.some(({ line }) => (line.shipped ?? 0) > 0)) throw new Error("Нечего отгружать: у всех позиций 0");
  await nextSupplyRequests([id], r.status as 1 | 2);
  return loadSupplyRequest(id);
 }, `${number} → ${supplyStatuses[r.status + 1]}`, true);
 const submit = () => void run(async () => {
  try { return await submitSupplyRequest(id); }
  catch (e) { throw (e as { status?: number }).status === 400 ? new Error("Укажите количество хотя бы у одной позиции") : e; }
 }, `${number} → ${supplyStatuses[S.submitted]}`, true);

 const reason = r.reason.replace(/[.\s]+$/, "");
 let note: ReactNode = null;
 if (own) note = <div className={`eq-note${late ? " sp-c" : ""}`}>{reason && `Возвращена на исправление: ${reason}. `}{r.kind === "new" && !reason && "Заполнено типовым комплектом, количество можно поправить. "}Заполните и оформите заявку сами или оставьте магазину: {late ? "бланк у него уже закрыт, срок можно продлить." : "бланк у него открыт."}</div>;
 else if (r.status === S.new) note = <div className={`eq-note${late ? " sp-c" : ""}`}>{today > deadlineOf(r) ? `Магазин не оформил заявку, приём закрылся ${longDay(deadlineOf(r))}. Можно продлить срок — у магазина снова откроется бланк.`
  : `${reason ? `Заявка у магазина на исправлении: ${reason}.` : "Магазин ещё не оформил заявку."} Бланк открыт по ${longDay(deadlineOf(r))}.`}</div>;
 const quantityCells = (row: SupplyRow) => {
  const { line: l, item } = row;
  return <>
   <td className="r">{own ? <Quantity value={l.ordered} step={item.pack} label={`Заказано: ${item.name}`} onSave={v => save(row, v)} /> : <span className="num">{l.ordered}</span>} {item.unit}</td>
   <td className="r">{r.status === S.submitted ? <Quantity value={l.to_ship} warn={l.to_ship < l.ordered} label={`К отгрузке: ${item.name}`} onSave={v => save(row, v)} /> : <Shown value={r.status === S.new ? null : l.to_ship} before={l.ordered} />}</td>
   <td className="r">{r.status === S.picking ? <Quantity value={l.shipped ?? 0} warn={(l.shipped ?? 0) < l.to_ship} label={`Отгружено: ${item.name}`} onSave={v => save(row, v)} /> : <Shown value={r.status > S.picking ? l.shipped : null} before={l.to_ship} />}</td>
  </>;
 };

 return <Drawer title={<>{r.store} · заявка {number}</>} label={`Заявка ${number}`} busy={busy} onClose={onClose} head={<div tabIndex={-1} data-autofocus className="sp-way"><SupplyPath request={r} /></div>} footer={<>
  {own && <button type="button" className="eq-btn danger" disabled={busy} onClick={() => setAsking("delete")}>Удалить</button>}
  {(r.status === S.submitted || r.status === S.picking) && <button type="button" className="eq-btn" disabled={busy} onClick={() => setAsking("return")}>Вернуть в «Новая»</button>}
  {(r.status === S.picking || r.status === S.shipped) && <button type="button" className="eq-btn" disabled={busy} onClick={() => void run(() => backSupplyRequest(id), `${number} → ${supplyStatuses[r.status - 1]}`, true)}>{r.status === S.picking ? "Вернуть в «Оформлена»" : "Отменить отгрузку"}</button>}
  <span className="sp" />
  {r.status > S.new && <button type="button" className="eq-btn" onClick={() => void chain.current.then(ok => { if (ok) onPrint(id); })}><SupplyGlyph name="print" />Печать</button>}
  {own ? <><button type="button" className="eq-btn" disabled={busy} onClick={onClose}>Оставить магазину</button><button type="button" className="eq-btn pri" disabled={busy} onClick={submit}>Оформить</button></>
   : r.status === S.submitted ? <button type="button" className="eq-btn pri" disabled={busy} onClick={step}>Взять на комплектацию</button>
   : r.status === S.picking ? <button type="button" className="eq-btn pri" disabled={busy} onClick={step}><SupplyGlyph name="truck" />Отгрузить</button>
   : r.status === S.shipped ? <span className="dim small">Ждём приёмку в магазине</span> : <button type="button" className="eq-btn" onClick={onClose}>Закрыть</button>}
 </>}>
  <div className="sp-card">
   {error && <div className="eq-error" role="alert">{error}</div>}
   <div className="eq-kv">
    {r.kind ? <><span>Вне графика</span><span>{kindNames[r.kind]}, создана {shortDay(r.from)}</span><span>Заполнить до</span><span>{longDay(deadlineOf(r))}</span></>
     : <><span>Приём заявок</span><span>{dayRange(r.from, r.to)}{r.extended && `, продлён до ${shortDay(r.extended)}`}</span></>}
    <span>{r.deliver ? "Доставить до" : "Доставка"}</span><span>{r.deliver ? longDay(r.deliver) : nearest}{r.status > S.new && late && <> <span className="eq-chip c">опаздывает на {daysText(daysBetween(r.deliver, today))}</span></>}</span>
    {r.picked_at ? <><span>Собрана</span><span>{shortDay(r.picked_at)} в {r.picked_at.slice(11, 16)}, {r.picked_by}</span></> : r.status === S.picking && r.pick_done > 0 ? <><span>Сборка</span><span>собрано {r.pick_done} из {r.pick_total}</span></> : null}
    {r.comment && <><span>Комментарий магазина</span><span>{r.comment}</span></>}
   </div>
   {note}
   {r.status === S.new && (!own || late) && <Extension key={deadlineOf(r)} request={r} today={today} onSave={until => void run(() => extendSupplyRequest(id, until), `Магазин может оформить заявку до ${shortDay(until)}`, true)} />}
   {(r.status > S.new || own) && (rows.length ? <div className="eq-card eq-tw"><table className="eq-t sp-t"><thead><tr><th>Позиция</th><th className="r" title="Остаток в магазине, указан в бланке">Текущий остаток</th><th className="r">Заказано</th><th className="r">К отгрузке</th><th className="r">Отгружено</th><th className="r">Получено</th><th className="r">Отличие</th></tr></thead>
    <tbody>{byCategory(rows, setup, v => v.item).map(({ category, list: part }) => [<tr key={`c${category.id}`} className="sp-grp"><td colSpan={7}>{category.name}</td></tr>, ...part.map(row => <tr key={row.item.id}>
     <td className="nm"><b>{row.item.name}</b></td><td className="r"><Shown value={row.line.rest} /></td>{quantityCells(row)}
     <td className="r"><Shown value={row.line.received} before={row.line.shipped ?? 0} tone="sp-bad" /></td><td className="r num"><Difference row={row} /></td></tr>)])}</tbody></table></div>
    : <div className="eq-card eq-empty">Позиций пока нет. Добавьте их из списка ниже.</div>)}
   {editable && rest.length > 0 && <select className="eq-inp sp-add" aria-label="Добавить позицию" value="" onChange={e => { const item = Number(e.target.value); if (item) void run(() => setSupplyLine(id, item, 0, true)); }}>
    <option value="">{own ? "Добавить позицию…" : "Добавить позицию, которую магазин не указал…"}</option>
    {byCategory(rest, setup, i => i).map(({ category, list: part }) => <optgroup key={category.id} label={category.name}>{part.map(i => <option key={i.id} value={i.id}>{i.name}</option>)}</optgroup>)}</select>}
   <div className="eq-sec"><b className="sp-h">История</b><div className="sp-hist">{(r.history ?? []).toReversed().map((h, i) => <div key={i}><i>{shortDay(h.at)} {h.at.slice(11, 16)}</i>{h.text}<span>{h.author}</span></div>)}</div></div>
  </div>
  {asking === "return" && <ReturnDialog request={r} today={today} onClose={() => setAsking(null)} onReturn={async (text, until) => {
   if (await run(() => returnSupplyRequest(id, text, until), `${number} → ${supplyStatuses[S.new]}, магазин увидит причину`, true)) setAsking(null);
  }} />}
  {asking === "delete" && <SupplyDialog title="Удалить заявку?" busy={busy} onClose={() => setAsking(null)} footer={<><span className="sp" /><button type="button" className="eq-btn" disabled={busy} onClick={() => setAsking(null)}>Отмена</button>
   <button type="button" className="eq-btn danger" disabled={busy} onClick={async () => { if (await run(async () => { await deleteSupplyRequest(id); return null; }, `Заявка ${number} удалена`, true)) onClose(); }}>Удалить</button></>}><p className="full">{number}, {r.store}. Заявка исчезнет и у магазина.</p></SupplyDialog>}
 </Drawer>;
}

function Extension({ request, today, onSave }: { request: SupplyRequest; today: string; onSave: (until: string) => void }) {
 const deadline = deadlineOf(request);
 const [until, setUntil] = useState(deadline < today ? addDays(today, 1) : deadline);
 return <form className="eq-toolbar" onSubmit={e => { e.preventDefault(); onSave(until); }}><label className="sp-ext">Принимать заявку до<input type="date" className="eq-inp" required min={today} value={until} onChange={e => setUntil(e.target.value)} /></label>
  <button type="submit" className="eq-btn" disabled={!until || until < today}>Продлить</button></form>;
}

function ReturnDialog({ request: r, today, onClose, onReturn }: { request: SupplyRequest; today: string; onClose: () => void; onReturn: (reason: string, until: string) => Promise<void> }) {
 const [text, setText] = useState("");
 const [until, setUntil] = useState(deadlineOf(r) <= today ? addDays(today, 1) : deadlineOf(r));
 const [error, setError] = useState("");
 const [busy, setBusy] = useState(false);
 async function send() {
  const reason = text.trim().replace(/[.\s]+$/, "");
  if (!reason) return setError("Напишите магазину, что исправить");
  if (!until || until < today) return setError("Укажите дату не раньше сегодняшней");
  setBusy(true); setError("");
  await onReturn(reason, until);
  setBusy(false);
 }
 return <SupplyDialog title="Вернуть в «Новая»" error={error} busy={busy} onClose={onClose} onSubmit={() => void send()} footer={<><span className="sp" /><button type="button" className="eq-btn" disabled={busy} onClick={onClose}>Отмена</button><button type="submit" className="eq-btn pri" disabled={busy}>Вернуть</button></>}>
  <label className="full">Что исправить<textarea data-autofocus className="eq-inp" rows={3} maxLength={300} placeholder="Например, чековой ленты указано 60 вместо 6" value={text} onChange={e => setText(e.target.value)} /></label>
  <label>Исправить до<input type="date" className="eq-inp" min={today} value={until} onChange={e => setUntil(e.target.value)} /></label>
  <div className="eq-note full">У магазина снова откроется бланк, количество в нём сохранится. {(r.status === S.picking || r.fixed > 0) && "Ваши правки «К отгрузке» и «Отгружено» сбросятся. "}После исправления заявка придёт заново.</div>
 </SupplyDialog>;
}
