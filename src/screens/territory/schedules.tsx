"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { loadSchedule, saveShifts } from "@/entities/schedule/api";
import {
 absenceNames, applyShifts, change, crewOf, dayLabel, dayNo, daysOf, gapsOf, indexOf, initials, isGap, isWeekend, monthEnd, monthOf, monthTitle, onDuty, planOf, postOf, shiftMonth, shiftOf, shiftShort, shiftText, shiftWord, staffWord,
 periodDays, weekdayNo, weekdaysShort, weekStart, weekTitle, type Crew, type Half, type Index, type Plan, type Schedule, type ScheduleStaff, type ScheduleStore, type Shift,
} from "@/entities/schedule/model";
import { shiftDay } from "@/entities/temperature/model";
import { Help } from "../equipment/equipment-ui";
import { NewStaff, StaffCard } from "./schedule-staff";
import { useStoreScope } from "./store-scope";
import { Timesheet } from "./timesheet";
import "./schedules.css";

const phone = "(max-width: 760px)";
export const usePhone = () => useSyncExternalStore(f => { const m = matchMedia(phone); m.addEventListener("change", f); return () => m.removeEventListener("change", f); }, () => matchMedia(phone).matches, () => false);
const modeKey = "territory-schedule-mode", shutKey = "territory-schedule-shut";
const read = <T,>(key: string, fallback: T): T => { if (typeof window === "undefined") return fallback; try { return JSON.parse(localStorage.getItem(key) ?? "null") ?? fallback; } catch { return fallback; } };
const keep = (key: string, value: unknown) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* the browser keeps nothing */ } };
const localDay = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
export const fill = (list: Crew[]): CSSProperties => list.length < 2 ? { background: list[0]?.color } : { background: `linear-gradient(135deg,${list.map((c, i) => `${c.color} ${i * 100 / list.length}% ${(i + 1) * 100 / list.length}%`).join(",")})` };

