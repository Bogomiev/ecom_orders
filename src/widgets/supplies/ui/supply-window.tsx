"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { acceptSupply, editStoreSupply, saveSupplyDraft, sendSupplyDraft } from "@/entities/supply/api";
import {
 byCategory, canEdit, canFill, dayRange, deadlineOf, deliverText, draftLines, draftOf, kindNames, leaving, longDay, nearest, needRest, numberOf, positions, quantity, rowsOf, S, shortDay, topOf,
 type SupplyCatalog, type SupplyDraft, type SupplyItem, type SupplyRequest,
} from "@/entities/supply/model";
import { SupplyGlyph, SupplyIconView, SupplyPath, SupplyThumb } from "@/entities/supply/ui";
import { Dialog } from "@/shared/ui/dialog";
import "./supplies-store.css";

type Props = { request: SupplyRequest; catalog: SupplyCatalog; today: string; store: string; onChange: (r: SupplyRequest) => void; onReload: () => void; onClose: () => void };
type PartProps = Props & { say: (text: string) => void };
const DRAFT_MS = 700;

// The window of a request in the store: the form while it may be filled, the receipt of a shipped one, otherwise only to look.
export function SupplyWindow(props: Props) {
 const { request: r, today } = props;
 const [toast, setToast] = useState("");
 useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 3200); return () => clearTimeout(t); }, [toast]);
 const part = { ...props, say: setToast };
 return <>{canFill(r, today) ? <Fill {...part} /> : r.status === S.shipped ? <Receive {...part} /> : <Look {...part} />}{toast && <Toast text={toast} />}</>;
}
const Toast = ({ text }: { text: string }) => <div className="sup sw-toast" role="status">{text}</div>;

function Frame({ title, note, children, footer, onClose }: { title: string; note: string; children: ReactNode; footer: ReactNode; onClose: () => void }) {
 return <Dialog ariaLabel={title} className="sup sw" closeOnBackdrop={false} onClose={onClose}>
  <header className="sw-head"><span className="ico"><SupplyIconView icon="spray" /></span><div><h2>{title}</h2><small>{note}</small></div><button type="button" className="sw-x" aria-label="Закрыть" onClick={onClose}><SupplyGlyph name="close" /></button></header>
  {children}
  <footer className="sw-foot">{footer}</footer>
 </Dialog>;
}

// A quantity with the buttons under a finger; a typed one is taken when the field is left.
function Stepper({ value, top, step, label, onChange }: { value: number; top: number; step: number; label: string; onChange: (v: number, typed?: boolean) => void }) {
 const [text, setText] = useState<string | null>(null);
 return <span className="sw-step"><button type="button" aria-label={`Меньше: ${label}`} disabled={value <= 0} onClick={() => onChange(value - step)}>−</button>
  <input inputMode="numeric" aria-label={label} value={text ?? value} onFocus={e => e.currentTarget.select()} onChange={e => setText(e.target.value.replace(/\D/g, "").slice(0, 6))}
   onBlur={() => { if (text === null) return; setText(null); if (Number(text) !== value) onChange(Number(text), true); }} onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); }} />
  <button type="button" aria-label={`Больше: ${label}`} disabled={value >= top} onClick={() => onChange(value + step)}>+</button></span>;
}

