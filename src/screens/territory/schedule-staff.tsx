"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { badgeSvg, badgeWidth, badgeHeight } from "@/entities/executor/badge";
import { storeTitle } from "@/entities/executor/model";
import { callLink } from "@/entities/equipment-request/model";
import { addStaff, loadSchedule, saveStaff } from "@/entities/schedule/api";
import { staffCss, staffHtml, staffText } from "@/entities/schedule/forms";
import {
 absenceNames, applyShifts, change, crewOf, dayLabel, dayNo, daysOf, factOf, factText, indexOf, left, monthEnd, onDuty, palette, planOf, postOf, ruleNames, shiftOf, shiftText, staffError, weekdayNo, weekdaysShort,
 type Absence, type Index, type Plan, type Rule, type Schedule, type ScheduleStaff, type ScheduleStore, type Shift, type StaffInput,
} from "@/entities/schedule/model";
import { shiftDay } from "@/entities/temperature/model";
import { printHtml } from "@/shared/lib/print-html";
import { Dialog } from "@/shared/ui/dialog";
import { Drawer } from "../equipment/drawer";
import { MonthNav } from "./schedules";

type Brush = "view" | "work" | "off" | "move" | Exclude<Absence, "">;
const brushes: [Brush, string][] = [["view", "Смотреть"], ["work", "Выход"], ["off", "Выходной"], ["move", "Другой магазин"], ["vacation", "Отпуск"], ["sick", "Больничный"], ["trip", "Командировка"]];