// «Графики и табели» of «АРМ ТУ» (from the «АРМ территориального управляющего» prototype): who is to come out in the stores
// (a week on a computer, a month of one store on a phone) and the timesheets made of the badges scanned.
export function Schedules() {
 const narrow = usePhone();
 const [mode, setModeState] = useState<"plan" | "fact">(() => read<string>(modeKey, "plan") === "fact" ? "fact" : "plan"), setMode = (v: "plan" | "fact") => { setModeState(v); keep(modeKey, v); };
 const [today] = useState(localDay), [week, setWeek] = useState(() => weekStart(today)), [month, setMonth] = useState(() => monthOf(today));
 const [half, setHalf] = useState<Half>(() => dayNo(today) > 15 ? 2 : 1);
 const [data, setData] = useState<Schedule | null>(null), [error, setError] = useState(""), [version, setVersion] = useState(0), [toast, setToast] = useState("");
 const [shut, setShutState] = useState<string[]>(() => read(shutKey, [])), setShut = (v: string[]) => { setShutState(v); keep(shutKey, v); };
 const [gapsOnly, setGapsOnly] = useState(false), [store, setStore] = useState(""), [day, setDay] = useState("");
 const [opened, setOpened] = useState<{ id: number; month: string } | null>(null), [adding, setAdding] = useState<string | null>(null);
 const sheet = mode === "fact" ? periodDays(month, half) : null;
 const from = sheet ? sheet[0] : narrow ? `${month}-01` : week, to = sheet ? sheet[sheet.length - 1] : narrow ? monthEnd(month) : shiftDay(week, 6);
 useEffect(() => {
  let active = true;
  loadSchedule(from, to).then(v => { if (active) { setData(v); setError(""); } }, (e: Error) => { if (active) setError(e.message); });
  return () => { active = false; };
 }, [from, to, version]);
 useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 4000); return () => clearTimeout(t); }, [toast]);
 const reload = useCallback(() => setVersion(v => v + 1), []);
 // The days changed are shown at once and sent one after another; a failure takes what RMS has.
 const chain = useRef<Promise<void>>(Promise.resolve());
 const save = useCallback((list: Shift[]) => {
  setData(d => d && applyShifts(d, list));
  chain.current = chain.current.then(() => saveShifts(list)).then(() => {}, (e: Error) => { setError(`Не удалось сохранить смену: ${e.message}`); setVersion(v => v + 1); });
 }, []);
 const ix = useMemo(() => data && indexOf(data), [data]);
 const { shown, bar, empty } = useStoreScope(data?.stores ?? []);
 const stale = data !== null && (data.from !== from || data.to !== to);
 const picked = shown.find(s => s.id === store) ?? shown[0];
 const open = (p: ScheduleStaff) => setOpened({ id: p.id, month: mode === "plan" && !narrow ? monthOf(week) : month });
 // Puts the shift of the seller into the store or takes it off.
 function toggle(p: ScheduleStaff, d: string, at: string) {
  if (!ix || stale) return;
  const now = planOf(ix, p, d), want: Plan = { at: now.at === at ? "" : at, absence: "" }, name = (id: string) => ix.stores.get(id)?.name ?? "";
  save([change(ix, p, d, want)]);
  setToast(want.at ? `${p.name}, ${dayLabel(d)}: смена в «${name(at)}»${now.at ? ` (перенесена из «${name(now.at)}»)` : ""}` : `${p.name}, ${dayLabel(d)}: смена в «${name(at)}» снята`);
 }
 return <>
  <div className="eq-head"><div><h1>Графики и табели <Help>
   <p><b>График</b> — кто должен выйти. У сотрудника есть правило (2 через 2, Пн–Пт или без графика), отдельные дни меняются нажатием на клетку: поставить смену, снять её или поставить в другой магазин.</p>
   <p><b>Табель</b> — кто вышел и сколько отработал. Приход — скан бейджа на устройстве магазина, уход — «Выйти». Если продавец не вышел сам, но работал почти до конца смены, считаем до конца смены; иначе день просит проверки. Обед (1 час) вычитается из смены длиннее 6 часов, часы округляются до половины. Опоздание — больше 5 минут.</p>
   <p>Продавцы появляются здесь сами после первого входа по бейджу, их магазин и табельный номер задают в разделе «Администрирование → Исполнители». Нового сотрудника можно добавить здесь.</p>
   <p>Период выгружается, когда он закончился и проверены все дни. Если после выгрузки что-то поменялось, у магазина будет «Изменён после выгрузки».</p></Help></h1></div></div>
  <div className="eq-seg sc-mode" role="radiogroup" aria-label="Что показывать">{([["plan", "График", "кто должен выйти"], ["fact", "Табель", "кто вышел и сколько отработал"]] as const).map(([k, l, h]) => <button key={k} type="button" role="radio" aria-checked={mode === k} className={mode === k ? "on" : ""} onClick={() => setMode(k)}><b>{l}</b><small>{h}</small></button>)}</div>
  {bar}
  {error && <p role="alert" className="eq-error">{error}</p>}
  {!data && !error && <p role="status" className="eq-empty">Загрузка…</p>}
  {ix && <div className={`sc-body${stale ? " old" : ""}`} aria-busy={stale}>
   {mode === "fact" ? <Timesheet ix={ix} stores={shown} empty={empty} narrow={narrow} month={month} half={half} picked={picked} shut={shut} stale={stale} onMonth={setMonth} onHalf={setHalf} onPick={setStore} onShut={setShut} onOpen={open} onReload={reload} onToast={setToast} />
    : !shown.length ? <p className="eq-card eq-empty">{empty}</p>
    : narrow ? <Month ix={ix} stores={shown} store={picked} month={month} day={day} onMonth={m => { setMonth(m); setDay(""); }} onStore={id => { setStore(id); setDay(""); }} onDay={setDay} onToggle={toggle} onOpen={open} onAdd={() => setAdding(picked.id)} />
    : <Week ix={ix} stores={shown} week={week} current={weekStart(ix.today)} shut={shut} gapsOnly={gapsOnly} onWeek={setWeek} onShut={setShut} onGaps={setGapsOnly} onToggle={toggle} onOpen={open} onAdd={() => setAdding("")} />}</div>}
  {opened && data && <StaffCard key={opened.id} id={opened.id} month={opened.month} version={version} narrow={narrow} onClose={() => setOpened(null)} onSave={save} onReload={reload} onToast={setToast} />}
  {adding !== null && data && <NewStaff stores={data.stores} store={adding} today={today} onClose={() => setAdding(null)} onAdded={(id, name) => { setAdding(null); reload(); setToast(`${name}: сотрудник добавлен`); setOpened({ id, month: monthOf(today) }); }} />}
  {toast && <div className="sc-toast" role="status">{toast}</div>}
 </>;
}

const Chevron = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>;
export function MonthNav({ month, onMonth }: { month: string; onMonth: (m: string) => void }) {
 return <div className="sc-nav"><button type="button" className="eq-btn" aria-label="Предыдущий месяц" onClick={() => onMonth(shiftMonth(month, -1))}>‹</button><b>{monthTitle(month)}</b><button type="button" className="eq-btn" aria-label="Следующий месяц" onClick={() => onMonth(shiftMonth(month, 1))}>›</button></div>;
}
// The row of a store over its people: pressing it hides them.
export function StoreCell({ store, note, shut, onToggle }: { store: ScheduleStore; note: string; shut: boolean; onToggle: () => void }) {
 return <td className="sc-n"><button type="button" className="sc-store" aria-expanded={!shut} title={shut ? "Показать сотрудников" : "Скрыть сотрудников"} onClick={onToggle}><span className="sc-chev"><Chevron /></span><span><b>{store.name}</b><small>{note}</small></span></button></td>;
}
export const flip = (list: string[], id: string) => list.includes(id) ? list.filter(v => v !== id) : [...list, id];

