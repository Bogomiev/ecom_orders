"use client";

import { useMemo, useState, type FormEvent } from "react";
import { markExported, resetDay, saveDay } from "@/entities/schedule/api";
import { exportName, exportRows, t13Css, t13Html, t13PageCss } from "@/entities/schedule/forms";
import {
 canExport, codes, dayLabel, dayNo, dayRu, dayTip, diffRu, editError, hoursRu, isWeekend, periodDays, postOf, sheetWord, shiftText, staffWord, storeSheet, tabNo, timesheetDay, weekdayNo, weekdaysShort,
 type Code, type Half, type Index, type ScheduleStaff, type ScheduleStore, type StoreSheet, type TimesheetDay,
} from "@/entities/schedule/model";
import { writeXlsx } from "@/entities/sales-plan/xlsx";
import { shiftDay } from "@/entities/temperature/model";
import { printHtml } from "@/shared/lib/print-html";
import { Dialog } from "@/shared/ui/dialog";
import { flip, MonthNav, StoreCell } from "./schedules";

const codeNo = (d: TimesheetDay) => d.wait || !d.code ? "wt" : `k${Object.keys(codes).indexOf(d.code)}`;
const stamp = (at: string) => `${at.slice(8, 10)}.${at.slice(5, 7)} ${at.slice(11, 16)}`;
function State({ sheet: s }: { sheet: StoreSheet }) {
 if (!s.rows.length) return <span className="eq-chip">Нет сотрудников</span>;
 if (s.state === "open") return <><span className="eq-chip">Период не закончен</span>{s.flags > 0 && <span className="eq-chip c">Проверить: {s.flags}</span>}</>;
 return s.state === "chk" ? <span className="eq-chip c">Проверить: {s.flags}</span> : s.state === "ready" ? <span className="eq-chip sc-a">Готов к выгрузке</span> : s.state === "sent" ? <span className="eq-chip g" title={s.sent?.user}>Выгружен {s.sent && stamp(s.sent.at)}</span> : <span className="eq-chip w">Изменён после выгрузки</span>;
}
type Props = { ix: Index; stores: ScheduleStore[]; empty: string; narrow: boolean; month: string; half: Half; picked: ScheduleStore | undefined; shut: string[]; stale: boolean; onMonth: (m: string) => void; onHalf: (h: Half) => void; onPick: (id: string) => void; onShut: (v: string[]) => void; onOpen: (p: ScheduleStaff) => void; onReload: () => void; onToast: (v: string) => void };