// The card of a seller: the month with the plan, the absences and what happened, the marking of the days, the rule of the schedule.
export function StaffCard({ id, month: first, version, narrow, onClose, onSave, onReload, onToast }: { id: number; month: string; version: number; narrow: boolean; onClose: () => void; onSave: (list: Shift[]) => void; onReload: () => void; onToast: (v: string) => void }) {
 const [month, setMonth] = useState(first), [data, setData] = useState<Schedule | null>(null), [error, setError] = useState("");
 const [brush, setBrush] = useState<Brush>("view"), [day, setDay] = useState(""), [toPick, setTo] = useState(""), [editing, setEditing] = useState(false), [badge, setBadge] = useState(false);
 const from = `${month}-01`, to = monthEnd(month);
 useEffect(() => {
  let active = true;
  loadSchedule(from, to).then(v => { if (active) { setData(v); setError(""); } }, (e: Error) => { if (active) setError(e.message); });
  return () => { active = false; };
 }, [from, to, version]);
 const ix = useMemo(() => data && indexOf(data), [data]), p = ix?.people.get(id);
 if (!ix || !p) return <Drawer label="Сотрудник" title="Сотрудник" onClose={onClose}>{error ? <p role="alert" className="eq-error">{error}</p> : <p role="status" className="eq-empty">{ix ? "Сотрудника нет в графике этого месяца." : "Загрузка…"}</p>}</Drawer>;
 const stale = ix.data.from !== from, days = daysOf(ix.data.from, ix.data.to), color = crewOf(ix, p.store_id, days).find(c => c.p.id === id)?.color ?? palette[0], name = (s: string) => ix.stores.get(s)?.name ?? "закрытый магазин";
 const others = ix.data.stores.filter(s => s.id !== p.store_id), target = toPick || others[0]?.id || "";
 const plans = days.map(d => ({ d, plan: planOf(ix, p, d), f: factOf(ix, p, d) })), count = (f: (v: typeof plans[number]) => boolean) => plans.filter(f).length;
 const late = count(v => v.f?.k === "late"), no = count(v => v.f?.k === "no"), absent = (Object.keys(absenceNames) as Exclude<Absence, "">[]).map(a => [absenceNames[a][0].toLowerCase(), count(v => v.plan.absence === a)] as const).filter(([, n]) => n);
 const used = [...new Set(plans.map(v => v.plan.at).filter(Boolean))];
 function mark(d: string) {
  if (brush === "view") { setDay(day === d ? "" : d); return; }
  if (stale || !ix || !p || left(p, d)) return;
  const want: Plan = brush === "work" ? { at: p.store_id, absence: "" } : brush === "off" ? { at: "", absence: "" } : brush === "move" ? { at: target, absence: "" } : { at: "", absence: brush };
  const now = planOf(ix, p, d);
  if (now.at === want.at && now.absence === want.absence) return;
  const list = [change(ix, p, d, want)];
  setData(v => v && applyShifts(v, list)); onSave(list);
  if (now.at === p.store_id && want.at !== p.store_id && !onDuty(ix, p.store_id, d, crewOf(ix, p.store_id, days)).some(c => c.p.id !== p.id)) onToast(`${dayLabel(d)}: в «${name(p.store_id)}» в этот день никого не останется`);
 }
 async function copy() { try { await navigator.clipboard.writeText(staffText(ix!, p!, month)); onToast("График скопирован — вставьте в письмо или мессенджер"); } catch { onToast("Не удалось скопировать: браузер не дал доступ к буферу"); } }
 const shown = day ? plans.find(v => v.d === day) : undefined;
 return <><Drawer label={p.name} title={<span className="ed-t"><i style={{ background: color }} />{p.name}</span>} onClose={onClose} head={<div className="ed-sub"><span>{postOf(p)} · {name(p.store_id)}{p.shift_from ? ` · смена ${p.shift_from}–${p.shift_to}` : ""}</span>{p.phone && <a className="rq-link" href={callLink(p.phone)}>{p.phone}</a>}</div>}>
  <div className="ed-body" aria-busy={stale}>
   {error && <p role="alert" className="eq-error">{error}</p>}
   <div className="ed-out">{narrow ? <button type="button" className="eq-btn pri" onClick={() => setBadge(true)}>Поделиться бейджем</button> : <><button type="button" className="eq-btn" disabled={stale} onClick={() => printHtml(staffHtml(ix, p, month), staffCss, `График: ${p.name}`)}>Печать</button><button type="button" className="eq-btn" disabled={stale} onClick={() => void copy()}>Копировать</button><button type="button" className="eq-btn" onClick={() => setBadge(true)}>Бейдж</button></>}</div>
   <MonthNav month={month} onMonth={m => { setMonth(m); setDay(""); }} />
   <div className="ed-st"><div><b className="num">{count(v => v.plan.at !== "")}</b><small>смен по графику</small></div><div><b className="num">{count(v => v.f?.k === "ok" || v.f?.k === "late" || v.f?.k === "extra")}</b><small>отработано</small></div><div className={late ? "w" : ""}><b className="num">{late}</b><small>опозданий</small></div><div className={no ? "c" : ""}><b className="num">{no}</b><small>невыходов</small></div></div>
   {used.length > 1 && <div className="ed-stores">Магазины в этом месяце: {used.map(s => <span key={s} className="eq-chip">{name(s)} · {count(v => v.plan.at === s)}</span>)}</div>}
   <div className="ed-br"><span className="dim small">Отметить в календаре</span><div className="eq-chips">{brushes.map(([k, l]) => <button key={k} type="button" className={`ed-b b-${k}${brush === k ? " on" : ""}`} aria-pressed={brush === k} onClick={() => { setBrush(k); setDay(""); }}>{l}</button>)}</div>
    {brush === "move" && <select className="eq-inp" aria-label="В какой магазин" value={target} onChange={e => setTo(e.target.value)}>{others.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select>}</div>
   <div className={`eq-card ed-cal${brush === "view" ? "" : " paint"}`}><div className="cal7">{weekdaysShort.map(w => <span key={w} className="dw">{w}</span>)}{Array.from({ length: weekdayNo(days[0]) }, (_, i) => <span key={i} />)}
    {plans.map(({ d, plan, f }) => { const say = `${dayLabel(d)}: ${plan.absence ? absenceNames[plan.absence][0].toLowerCase() : plan.at ? `выход ${shiftText(shiftOf(ix, p, d, plan.at))}${plan.at !== p.store_id ? ` в «${name(plan.at)}»` : ""}` : "выходной"}${f ? ` · ${factText(f)}` : ""}`;
     return <button key={d} type="button" className={`ed${plan.absence ? ` ${plan.absence}` : f?.k === "no" ? " no" : plan.at ? " on" : f?.k === "extra" ? " extra" : ""}${plan.at && plan.at !== p.store_id ? " away" : ""}${d < ix.today ? " past" : ""}${d === ix.today ? " td" : ""}${d === day ? " sel" : ""}`} style={plan.at && f?.k !== "no" ? { background: color } : undefined} title={say} aria-label={say} onClick={() => mark(d)}><b>{dayNo(d)}</b>
      {plan.absence ? <i className="ab">{absenceNames[plan.absence][1]}</i> : f?.k === "no" ? <i className="fx">✕</i> : f?.k === "late" ? <i className="lt">+{f.min}</i> : f?.k === "ok" || f?.k === "extra" ? <i className="ok">✓</i> : null}{plan.at && plan.at !== p.store_id && <i className="st">{storeTitle(name(plan.at)).slice(0, 4)}</i>}</button>; })}</div>
    <div className="ed-leg"><span><i style={{ background: color }} />выход</span><span><i style={{ background: color }}>Нор</i>в другом магазине</span><span><i className="g">✓</i>отмечен</span><span><i className="lt">+N</i>опоздание, мин</span><span><i className="no">✕</i>невыход</span><span><i className="vacation">О</i>отпуск</span><span><i className="sick">Б</i>больничный</span><span><i className="trip">К</i>командировка</span></div>
    {absent.length > 0 && <p className="ed-abs">Отсутствия в месяце: {absent.map(([l, n]) => `${l} ${n} дн.`).join(" · ")}</p>}</div>
   {shown && <div className="eq-card ed-day"><b>{dayLabel(shown.d)}</b><div className="eq-kv"><span>По графику</span><span>{shown.plan.absence ? absenceNames[shown.plan.absence][0].toLowerCase() : shown.plan.at ? `выход ${shiftText(shiftOf(ix, p, shown.d, shown.plan.at))}` : "выходной"}</span>{shown.plan.at && <><span>Магазин</span><span>{name(shown.plan.at)}{shown.plan.at !== p.store_id ? " (не свой)" : ""}</span></>}{shown.f ? <><span>Факт</span><span className={shown.f.k === "no" ? "c" : shown.f.k === "late" ? "w" : ""}>{factText(shown.f)}{shown.f.mark?.out && !shown.f.mark.auto ? `, уход ${shown.f.mark.out}` : ""}</span></> : shown.plan.at && <><span>Факт</span><span className="dim">появится после смены</span></>}</div></div>}
   <div className="eq-card ed-rule"><div><b>График: {ruleNames[p.rule].toLowerCase()}</b><small className="dim">{p.rule !== "man" && p.rule_from ? `с ${dayLabel(p.rule_from)}, ` : ""}{p.shift_from ? `смена ${p.shift_from}–${p.shift_to}` : "смена по часам магазина"}</small></div><button type="button" className="eq-btn" onClick={() => setEditing(true)}>Изменить</button></div>
  </div></Drawer>
  {editing && <EditRule person={p} today={ix.today} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); onReload(); onToast("График сотрудника изменён"); }} />}
  {badge && <Badge ix={ix} person={p} name={name} onClose={() => setBadge(false)} onToast={onToast} />}</>;
}