type Edit = { onToggle: (p: ScheduleStaff, day: string, at: string) => void; onOpen: (p: ScheduleStaff) => void; onAdd: () => void };
function Week({ ix, stores, week, current, shut, gapsOnly, onWeek, onShut, onGaps, onToggle, onOpen, onAdd }: Edit & { ix: Index; stores: ScheduleStore[]; week: string; current: string; shut: string[]; gapsOnly: boolean; onWeek: (v: string) => void; onShut: (v: string[]) => void; onGaps: (v: boolean) => void }) {
 const days = daysOf(week, shiftDay(week, 6)), gaps = new Map(stores.map(s => [s.id, gapsOf(ix, s.id, days).length])), total = [...gaps.values()].reduce((a, b) => a + b, 0), only = gapsOnly && total > 0;
 const allShut = stores.every(s => shut.includes(s.id)), td = (d: string) => d === ix.today ? "td" : undefined, name = (id: string) => ix.stores.get(id)?.name ?? "закрытый магазин";
 return <>
  <div className="sc-bar"><div className="sc-nav"><button type="button" className="eq-btn" aria-label="Предыдущая неделя" onClick={() => onWeek(shiftDay(week, -7))}>‹</button><b>{weekTitle(week)}</b><button type="button" className="eq-btn" aria-label="Следующая неделя" onClick={() => onWeek(shiftDay(week, 7))}>›</button>{week !== current && <button type="button" className="eq-btn ghost" onClick={() => onWeek(current)}>Текущая неделя</button>}</div>
   <button type="button" className="eq-btn" onClick={() => onShut(allShut ? [] : [...new Set([...shut, ...stores.map(s => s.id)])])}>{allShut ? "Развернуть все" : "Свернуть все"}</button><button type="button" className="eq-btn pri" onClick={onAdd}>+ Новый сотрудник</button><span className="sp" />
   {total ? <button type="button" className={`sc-flag${only ? " on" : ""}`} aria-pressed={only} title={only ? "Показать все магазины" : "Показать только магазины с днями без сотрудника"} onClick={() => onGaps(!gapsOnly)}>Дней без сотрудника: {total}{only ? " · показать все" : ""}</button> : <span className="eq-chip g">Все дни закрыты сменами</span>}</div>
  <div className="eq-card eq-tw"><table className="sch"><colgroup><col style={{ width: 230 }} />{days.map(d => <col key={d} />)}<col style={{ width: 56 }} /></colgroup>
   <thead><tr><th className="sc-n">Магазин / сотрудник</th>{days.map(d => <th key={d} className={`${td(d) ?? ""}${isWeekend(d) ? " we" : ""}`}><b>{weekdaysShort[weekdayNo(d)]}</b><small>{dayNo(d)}</small></th>)}<th>Смен</th></tr></thead>
   {stores.filter(s => !only || gaps.get(s.id)).map(s => {
    const crew = crewOf(ix, s.id, days), own = crew.filter(c => !c.guest).length, hidden = shut.includes(s.id);
    return <tbody key={s.id}><tr className={`sc-s${hidden ? " shut" : ""}`}><StoreCell store={s} shut={hidden} note={`${staffWord(own)}${crew.length > own ? ` + ${crew.length - own} из других` : ""}`} onToggle={() => onShut(flip(shut, s.id))} />
     {days.map(d => { const list = onDuty(ix, s.id, d, crew); return <td key={d} className={td(d)}>{list.length ? <span className="sc-day" style={fill(list)} title={list.map(c => `${c.p.name}${c.guest ? ` (из «${name(c.p.store_id)}»)` : ""}`).join(", ")}>{list.map(c => initials(c.p.name)).join(" + ")}</span> : isGap(ix, s.id, d, crew) ? <span className="sc-day gap" title="Никто не выходит">нет</span> : <span className="sc-day shutday" title="Магазин закрыт">закрыт</span>}</td>; })}<td /></tr>
     {!hidden && crew.map(({ p, color, guest }) => <tr key={p.id} className={`sc-p${guest ? " gst" : ""}`}><td className="sc-n"><button type="button" className="sc-who" title="График на месяц, отпуска и факт выходов" onClick={() => onOpen(p)}><i style={{ background: color }} /><span><b>{p.name}</b><small>{postOf(p)}{guest ? ` · из «${name(p.store_id)}»` : ""}</small></span></button></td>
      {days.map(d => { const plan = planOf(ix, p, d), here = plan.at === s.id, a = plan.absence && absenceNames[plan.absence], shift = here ? shiftOf(ix, p, d, s.id) : null, gone = p.blocked_on !== "" && d >= p.blocked_on;
       const say = here ? `выход ${shiftText(shift)} — нажмите, чтобы снять смену` : plan.at ? `работает в «${name(plan.at)}» — нажмите, чтобы поставить смену сюда` : `${a ? a[0].toLowerCase() : "выходной"} — нажмите, чтобы поставить смену`;
       return <td key={d} className={td(d)}><button type="button" disabled={gone} className={`sc-cell${here ? " on" : plan.at ? " away" : a ? ` a-${plan.absence}` : guest ? " gst" : ""}`} style={here ? { background: color } : undefined} title={gone ? "Исполнитель заблокирован" : `${p.name}, ${dayLabel(d)}: ${say}`} aria-label={`${p.name}, ${dayLabel(d)}: ${say}`} onClick={() => onToggle(p, d, s.id)}>{here ? shiftShort(shift) : plan.at ? `→ ${name(plan.at)}` : a ? a[2] : ""}</button></td>; })}
      <td className="num sc-c">{days.filter(d => planOf(ix, p, d).at === s.id).length}</td></tr>)}
     {!hidden && !crew.length && <tr className="sc-p"><td className="sc-none" colSpan={9}>Сотрудников нет: они появятся после первого входа по бейджу, или добавьте вручную.</td></tr>}</tbody>;
   })}</table></div></>;
}