// The timesheets of the stores for a half of a month or the whole of it: a code and the hours of each day of a seller.
export function Timesheet({ ix, stores, empty, narrow, month, half, picked, shut, stale, onMonth, onHalf, onPick, onShut, onOpen, onReload, onToast }: Props) {
 const [checkOnly, setCheckOnly] = useState(false), [edit, setEdit] = useState<{ p: ScheduleStaff; day: string } | null>(null), [printing, setPrinting] = useState<string | null>(null), [exporting, setExporting] = useState(false);
 // The days are those loaded: while another period is on its way the old one stays on the screen.
 const days = useMemo(() => { const all = periodDays(ix.data.from.slice(0, 7), 0); return all.filter(d => d >= ix.data.from && d <= ix.data.to); }, [ix]);
 const sheets = useMemo(() => stores.map(s => storeSheet(ix, s, days)), [ix, stores, days]);
 const flags = sheets.reduce((n, s) => n + s.flags, 0), ready = sheets.filter(s => s.state === "ready" && s.rows.length || s.state === "chg").length, only = checkOnly && flags > 0, open = days[days.length - 1] >= ix.today;
 const last = periodDays(month, 0).length, S = sheets.find(s => s.store.id === picked?.id);
 const cell = (p: ScheduleStaff, d: TimesheetDay, big: boolean) => <button type="button" className={`${big ? "tsd" : "tsc"} ${codeNo(d)}${d.flag ? " fl" : ""}${d.edit ? " ed1" : ""}${d.late ? " lt1" : ""}`} disabled={d.wait || stale} title={dayTip(ix, p, d)} aria-label={dayTip(ix, p, d)} onClick={() => setEdit({ p, day: d.day })}>{big && <i>{dayNo(d.day)}</i>}<b>{d.code === "В" && !big ? "·" : d.code}</b><small>{d.code === "Я" ? hoursRu(d.hours) : ""}</small></button>;
 const legend = <div className="ts-leg">{Object.entries(codes).filter(([k]) => k !== "В").map(([k, l]) => <span key={k}><b>{k}</b> {l.toLowerCase()}</span>)}<span><i className="fl" />нужно проверить</span><span><i className="ed1" />исправлено вручную</span></div>;
 return <>
  <div className="sc-bar"><MonthNav month={month} onMonth={onMonth} /><div className="eq-seg ts-half" role="radiogroup" aria-label="Период табеля">{([[1, "1–15"], [2, `16–${last}`], [0, "Весь месяц"]] as [Half, string][]).map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={half === k} className={half === k ? "on" : ""} onClick={() => onHalf(k)}>{l}</button>)}</div>
   {flags > 0 ? <button type="button" className={`sc-flag${only ? " on" : ""}`} aria-pressed={only} title={only ? "Показать всех" : "Показать только сотрудников с днями, которые нужно проверить"} onClick={() => { setCheckOnly(!only); if (!only && S && !S.flags) onPick(sheets.find(s => s.flags)!.store.id); }}>Проверить дней: {flags}{only ? " · показать всех" : ""}</button> : !open && sheets.length > 0 && <span className="eq-chip g">Все дни проверены</span>}
   <span className="sp" /><span className="ts-act"><button type="button" className="eq-btn" disabled={stale || !stores.length} onClick={() => setPrinting(narrow ? picked?.id ?? "" : "")}>Печатная форма</button><button type="button" className="eq-btn pri" disabled={stale || !stores.length} onClick={() => setExporting(true)}>Выгрузить{ready ? ` (${ready})` : ""}</button></span></div>
  {!stores.length ? <p className="eq-card eq-empty">{empty}</p> : !narrow ? <><div className="eq-card eq-tw ts-w" tabIndex={0} aria-label="Табель, прокручивается вбок"><table className="sch ts" style={{ minWidth: 230 + days.length * 38 + 156 }}><colgroup><col style={{ width: 230 }} />{days.map(d => <col key={d} />)}<col style={{ width: 46 }} /><col style={{ width: 54 }} /><col style={{ width: 56 }} /></colgroup>
    <thead><tr><th className="sc-n">Магазин / сотрудник</th>{days.map(d => <th key={d} className={`${isWeekend(d) ? "we" : ""}${d === ix.today ? " td" : ""}`}><b>{weekdaysShort[weekdayNo(d)]}</b><small>{dayNo(d)}</small></th>)}<th>Дней</th><th>Часов</th><th>К графику</th></tr></thead>
    {sheets.filter(s => !only || s.flags).map(s => { const hidden = shut.includes(s.store.id) && !only; return <tbody key={s.store.id}><tr className={`sc-s${hidden ? " shut" : ""}`}><StoreCell store={s.store} shut={hidden} note={`${s.store.owner ? `${s.store.owner} · ` : ""}${staffWord(s.rows.length)}`} onToggle={() => onShut(flip(shut, s.store.id))} /><td className="ts-st" colSpan={days.length}><div><State sheet={s} /><button type="button" className="eq-btn" onClick={() => setPrinting(s.store.id)}>Печать</button></div></td><td className="num">{s.days}</td><td className="num">{hoursRu(s.hours)}</td><td className="num">{diffRu(s.hours, s.plan)}</td></tr>
     {!hidden && s.rows.filter(r => !only || r.total.flags).map(({ p, color, days: list, total: t }) => <tr key={p.id} className="sc-p"><td className="sc-n"><button type="button" className="sc-who" title="Карточка сотрудника" onClick={() => onOpen(p)}><i style={{ background: color }} /><span><b>{p.name}</b><small>{postOf(p)} · № {tabNo(p)}</small></span></button></td>{list.map(d => <td key={d.day} className={isWeekend(d.day) ? "we" : undefined}>{cell(p, d, false)}</td>)}<td className="num">{t.days}</td><td className="num"><b>{hoursRu(t.hours)}</b></td><td className={`num${t.hours < t.plan ? " neg" : ""}`}>{diffRu(t.hours, t.plan)}</td></tr>)}</tbody>; })}</table></div>{legend}</>
   : S && <><select className="eq-inp" aria-label="Магазин" value={S.store.id} onChange={e => onPick(e.target.value)}>{sheets.map(s => <option key={s.store.id} value={s.store.id}>{s.store.name}{s.flags ? ` — проверить: ${s.flags}` : ""}</option>)}</select>
    <div className="ts-sum"><span><State sheet={S} /></span><span className="num">{hoursRu(S.hours)} ч, к графику {diffRu(S.hours, S.plan)}</span></div>
    {only && !S.flags && <p className="eq-card eq-empty">В этом магазине все дни проверены</p>}{!S.rows.length && <p className="eq-card eq-empty">Сотрудников нет</p>}
    {S.rows.filter(r => !only || r.total.flags).map(({ p, color, days: list, total: t }) => <details key={p.id} className="eq-card ts-e" open={t.flags > 0}><summary><i style={{ background: color }} /><span className="t"><b>{p.name}</b><small>{postOf(p)} · № {tabNo(p)}</small></span><span className="r"><b className="num">{hoursRu(t.hours)} ч</b><small>{t.flags ? <span className="c">проверить: {t.flags}</span> : `дней: ${t.days}`}</small></span></summary><div className="cal7">{weekdaysShort.map(w => <span key={w} className="dw">{w}</span>)}{Array.from({ length: weekdayNo(days[0]) }, (_, i) => <span key={i} />)}{list.map(d => <div key={d.day}>{cell(p, d, true)}</div>)}</div></details>)}{legend}</>}
  {edit && <EditDay ix={ix} person={edit.p} day={edit.day} onClose={() => setEdit(null)} onSaved={text => { setEdit(null); onReload(); onToast(text); }} />}
  {printing !== null && <PrintForm ix={ix} sheets={sheets} first={printing} month={ix.data.from.slice(0, 7)} half={days.length > 16 ? 0 : dayNo(days[0]) > 15 ? 2 : 1} open={open} days={days} onClose={() => setPrinting(null)} />}
  {exporting && <Export ix={ix} sheets={sheets} days={days} open={open} onClose={() => setExporting(false)} onDone={n => { setExporting(false); onReload(); onToast(`Выгружено: ${sheetWord(n)}`); }} />}
 </>;
}

