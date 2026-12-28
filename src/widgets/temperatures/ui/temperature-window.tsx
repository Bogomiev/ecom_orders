"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { formatRange } from "@/entities/equipment-type/model";
import { progressText } from "@/entities/equipment-request/model";
import { useCurrentSeller } from "@/entities/seller";
import { saveTemperatures } from "@/entities/temperature/api";
import { clock, nextControl, problemBefore, roomState, rowState, scannedUnit, sendsRequest, typedDraft, type Problem, type RowState, type TemperatureStoreView, type TemperatureUnit, type Typed } from "@/entities/temperature/model";
import { Dialog } from "@/shared/ui/dialog";
import { LoadingDots } from "@/shared/ui/loading-dots";
import type { Opened } from "./temperature-tasks";
import { Glyph, UnitBadge, unitTitle } from "./temperature-ui";

const ROOM = 0;
const emptyRoom: Typed = { raw: "", minus: false, off: false, told: false };

// The check of a store: the slot with all its cooled units and the room, or the control of one unit. A slot handed in is shown
// as it is and may be corrected till its deadline. A control may ask for a request (any temperature out of the mode will do),
// onBack returns to the choice of the unit. The label of a unit may be scanned: its field takes the focus.
export function TemperatureWindow({ opened, view, onBack, onClose, onSaved }: { opened: Opened; view: TemperatureStoreView; onBack?: () => void; onClose: () => void; onSaved: (v: TemperatureStoreView, message: string) => void }) {
 const seller = useCurrentSeller(), asked = "unit" in opened && opened.ask === true, works = "unit" in opened && opened.works === true;
 const name = "slot" in opened ? opened.slot : null, slot = name && view.store[name], done = Boolean(slot?.at);
 // The journal is loaded again every minute: the window keeps the units it was opened with, so the typed stays in place.
 const [units] = useState<TemperatureUnit[]>(() => {
  const place = (u: TemperatureUnit) => view.types.findIndex(t => t.id === u.type_id);
  return "unit" in opened ? view.units.filter(u => u.id === opened.unit) : [...view.units].sort((a, b) => place(a) - place(b) || a.no - b.no);
 });
 const reading = (u: TemperatureUnit) => name && done ? u.readings.find(r => r.slot === name) : undefined;
 const [typed, setTyped] = useState<Record<number, Typed>>(() => Object.fromEntries([...units.map(u => [u.id, { ...typedDraft(u, reading(u)), ...(works ? { off: false } : {}) }]),
  [ROOM, slot && slot.room !== null ? { ...emptyRoom, raw: String(Math.abs(slot.room)).replace(".", ","), minus: slot.room < 0 } : emptyRoom]]));
 const [editing, setEditing] = useState(!done);
 const [scan, setScan] = useState("");
 const [comment, setComment] = useState("");
 const [scanError, setScanError] = useState("");
 const [busy, setBusy] = useState(false);
 const [error, setError] = useState("");
 const body = useRef<HTMLDivElement>(null);

 const before = (u: TemperatureUnit) => name && done ? problemBefore(u, name, view.today) : u.problem;
 const rows = units.map(u => ({ u, was: before(u), state: rowState(u, typed[u.id], before(u), asked || Boolean(u.request)) })), room = roomState(typed[ROOM]);
 const filled = rows.filter(r => r.state.state !== null).length + (name && room.ready ? 1 : 0), total = rows.length + (name ? 1 : 0);
 // A unit that still does not work adds nothing to a control.
 const nothing = !name && rows.every(r => stillOff(r.was) && r.state.state === "off" && (r.u.request || !asked));
 const asks = (u: TemperatureUnit, state: RowState) => asked && !u.request && state.state !== null && state.state !== "ok";
 const ready = filled === total && rows.every(r => r.state.ready) && !nothing;
 const problem = rows.some(r => r.state.bad) || room.bad ? "Проверьте выделенное число" : filled === total && rows.some(r => r.state.tell && !r.state.ready) ? "Отметьте, что сообщили управляющему" : name ? `Заполнено ${filled} из ${total}` : "";
 const patch = (id: number, v: Partial<Typed>) => setTyped(all => ({ ...all, [id]: { ...all[id], ...v } }));
 const focus = (id: number) => { const field = body.current?.querySelector<HTMLInputElement>(`[data-field="${id}"]`); field?.focus(); field?.select(); field?.scrollIntoView({ block: "nearest" }); };
 function find(code: string) {
  const id = scannedUnit(code), unit = units.find(u => u.id === id);
  setScan("");
  setScanError(unit ? "" : `Оборудования с кодом «${code.trim()}» в этом замере нет`);
  if (unit) focus(unit.id);
 }
 // Enter goes to the next empty field; a label scanned into a field goes to its unit.
 function enter(e: KeyboardEvent<HTMLInputElement>, id: number) {
  if (e.key !== "Enter") return;
  e.preventDefault();
  const code = /^(.*?)((?:EQ|УЙ)-?\d+)$/i.exec(typed[id].raw);
  if (code) { patch(id, { raw: code[1] }); find(code[2]); return; }
  const order = [...units.map(u => u.id), ROOM], from = order.indexOf(id);
  const next = [...order.slice(from + 1), ...order.slice(0, from)].find(v => !typed[v].off && !typed[v].raw.trim() && (v !== ROOM || name));
  if (next !== undefined) focus(next); else body.current?.parentElement?.querySelector<HTMLButtonElement>("[data-save]")?.focus();
 }
 async function save() {
  if (!ready || !seller || busy) return;
  setBusy(true); setError("");
  try {
   const next = await saveTemperatures({ store_id: view.store.id, slot: name ?? "control", fix: done, employee: seller.name, room: name ? room.value : null,
    readings: rows.map(({ u, state }) => ({ unit_id: u.id, value: state.value, off: state.state === "off", reported: typed[u.id].told, request: asks(u, state), comment: asks(u, state) ? comment.trim() : "" })) });
   const restart = rows.some(r => r.state.state === "crit" && !r.u.request && !r.was?.restarted);
   const numbers = units.flatMap(u => { const now = next.units.find(v => v.id === u.id)?.request; return !u.request === !now ? [] : [`Заявка № ${(now ?? u.request)!.number} ${now ? "создана" : "закрыта"}`]; });
   const text = [...numbers, ...(restart ? [`Перезапустите оборудование, контрольный замер ${nextControl(next.now, view.store.closes)}`] : [])].join(". ");
   onSaved(next, text ? `${numbers.length ? "" : "Записано. "}${text}` : name ? done ? "Замер исправлен" : "Замер сдан" : "Замер записан");
  } catch (e) { setError((e as Error).message); setBusy(false); }
 }

 const title = name === "morning" ? "Утренний замер" : name === "evening" ? "Вечерний замер" : asked ? "Новая заявка" : works ? "Оборудование заработало" : stillOff(rows[0]?.was) ? "Оборудование не работает" : "Контроль температуры";
 const open = "unit" in opened ? units[0]?.request : null;
 const note = !slot ? asked ? "Несоответствие температуры" : open ? `Заявка № ${open.number}` : "Время контроля — каждые 30 минут, пока температура не в норме" : done ? `${slot.employee}, ${clock(slot.at)}${slot.fixed_at ? `, исправлено в ${clock(slot.fixed_at)}` : ""}`
  : clock(view.now) > slot.due ? `Срок был до ${slot.due}, замер будет с опозданием` : `Сдать до ${slot.due}`;
 const first = units.find(u => !typed[u.id].off)?.id ?? ROOM;
 const field = (id: number, label: string, bad: boolean) => { const t = typed[id]; return editing
  ? <span className={`tt-in${t.off ? " off" : ""}${bad ? " bad" : ""}`}><button type="button" disabled={t.off || busy} title="Сменить знак" aria-label={`Знак: ${t.minus ? "минус" : "плюс"}. Сменить`} onClick={() => { patch(id, { minus: !t.minus }); focus(id); }}>{t.minus ? "−" : "+"}</button>
   <input data-field={id} data-autofocus={id === first ? "" : undefined} inputMode="decimal" autoComplete="off" aria-label={label} aria-invalid={bad} value={t.raw} disabled={t.off || busy} onChange={e => patch(id, { raw: e.target.value })} onKeyDown={e => enter(e, id)} /><i>°C</i></span>
  : <b className="tt-ro">{t.off || !t.raw ? "—" : `${t.minus && t.raw !== "0" ? "−" : ""}${t.raw} °C`}</b>; };

 return <Dialog ariaLabelledBy="tt-title" onClose={() => { if (!busy) onClose(); }} closeOnBackdrop={!editing} className={`tt tt-win${name ? "" : " small"}`}>
  <header className="tt-head">{onBack && <button type="button" className="tt-x" aria-label="Выбрать другое оборудование" disabled={busy} onClick={onBack}><Glyph name="back" /></button>}<span className="ico"><Glyph name={name === "morning" ? "sun" : name === "evening" ? "moon" : "thermometer"} /></span><div><h2 id="tt-title">{title}</h2><small>{note}</small></div>
   <button type="button" className="tt-x" aria-label="Закрыть" disabled={busy} onClick={onClose}>×</button></header>
  {name && editing && <div className="tt-scan"><Glyph name="scan" /><input placeholder="Сканируйте QR на ярлыке" aria-label="Код с ярлыка" autoComplete="off" value={scan} onChange={e => { setScan(e.target.value); setScanError(""); }} onKeyDown={e => { if (e.key === "Enter" && scan.trim()) { e.preventDefault(); find(scan); } }} />{scanError && <span role="alert">{scanError}</span>}</div>}
  <div className="tt-body" ref={body}>
   {rows.map(({ u, was, state }) => { const t = typed[u.id], title = unitTitle(u, view); return <div key={u.id} className={`tt-row${state.tone === "c" ? " bad" : ""}`}>
    <UnitBadge unit={u} view={view} />
    <span className="nm"><b>{title}</b><small>{u.place && `${u.place} · `}норма {formatRange(u.mode)}</small></span>
    {field(u.id, `${title} ${u.no}, температура`, state.bad)}
    <span className={`st ${state.tone}`}>{state.text}</span>
    {editing && <button type="button" className={`tt-off${t.off ? stillOff(was) ? " go" : " on" : ""}`} aria-pressed={stillOff(was) ? undefined : t.off} disabled={busy} onClick={() => { patch(u.id, { off: !t.off, told: false }); if (t.off) requestAnimationFrame(() => focus(u.id)); }}>{t.off && stillOff(was) ? "Заработало" : "Не работает"}</button>}
    {editing && <Advice unit={u} state={state} was={was} asked={asked} now={view.now} control={nextControl(view.now, view.store.closes)} told={t.told} onTold={v => patch(u.id, { told: v })} />}
   </div>; })}
   {asked && rows.some(r => asks(r.u, r.state)) && <label className="tt-note">Комментарий для мастера, если нужен<textarea rows={2} maxLength={500} value={comment} disabled={busy} onChange={e => setComment(e.target.value)} /></label>}
   {name && <div className="tt-row"><span className="room"><Glyph name="store" /></span><span className="nm"><b>Температура помещения</b><small>торговый зал</small></span>{field(ROOM, "Температура помещения", room.bad)}<span className={`st${room.bad ? " c" : ""}`}>{room.bad && "проверьте число"}</span></div>}
  </div>
  {error && <p role="alert" className="tt-err">{error}</p>}
  <footer className="tt-foot">{editing
   ? <><span>{!seller ? "Выберите сотрудника вверху страницы: его имя попадёт в журнал" : problem}</span><button type="button" data-save className="pri" disabled={!ready || !seller || busy} onClick={() => void save()}>{busy ? <LoadingDots /> : name && !done ? "Сдать замер" : rows.some(r => asks(r.u, r.state)) ? "Создать заявку" : "Записать"}</button></>
   : <><span />{slot?.fix && <button type="button" onClick={() => setEditing(true)}>Исправить</button>}<button type="button" onClick={onClose}>Закрыть</button></>}</footer>
 </Dialog>;
}