// The month of one store on a phone: the color of a day — of those who come out; a day pressed opens who does.
function Month({ ix, stores, store, month, day, onMonth, onStore, onDay, onToggle, onOpen, onAdd }: Edit & { ix: Index; stores: ScheduleStore[]; store: ScheduleStore; month: string; day: string; onMonth: (m: string) => void; onStore: (id: string) => void; onDay: (d: string) => void }) {
 const days = daysOf(ix.data.from, ix.data.to), crew = crewOf(ix, store.id, days), gaps = gapsOf(ix, store.id, days).length, name = (id: string) => ix.stores.get(id)?.name ?? "закрытый магазин";
 return <>
  <div className="sc-top"><select className="eq-inp" aria-label="Магазин" value={store.id} onChange={e => onStore(e.target.value)}>{stores.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select><button type="button" className="eq-btn pri" onClick={onAdd}>+ Новый</button></div>
  <div className="eq-card sc-month"><MonthNav month={month} onMonth={onMonth} /><div className="cal7">{weekdaysShort.map(w => <span key={w} className="dw">{w}</span>)}{Array.from({ length: weekdayNo(days[0]) }, (_, i) => <span key={i} />)}
   {days.map(d => { const list = onDuty(ix, store.id, d, crew), gap = isGap(ix, store.id, d, crew); return <button key={d} type="button" className={`cd${gap ? " gap" : list.length ? "" : " off"}${d === ix.today ? " td" : ""}${d === day ? " sel" : ""}`} style={list.length ? fill(list) : undefined} aria-label={`${dayLabel(d)}: ${list.length ? list.map(c => c.p.name).join(", ") : gap ? "никто не выходит" : "магазин закрыт"}`} onClick={() => onDay(d === day ? "" : d)}><b>{dayNo(d)}</b>{gap && <i>!</i>}</button>; })}</div>
   {gaps > 0 && <p className="sc-warn">Дней без сотрудника: {gaps}</p>}</div>
  {day && <div className="eq-card sc-list"><div className="sc-lh"><b>{dayLabel(day)}</b><button type="button" className="eq-btn ghost" onClick={() => onDay("")}>Закрыть</button></div>{crew.map(({ p, color }) => { const plan = planOf(ix, p, day), here = plan.at === store.id; return <div key={p.id} className="sc-dr"><i style={{ background: color }} /><span><b>{p.name}</b><small>{here ? `выход ${shiftText(shiftOf(ix, p, day, store.id))}` : plan.at ? `в «${name(plan.at)}»` : plan.absence ? absenceNames[plan.absence][0].toLowerCase() : "выходной"}</small></span><button type="button" className={`eq-btn${here ? "" : " pri"}`} disabled={p.blocked_on !== "" && day >= p.blocked_on} onClick={() => onToggle(p, day, store.id)}>{here ? "Снять" : "Поставить"}</button></div>; })}</div>}
  <div className="eq-card sc-list">{crew.map(({ p, color, guest }) => <button key={p.id} type="button" className="sc-dr" onClick={() => onOpen(p)}><i style={{ background: color }} /><span><b>{p.name}</b><small>{postOf(p)}{guest ? ` · из «${name(p.store_id)}»` : p.shift_from ? ` · ${p.shift_from}–${p.shift_to}` : ""}</small></span><small className="num">{shiftWord(days.filter(d => planOf(ix, p, d).at === store.id).length)}</small></button>)}{!crew.length && <p className="eq-empty">Сотрудников нет</p>}</div></>;
}