// A day of the timesheet: what the marks say, the code, the hours and why.
function EditDay({ ix, person: p, day, onClose, onSaved }: { ix: Index; person: ScheduleStaff; day: string; onClose: () => void; onSaved: (text: string) => void }) {
 const d = timesheetDay(ix, p, day), [code, setCode] = useState<Code>(d.code || "В"), [hours, setHours] = useState(d.code === "Я" ? String(d.hours) : "0"), [comment, setComment] = useState(d.comment);
 const [busy, setBusy] = useState(false), [error, setError] = useState("");
 async function run(step: () => Promise<unknown>, text: string) { setBusy(true); setError(""); try { await step(); onSaved(text); } catch (e) { setError((e as Error).message); setBusy(false); } }
 function submit(e: FormEvent) {
  e.preventDefault();
  const h = code === "Я" ? Number(hours.replace(",", ".")) : 0, wrong = editError(code, h, comment);
  if (wrong || busy) { setError(wrong); return; }
  void run(() => saveDay({ executor_id: p.id, day, code, hours: Math.round(h * 2) / 2, comment: comment.trim() }), "День в табеле сохранён");
 }
 return <Dialog ariaLabel={`${p.name}, ${dayLabel(day)}`} className="eq-app eq-dlg" onClose={() => { if (!busy) onClose(); }}><form className="ne" onSubmit={submit}><div><h3>{p.name}</h3><p>{dayLabel(day)}</p></div>
  {d.flag && <div className="ts-warn">{d.flag}</div>}
  <div className="eq-kv"><span>По графику</span><span>{d.shift ? `${shiftText(d.shift)}, ${hoursRu(d.plan)} ч` : d.at && !d.in ? "смена, время не задано" : "выходной"}</span>{d.at && d.at !== p.store_id && <><span>Магазин</span><span>{ix.stores.get(d.at)?.name ?? "закрытый магазин"} (не свой)</span></>}
   {(d.at || d.in) && <><span>Приход</span><span className={d.late ? "w" : d.in ? "" : "c"}>{d.in ? `${d.in}${d.late ? `, опоздание ${d.late} мин` : ""}` : "нет отметки"}</span><span>Уход</span><span className={d.out ? "" : "c"}>{d.out || "нет отметки"}</span></>}
   {d.edit && <><span>Было до исправления</span><span>{d.auto.code || "—"}{d.auto.code === "Я" ? `, ${hoursRu(d.auto.hours)} ч` : ""}</span><span>Исправлено</span><span>{[d.edit.user, stamp(d.edit.at)].filter(Boolean).join(", ")}</span></>}</div>
  <div className="ne2"><label className="rq-f"><span className="rq-lbl">Код дня</span><select className="eq-inp" data-autofocus value={code} disabled={busy} onChange={e => { const c = e.target.value as Code; setCode(c); setHours(c === "Я" ? String(d.auto.hours || d.plan || "") : "0"); }}>{Object.entries(codes).map(([c, l]) => <option key={c} value={c}>{c} — {l.toLowerCase()}</option>)}</select></label>
   <label className="rq-f"><span className="rq-lbl">Отработано, часов</span><input className="eq-inp" type="number" min={0} max={24} step={0.5} inputMode="decimal" value={hours} disabled={busy || code !== "Я"} onChange={e => setHours(e.target.value)} /></label></div>
  <label className="rq-f"><span className="rq-lbl">Комментарий</span><input className="eq-inp" maxLength={200} autoComplete="off" placeholder="Например: заболел, справка будет 18.11" value={comment} disabled={busy} onChange={e => setComment(e.target.value)} /></label>
  {error && <p role="alert" className="ne-err">{error}</p>}
  <div className="ne-row">{d.edit && <button type="button" className="eq-btn ghost ne-l" disabled={busy} onClick={() => void run(() => resetDay(p.id, day), "День снова считается по отметкам")}>Вернуть по отметкам</button>}<button type="button" className="eq-btn" disabled={busy} onClick={onClose}>Отмена</button><button type="submit" className="eq-btn pri" disabled={busy}>{d.flag ? "Подтвердить" : "Сохранить"}</button></div></form></Dialog>;
}