/* ---------- the form ---------- */
function Fill({ request: r, catalog, store, say, onChange, onReload, onClose }: PartProps) {
 const [draft, setDraft] = useState<SupplyDraft>(() => draftOf(r));
 const [comment, setComment] = useState(r.comment);
 const [query, setQuery] = useState("");
 const [error, setError] = useState("");
 const [busy, setBusy] = useState(false);
 const body = useRef<HTMLDivElement>(null);
 const free = r.kind === "new", previous = r.previous;

 // The form is kept in RMS while it is filled: a little after the last change and when the window closes, one save after
 // another.
 const latest = useRef({ draft, comment, dirty: false });
 const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
 const saving = useRef<Promise<void>>(Promise.resolve());
 function flush() {
  clearTimeout(timer.current);
  saving.current = saving.current.then(async () => {
   if (!latest.current.dirty) return;
   latest.current.dirty = false;
   try { await saveSupplyDraft(r.id, store, draftLines(latest.current.draft), latest.current.comment); setError(""); }
   catch (e) { latest.current.dirty = true; setError((e as Error).message); }
  });
  return saving.current;
 }
 const flushNow = useRef(flush);
 useEffect(() => { flushNow.current = flush; });
 useEffect(() => {
  const hidden = () => { if (document.visibilityState === "hidden") void flushNow.current(); };
  document.addEventListener("visibilitychange", hidden);
  return () => { document.removeEventListener("visibilitychange", hidden); void flushNow.current(); };
 }, []);
 function keep(next: { draft?: SupplyDraft; comment?: string }) {
  latest.current = { ...latest.current, ...next, dirty: true };
  if (next.draft) setDraft(next.draft);
  if (next.comment !== undefined) setComment(next.comment);
  clearTimeout(timer.current);
  timer.current = setTimeout(() => void flushNow.current(), DRAFT_MS);
 }
 // From the last state, not from the one of the render: two quick clicks both count.
 const line = (id: number) => latest.current.draft[id] ?? { ordered: 0, rest: null };
 function order(i: SupplyItem, v: number, typed = false) {
  const ordered = quantity(i, v, free);
  keep({ draft: { ...latest.current.draft, [i.id]: { ...line(i.id), ordered } } });
  if (typed && ordered !== v) say(v > ordered ? `Не больше ${topOf(i, free)} ${i.unit} на заявку` : `Только кратно ${i.pack} ${i.unit} — поставили ${ordered}`);
 }
 const rest = (i: SupplyItem, text: string) => keep({ draft: { ...latest.current.draft, [i.id]: { ...line(i.id), rest: text === "" ? null : Number(text) } } });
 function repeat() {
  if (!previous) return;
  const next = { ...latest.current.draft };
  let gone = 0;
  for (const [key, n] of Object.entries(previous.items)) {
   const id = Number(key), item = catalog.items.find(i => i.id === id);
   if (!n || (next[id]?.ordered ?? 0) > 0) continue;
   if (item?.active) next[id] = { rest: next[id]?.rest ?? null, ordered: quantity(item, n) }; else gone++;
  }
  keep({ draft: next });
  say(`Заполнено по заявке К-${previous.id}${gone ? `, ${positions(gone)} больше нет в бланке` : ""}`);
 }
 const missing = needRest(draft, catalog, r.kind), marked = catalog.items.filter(i => (draft[i.id]?.ordered ?? 0) > 0).length;
 async function send() {
  if (missing.length) {
   setQuery("");
   say(`Укажите остаток: ${missing[0].name}${missing.length > 1 ? ` и ещё ${missing.length - 1}` : ""}`);
   // After the search is cleared, so the row is on the page.
   requestAnimationFrame(() => { const field = body.current?.querySelector<HTMLInputElement>(`[data-rest="${missing[0].id}"]`); field?.scrollIntoView({ block: "center" }); field?.focus({ preventScroll: true }); });
   return;
  }
  setBusy(true); clearTimeout(timer.current);
  await saving.current;
  try {
   const sent = await sendSupplyDraft(r.id, store, draftLines(latest.current.draft), latest.current.comment);
   latest.current.dirty = false;
   say(`Заявка ${numberOf(r)} оформлена и передана в центральный офис`);
   onChange(sent);
  } catch (e) { setError((e as Error).message); setBusy(false); if ((e as { status?: number }).status === 409) { latest.current.dirty = false; onReload(); } }
 }
 async function close() { await flush(); onClose(); }

 const q = query.trim().toLowerCase(), needed = new Set(missing.map(i => i.id));
 const shown = catalog.items.filter(i => (i.active || (draft[i.id]?.ordered ?? 0) > 0) && (!q || i.name.toLowerCase().includes(q)));
 return <Frame title="Заявка на канцелярию и хозтовары" note={`${numberOf(r)} · оформить до ${shortDay(deadlineOf(r))}, ${r.deliver ? `доставка до ${shortDay(r.deliver)}` : `привезут ${nearest}`}`} onClose={() => void close()} footer={<>
  <div>{marked ? <>Отмечено: {positions(marked)}<small>{error ? <span className="sw-bad">{error}</span> : missing.length ? <span className="sw-bad">Укажите остаток: {positions(missing.length)}</span> : "Черновик сохраняется сам"}</small></>
   : <>Укажите количество<small>{error ? <span className="sw-bad">{error}</span> : "Ненужные позиции оставьте с нулём"}</small></>}</div>
  <button type="button" className="sw-btn done" disabled={!marked || busy} onClick={() => void send()}>{busy ? "Оформляем…" : "Оформить заявку"}</button></>}>
  <div className="sw-find"><label><SupplyGlyph name="search" /><input type="search" placeholder="Найти позицию" aria-label="Найти позицию" autoComplete="off" value={query} onChange={e => setQuery(e.target.value)} /></label>
   {previous && <button type="button" className="sw-btn" onClick={repeat}>Как в прошлый раз</button>}</div>
  <div className="sw-body" ref={body}>
   {r.reason && <div className="sw-note w">Вернули на исправление: {r.reason}</div>}
   {!shown.length ? <p className="sw-empty">{q ? "Ничего не найдено" : "В бланке пока нет позиций: их добавляет центральный офис"}</p> : <>
    <div className={`sw-ln hd ${free ? "c3" : "c4"}`}><span /><span>Позиция</span><span className="r pv">{previous && "Прошлый раз"}</span>{!free && <span className="c">Остаток</span>}<span className="c">Заказать</span></div>
    {byCategory(shown, catalog, i => i).map(({ category, list }) => <section key={category.id}><h3 className="sw-cat">{category.name}</h3>
     {list.map(i => { const v = draft[i.id], n = v?.ordered ?? 0; return <div key={i.id} className={`sw-ln ${free ? "c3" : "c4"}${n ? " has" : ""}${needed.has(i.id) ? " need" : ""}`}>
      <SupplyThumb item={i} catalog={catalog} />
      <div className="nm">{i.name}<small>{[i.pack > 1 ? `кратно ${i.pack} ${i.unit}` : i.unit, i.max && !free ? `не больше ${i.max}` : "", i.note].filter(Boolean).join(" · ")}</small></div>
      <div className="pv r">{previous?.items[i.id] || ""}</div>
      {!free && <input className="rest" inputMode="numeric" data-rest={i.id} placeholder="—" aria-label={`Остаток: ${i.name}`} value={v?.rest ?? ""} onFocus={e => e.currentTarget.select()} onChange={e => rest(i, e.target.value.replace(/\D/g, "").slice(0, 5))} onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); }} />}
      <Stepper value={n} top={topOf(i, free)} step={i.pack} label={i.name} onChange={(next, typed) => order(i, next, typed)} />
     </div>; })}</section>)}</>}
   <label className="sw-cm">Комментарий к заявке<textarea maxLength={1000} placeholder="Если нужно что-то пояснить" value={comment} onChange={e => keep({ comment: e.target.value })} /></label>
  </div>
 </Frame>;
}