// Does not work and has not been repaired yet: the store may only say that it works again.
const stillOff = (was: Problem | null | undefined) => Boolean(was?.off && !was.repaired);

// What the store does with a unit out of its mode: a restart, the next control; what is with its request.
type AdviceProps = { unit: TemperatureUnit; state: RowState; was: Problem | null; asked: boolean; now: string; control: string; told: boolean; onTold: (v: boolean) => void };
function Advice({ unit, state, was, asked, now, control, told, onTold }: AdviceProps) {
 const open = unit.request, next = <>Контрольный замер — {control}.</>, sends = sendsRequest(was, state.state, open !== null);
 const known = open && `${progressText(open, now)} `;
 if (state.state === "off") return <div className="adv">{known || "Заявка уйдёт в техслужбу вместе с замером. "}{stillOff(was) ? "Если включилось, нажмите «Заработало» и введите температуру." : "Контрольные замеры не нужны."}</div>;
 if (state.state === "ok") return open || asked ? <div className="adv">Температура в норме. {open ? "Заявка закроется." : "Заявка не нужна, замер сохранится в журнале."}</div> : null;
 if (state.state === "warn" || state.state === "crit" && open) return <div className="adv">{known}{next}</div>;
 if (state.state !== "crit") return null;
 if (sends) return <div className="adv"><b>Перезапуск не помог.</b> Заявка уйдёт в техслужбу вместе с замером. {state.tell && "Сообщите территориальному управляющему. "}{next}
  {state.tell && <label><input type="checkbox" checked={told} onChange={e => onTold(e.target.checked)} /> Управляющему сообщили</label>}</div>;
 return <div className="adv"><b>Выключите оборудование из розетки и включите снова.</b> {next}{asked && " Если температура вернётся к норме, заявка закроется."}</div>;
}