function StaffFields({ value: v, busy, onChange }: { value: StaffInput; busy: boolean; onChange: (v: StaffInput) => void }) {
 return <><div className="ne2"><label className="rq-f"><span className="rq-lbl">Должность</span><input className="eq-inp" maxLength={100} list="sc-posts" placeholder="Продавец" autoComplete="off" value={v.post} disabled={busy} onChange={e => onChange({ ...v, post: e.target.value })} /><datalist id="sc-posts">{["Продавец", "Старший продавец", "Стажёр", "Администратор", "Директор магазина"].map(p => <option key={p} value={p} />)}</datalist></label>
   <label className="rq-f"><span className="rq-lbl">Телефон</span><input className="eq-inp" type="tel" maxLength={40} autoComplete="off" value={v.phone} disabled={busy} onChange={e => onChange({ ...v, phone: e.target.value })} /></label></div>
  <div className="ne2"><label className="rq-f"><span className="rq-lbl">График</span><select className="eq-inp" value={v.rule} disabled={busy} onChange={e => onChange({ ...v, rule: e.target.value as Rule })}>{(Object.keys(ruleNames) as Rule[]).map(r => <option key={r} value={r}>{ruleNames[r]}</option>)}</select></label>
   {v.rule !== "man" && <label className="rq-f"><span className="rq-lbl">Первая смена</span><input className="eq-inp" type="date" value={v.rule_from} disabled={busy} onChange={e => onChange({ ...v, rule_from: e.target.value })} /></label>}</div>
  <div className="ne2"><label className="rq-f"><span className="rq-lbl">Начало смены</span><input className="eq-inp" type="time" value={v.shift_from} disabled={busy} onChange={e => onChange({ ...v, shift_from: e.target.value })} /></label><label className="rq-f"><span className="rq-lbl">Конец смены</span><input className="eq-inp" type="time" value={v.shift_to} disabled={busy} onChange={e => onChange({ ...v, shift_to: e.target.value })} /></label></div>
  <span className="dim small">Без времени смена идёт по часам магазина.</span></>;
}
function Form({ title, value, isNew, yes, onClose, onSubmit, children }: { title: string; value: StaffInput; isNew: boolean; yes: string; onClose: () => void; onSubmit: () => Promise<void>; children: (busy: boolean) => React.ReactNode }) {
 const [busy, setBusy] = useState(false), [error, setError] = useState("");
 async function submit(e: FormEvent) {
  e.preventDefault();
  const wrong = staffError(value, isNew);
  if (wrong || busy) { setError(wrong); return; }
  setBusy(true); setError("");
  try { await onSubmit(); } catch (e) { setError((e as Error).message); setBusy(false); }
 }
 return <Dialog ariaLabel={title} className="eq-app eq-dlg" onClose={() => { if (!busy) onClose(); }}><form className="ne" onSubmit={e => void submit(e)}><h3>{title}</h3>{children(busy)}{error && <p role="alert" className="ne-err">{error}</p>}<div className="ne-row"><button type="button" className="eq-btn" disabled={busy} onClick={onClose}>Отмена</button><button type="submit" className="eq-btn pri" disabled={busy}>{yes}</button></div></form></Dialog>;
}
function EditRule({ person: p, today, onClose, onSaved }: { person: ScheduleStaff; today: string; onClose: () => void; onSaved: () => void }) {
 const [v, setV] = useState<StaffInput>({ name: p.name, store_id: p.store_id, post: p.post, phone: p.phone, rule: p.rule, rule_from: p.rule_from || today, shift_from: p.shift_from, shift_to: p.shift_to });
 return <Form title={`График: ${p.name}`} value={v} isNew={false} yes="Сохранить" onClose={onClose} onSubmit={async () => { await saveStaff(p.id, { ...v, post: v.post.trim(), phone: v.phone.trim() }); onSaved(); }}>{busy => <><StaffFields value={v} busy={busy} onChange={setV} /><span className="dim small">Прошедшие дни останутся как были. Дни, отмеченные вручную, правило не меняет.</span></>}</Form>;
}
export function NewStaff({ stores, store, today, onClose, onAdded }: { stores: ScheduleStore[]; store: string; today: string; onClose: () => void; onAdded: (id: number, name: string) => void }) {
 const [v, setV] = useState<StaffInput>({ name: "", store_id: store, post: "", phone: "", rule: "c", rule_from: shiftDay(today, 1), shift_from: "", shift_to: "" });
 return <Form title="Новый сотрудник" value={v} isNew yes="Добавить" onClose={onClose} onSubmit={async () => { const name = v.name.trim().replace(/\s+/g, " "), { id } = await addStaff({ ...v, name, post: v.post.trim(), phone: v.phone.trim() }); onAdded(id, name); }}>{busy => <>
  <label className="rq-f"><span className="rq-lbl">ФИО</span><input className="eq-inp" data-autofocus maxLength={200} placeholder="Фамилия Имя" autoComplete="off" value={v.name} disabled={busy} onChange={e => setV({ ...v, name: e.target.value })} /></label>
  <label className="rq-f"><span className="rq-lbl">Магазин</span><select className="eq-inp" value={v.store_id} disabled={busy} onChange={e => setV({ ...v, store_id: e.target.value })}><option value="">— выберите —</option>{stores.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
  <StaffFields value={v} busy={busy} onChange={setV} /></>}</Form>;
}

// The badge of a seller to send to the phone: a picture with the barcode the store scans, the next shifts under it.
function Badge({ ix, person: p, name, onClose, onToast }: { ix: Index; person: ScheduleStaff; name: (id: string) => string; onClose: () => void; onToast: (v: string) => void }) {
 const [next, setNext] = useState<{ d: string; text: string }[] | null>(null);
 const today = ix.today;
 useEffect(() => {
  let active = true;
  loadSchedule(today, shiftDay(today, 13)).then(v => {
   const own = indexOf(v), me = own.people.get(p.id);
   if (active) setNext(me ? daysOf(today, shiftDay(today, 13)).map(d => ({ d, at: planOf(own, me, d).at })).filter(v => v.at).slice(0, 5).map(({ d, at }) => ({ d, text: `${own.stores.get(at)?.name ?? ""} · ${shiftText(shiftOf(own, me, d, at))}` })) : []);
  }, () => { if (active) setNext([]); });
  return () => { active = false; };
 }, [today, p.id]);
 const svg = badgeSvg({ store: storeTitle(name(p.store_id)), name: p.name, code: p.barcode });
 async function share() {
  try {
   const file = new File([await svgPng(svg)], `Бейдж ${p.name}.png`, { type: "image/png" });
   if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: "Бейдж сотрудника" }); return; }
   const url = URL.createObjectURL(file), a = document.createElement("a");
   a.href = url; a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
   onToast("Бейдж скачан картинкой — отправьте его сотруднику");
  } catch (e) { if ((e as Error).name !== "AbortError") onToast("Не удалось подготовить бейдж"); }
 }
 return <Dialog ariaLabel="Бейдж сотрудника" className="eq-app eq-dlg narrow" onClose={onClose}><div className="ne"><h3>Бейдж сотрудника</h3><div className="bdg" dangerouslySetInnerHTML={{ __html: svg }} />
  {!p.barcode && <p className="eq-note">Штрихкод станет известен после следующего входа по бейджу 1С. Новый можно выпустить в разделе «Администрирование → Исполнители».</p>}
  <div className="bdg-sh"><span>Ближайшие смены</span>{next === null ? <small>Загрузка…</small> : next.length ? next.map(v => <div key={v.d}><b>{dayLabel(v.d)}</b><span>{v.text}</span></div>) : <small>нет смен в ближайшие 2 недели</small>}</div>
  <div className="ne-row"><button type="button" className="eq-btn" onClick={onClose}>Закрыть</button><button type="button" className="eq-btn pri" disabled={!p.barcode} onClick={() => void share()}>Отправить</button></div></div></Dialog>;
}
async function svgPng(svg: string): Promise<Blob> {
 const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
 try {
  const image = new Image(); image.src = url; await image.decode();
  const canvas = document.createElement("canvas"); canvas.width = badgeWidth * 12; canvas.height = badgeHeight * 12;
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return await new Promise((ok, fail) => canvas.toBlob(b => b ? ok(b) : fail(new Error("no picture")), "image/png"));
 } finally { URL.revokeObjectURL(url); }
}