/* ---------- the receipt ---------- */
function Receive({ request: r, catalog, store, say, onChange, onReload, onClose }: PartProps) {
 const [lack, setLack] = useState<Record<number, number>>({});
 const [comment, setComment] = useState("");
 const [error, setError] = useState("");
 const [busy, setBusy] = useState(false);
 const rows = rowsOf(r.lines, catalog).filter(({ line }) => leaving(line) > 0), short = Object.entries(lack).filter(([, n]) => n > 0);
 async function accept() {
  setBusy(true); setError("");
  try {
   const v = await acceptSupply(r.id, store, Object.fromEntries(short), comment.trim());
   say(short.length ? `Заявка ${numberOf(r)} принята, недостача передана в офис` : `Заявка ${numberOf(r)} принята полностью`);
   onChange(v);
  } catch (e) { setError((e as Error).message); setBusy(false); if ((e as { status?: number }).status === 409) onReload(); }
 }
 return <Frame title={`Приёмка по заявке ${numberOf(r)}`} note="Отметьте, чего не хватает. Если всё на месте — сразу подтвердите" onClose={() => { if (!busy) onClose(); }} footer={<>
  <div>{error ? <span className="sw-bad">{error}</span> : short.length ? <><span className="sw-bad">Недостача: {positions(short.length)}</span><small>Офис увидит её в заявке</small></> : "Недостачи нет"}</div>
  <button type="button" className="sw-btn done" disabled={busy} onClick={() => void accept()}>{short.length ? "Принять с недостачей" : "Всё получено"}</button></>}>
  <div className="sw-way"><SupplyPath request={r} /></div>
  <div className="sw-body"><div className="sw-ln hd c3"><span /><span>Позиция</span><span className="r pv">Отгружено</span><span className="c">Не хватает</span></div>
   {rows.map(({ item: i, line }) => { const sent = leaving(line), n = lack[i.id] ?? 0; return <div key={i.id} className={`sw-ln c3${n ? " lack" : ""}`}><SupplyThumb item={i} catalog={catalog} />
    <div className="nm">{i.name}<small className={n ? "" : "mob"}>{n ? `получено ${sent - n} из ${sent} ${i.unit}` : `отгружено ${sent} ${i.unit}`}</small></div><div className="pv r"><b>{sent}</b> {i.unit}</div>
    <Stepper value={n} top={sent} step={1} label={`Не хватает: ${i.name}`} onChange={(v, typed) => { const next = Math.min(sent, Math.max(0, v)); setLack(l => ({ ...l, [i.id]: next })); if (typed && next !== v) say(`Отгружено только ${sent} ${i.unit}`); }} /></div>; })}
   <label className="sw-cm">Комментарий к приёмке<textarea maxLength={1000} placeholder="Например, коробка вскрыта" value={comment} onChange={e => setComment(e.target.value)} /></label></div>
 </Frame>;
}