function PrintForm({ ix, sheets, first, month, half, open, days, onClose }: { ix: Index; sheets: StoreSheet[]; first: string; month: string; half: Half; open: boolean; days: string[]; onClose: () => void }) {
 const [store, setStore] = useState(first), list = sheets.filter(s => store ? s.store.id === store : s.rows.length > 0), flags = list.reduce((n, s) => n + s.flags, 0);
 const html = list.map(s => t13Html(ix, s.store, month, half)).join("");
 return <Dialog ariaLabel="Печатная форма табеля" className="eq-app eq-dlg wide" onClose={onClose}><style>{t13Css}</style><div className="ne"><div><h3>Печатная форма табеля</h3><p>{dayRu(days[0])}–{dayRu(days[days.length - 1])} · А4, альбомная, каждый магазин с новой страницы</p></div>
  <div className="ts-pf"><select className="eq-inp" aria-label="Магазин" value={store} onChange={e => setStore(e.target.value)}><option value="">Все показанные магазины ({sheets.filter(s => s.rows.length).length})</option>{sheets.map(s => <option key={s.store.id} value={s.store.id}>{s.store.name}</option>)}</select><button type="button" className="eq-btn pri" disabled={!list.length} onClick={() => printHtml(html, t13PageCss, "Табель")}>Печать</button><button type="button" className="eq-btn" onClick={onClose}>Закрыть</button></div>
  {open && <div className="ts-warn w">Период не закончен: дни с {dayRu(days[0] > ix.today ? days[0] : ix.today)} в форме пустые</div>}{flags > 0 && <div className="ts-warn">Не проверено дней: {flags}. В форму они попадут как есть</div>}
  <div className="ts-pages" tabIndex={0} aria-label="Просмотр формы" dangerouslySetInnerHTML={{ __html: html }} /></div></Dialog>;
}

// The timesheets checked go into an Excel file for the accounts; the stores are marked exported.
function Export({ ix, sheets, days, open, onClose, onDone }: { ix: Index; sheets: StoreSheet[]; days: string[]; open: boolean; onClose: () => void; onDone: (n: number) => void }) {
 const [chosen, setChosen] = useState(() => sheets.filter(s => canExport(s) && s.state !== "sent").map(s => s.store.id)), [busy, setBusy] = useState(false), [error, setError] = useState("");
 const list = sheets.filter(s => chosen.includes(s.store.id) && canExport(s));
 async function go() {
  setBusy(true); setError("");
  try {
   const file = writeXlsx("Табели", exportRows(list, days), [22, 26, 12, 28, 18, ...days.map(() => 7), 10, 10, 10, 12, 12, 12, 12, 12, 12, 40]);
   await markExported(days[0], days[days.length - 1], list.map(s => ({ store_id: s.store.id, sig: s.sig })));
   const url = URL.createObjectURL(new Blob([file as BlobPart], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" })), a = document.createElement("a");
   a.href = url; a.download = exportName(days); a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
   onDone(list.length);
  } catch (e) { setError((e as Error).message); setBusy(false); }
 }
 return <Dialog ariaLabel="Выгрузка табелей" className="eq-app eq-dlg mid" onClose={() => { if (!busy) onClose(); }}><div className="ne"><div><h3>Выгрузка табелей в Excel</h3><p>За {dayRu(days[0])}–{dayRu(days[days.length - 1])}</p></div>
  {open && <div className="ts-warn w">Период ещё не закончился. Выгрузить можно с {dayRu(shiftDay(days[days.length - 1], 1))}</div>}
  <div className="ts-xl">{sheets.filter(s => s.rows.length).map(s => <label key={s.store.id} className={canExport(s) ? "" : "off"}><input type="checkbox" checked={chosen.includes(s.store.id)} disabled={busy || !canExport(s)} onChange={() => setChosen(flip(chosen, s.store.id))} /><span className="t"><b>{s.store.name}</b><small>{s.store.owner ? `${s.store.owner} · ` : ""}{s.rows.length} чел. · {hoursRu(s.hours)} ч</small></span><State sheet={s} /></label>)}{ix.data.people.length === 0 && <p className="eq-empty">Сотрудников нет</p>}</div>
  {error && <p role="alert" className="ne-err">{error}</p>}
  <div className="ne-row"><button type="button" className="eq-btn" disabled={busy} onClick={onClose}>Отмена</button><button type="button" className="eq-btn pri" disabled={busy || !list.length} onClick={() => void go()}>{list.length ? `Выгрузить ${sheetWord(list.length)}` : "Нечего выгружать"}</button></div></div></Dialog>;
}