/* ---------- only to look ---------- */
function Look({ request: r, catalog, store, today, say, onChange, onReload, onClose }: PartProps) {
 const [busy, setBusy] = useState(false);
 const rows = rowsOf(r.lines, catalog).filter(({ line: l }) => l.ordered > 0 || leaving(l) > 0);
 const sent = r.status >= S.picking, got = r.status === S.received, editable = canEdit(r, today), columns = got ? "v3" : sent ? "v2" : "v1";
 async function edit() {
  setBusy(true);
  // Asked again after it: the form needs the last request for «Как в прошлый раз».
  try { onChange(await editStoreSupply(r.id, store)); say("После правки снова нажмите «Оформить заявку»"); } catch (e) { say((e as Error).message); setBusy(false); }
  onReload();
 }
 const state = r.status === S.submitted ? editable ? `Можно изменить до ${shortDay(deadlineOf(r))}` : "Заявка в центральном офисе" : r.status === S.picking ? r.deliver ? deliverText(r, "Доставка до") : `Привезут ${nearest}` : got ? r.short ? `Недостача: ${positions(r.short)}` : "Получена полностью" : "";
 return <Frame title={`Заявка ${numberOf(r)}`} note={`Канцелярия и хозтовары · ${r.kind ? kindNames[r.kind] : `приём ${dayRange(r.from, r.to)}`}`} onClose={onClose} footer={<><div>{state}</div>
  {editable && <button type="button" className="sw-btn" disabled={busy} onClick={() => void edit()}>Изменить заявку</button>}<button type="button" className="sw-btn" onClick={onClose}>Закрыть</button></>}>
  <div className="sw-way"><SupplyPath request={r} /></div>
  <div className="sw-body">{r.status === S.new ? <p className="sw-empty">Приём заявок закрылся {longDay(deadlineOf(r))}, бланк не заполнен.<br />Если заявка нужна, попросите центральный офис продлить срок.</p> : <>
   <div className={`sw-ln hd ${columns}`}><span /><span>Позиция</span><span className="r">Заказали</span>{sent && <span className="r">{r.status === S.picking ? "Соберут" : "Отгружено"}</span>}{got && <span className="r">Получено</span>}</div>
   {rows.map(({ item: i, line: l }) => { const n = leaving(l), received = l.received ?? 0; return <div key={i.id} className={`sw-ln ${columns}${got && received < n ? " lack" : ""}`}><SupplyThumb item={i} catalog={catalog} />
    <div className="nm">{i.name}{l.rest !== null && <small>остаток был {l.rest} {i.unit}</small>}</div><div className="r"><b>{l.ordered}</b> {i.unit}</div>
    {sent && <div className={`r${n < l.ordered ? " sw-wrn" : ""}`}><b>{n}</b></div>}{got && <div className={`r${received < n ? " sw-bad" : ""}`}><b>{received}</b></div>}</div>; })}
   {r.comment && <div className="sw-note">Комментарий магазина: {r.comment}</div>}</>}</div>
 </Frame>;
}
