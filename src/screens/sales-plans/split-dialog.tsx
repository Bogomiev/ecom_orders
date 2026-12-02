"use client";

import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { loadWeekdays, splitPlan } from "@/entities/sales-plan/api";
import { amountOf, daysIn, monthLower, planIndex, plural, thousands, type PlanStore, type PlanYear } from "@/entities/sales-plan/model";
import {
 coef, coefficientRows, distribute, evenWeights, holidayWeights, methodNames, parseCoefficients, sheetName, typicalWeek, weekNames, weekWeights, weekdayOf,
 type FileCoefficients, type SplitMethod,
} from "@/entities/sales-plan/split";
import { readSheet } from "@/entities/sales-plan/xlsx";
import { Icon, Modal, saveXlsx } from "./ui";

type Scope = "sel" | "all" | "rest";
type Preset = "hist" | "typ" | "";

// «Разложить по дням»: the plans of the month of the chosen stores, of all or of those not split yet, spread over the
// days evenly, by the days of the week, by own coefficients of each day or by coefficients from Excel. RMS keeps the
// coefficients; the plan of a day follows the plan of the month (the days add up to it).
export function SplitDialog({ year, month, plan, stores, selected, onClose, onDone }: {
 year: number; month: number; plan: PlanYear; stores: PlanStore[]; selected: Set<string>; onClose: () => void; onDone: (text: string) => void;
}) {
 const n = daysIn(year, month);
 const index = useMemo(() => planIndex(plan), [plan]);
 const planned = useMemo(() => stores.filter(s => index.get(s.id, month)?.amount != null), [stores, index, month]);
 const notSplit = planned.filter(s => !index.get(s.id, month)?.day_method);
 const chosen = planned.filter(s => selected.has(s.id));
 const [scope, setScope] = useState<Scope>(chosen.length ? "sel" : notSplit.length ? "rest" : "all");
 const [method, setMethod] = useState<SplitMethod>("week");
 const [history, setHistory] = useState<number[] | null>(null);
 const [preset, setPreset] = useState<Preset>("typ");
 const [week, setWeek] = useState<number[]>(typicalWeek);
 // Bumped when a preset fills the inputs of the week anew.
 const [weekFill, setWeekFill] = useState(0);
 const [days, setDays] = useState<number[]>(() => holidayWeights(typicalWeek, year, month));
 const [file, setFile] = useState<{ name: string; coef: FileCoefficients } | null>(null);
 const [fileError, setFileError] = useState("");
 const [over, setOver] = useState(false);
 const [busy, setBusy] = useState(false);
 const [error, setError] = useState("");
 const input = useRef<HTMLInputElement>(null);
 // The days of the week from the sales of the network: the default when there is enough history.
 useEffect(() => {
  let active = true;
  loadWeekdays().then(w => { if (active && w.coef) { setHistory(w.coef); setPreset("hist"); setWeek(w.coef); setWeekFill(v => v + 1); setDays(holidayWeights(w.coef, year, month)); } }, () => {});
  return () => { active = false; };
 }, [year, month]);

 const scoped = scope === "sel" ? chosen : scope === "rest" ? notSplit : planned;
 const weightsOf = (id: string): number[] | null => method === "even" ? evenWeights(year, month) : method === "week" ? weekWeights(week, year, month) : method === "custom" ? days
  : file ? file.coef.byStore?.get(id) ?? file.coef.all : null;
 const ready = scoped.filter(s => { const w = weightsOf(s.id); return w && w.some(x => x > 0); });
 const without = method === "file" && file ? scoped.filter(s => !weightsOf(s.id)) : [];
 const replaced = ready.filter(s => index.get(s.id, month)?.day_method).length;

 // The network of the scope by day: what the split gives.
 const preview = (() => {
  if (!ready.length) return null;
  const sum = Array<number>(n).fill(0);
  for (const s of ready) distribute(index.get(s.id, month)?.amount ?? 0, weightsOf(s.id) ?? []).forEach((v, d) => { sum[d] += v; });
  const total = sum.reduce((a, v) => a + v, 0);
  if (!total) return null;
  const max = Math.max(...sum), avg = total / n;
  return { sum, total, max, avg, top: sum.indexOf(max) };
 })();

 function setPresetWeek(p: Preset) {
  const w = p === "hist" && history ? history : typicalWeek;
  setPreset(p); setWeek(w); setWeekFill(v => v + 1);
 }
 function typed(raw: string) { const v = amountOf(raw.trim()); return v === null || v < 0 ? 0 : v; }
 async function readCoefficients(f: File) {
  setFileError("");
  try {
   const sheet = await readSheet(f.name, new Uint8Array(await f.arrayBuffer()));
   const c = parseCoefficients(sheet, stores, year, month);
   if (!c.byStore && !c.all) { setFileError(`Не нашёл коэффициенты. Нужны столбцы с днями месяца (1…${n}) или строки «день — коэффициент» / «Пн — коэффициент».`); return; }
   setFile({ name: f.name, coef: c });
  } catch (e) { setFileError(`Не удалось прочитать файл: ${(e as Error).message}`); }
 }
 function drop(e: DragEvent) { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f && method === "file") void readCoefficients(f); }
 async function apply() {
  if (!ready.length) return;
  setBusy(true); setError("");
  try {
   await splitPlan(year, month, method, method === "week" ? week : null, ready.map(s => ({ store_id: s.id, weights: weightsOf(s.id) ?? [] })));
   onDone(`План на ${monthLower(month)} разложен по дням: ${ready.length === 1 ? ready[0].name : plural(ready.length, ["магазин", "магазина", "магазинов"])} · ${methodNames[method].toLowerCase()}`);
  } catch (e) { setError((e as Error).message); setBusy(false); }
 }

 const scopes: [Scope, string, number][] = [...(chosen.length ? [["sel", `Выбранные · ${chosen.length}`, chosen.length] as [Scope, string, number]] : []),
  ["all", `Все с планом · ${planned.length}`, planned.length], ["rest", `Не разложенные · ${notSplit.length}`, notSplit.length]];
 const methods: [SplitMethod, string][] = [["even", "Поровну на каждый день"], ["week", "Недельная динамика"], ["custom", "На каждый день месяца"], ["file", "Коэффициенты из Excel"]];
 const offset = weekdayOf(year, month, 1);

 return <Modal label="Разложить план по дням" title={`Разложить план на ${monthLower(month)} ${year} по дням`} icon="cal" width={900} busy={busy} onClose={onClose}
  onDragOver={e => { if (method === "file") { e.preventDefault(); setOver(true); } }} onDragLeave={() => setOver(false)} onDrop={drop}>
  <div className="sp-row"><span className="sp-fld in">Для кого:</span><div className="eq-seg" role="radiogroup" aria-label="Для кого">{scopes.map(([k, t, c]) =>
   <button key={k} type="button" role="radio" aria-checked={scope === k} className={scope === k ? "on" : ""} disabled={!c || busy} onClick={() => setScope(k)}>{t}</button>)}</div></div>
  <div className="sp-opts" role="radiogroup" aria-label="Способ">{methods.map(([k, d]) =>
   <button key={k} type="button" role="radio" aria-checked={method === k} className={`sp-opt${method === k ? " on" : ""}`} disabled={busy} onClick={() => setMethod(k)}><b>{methodNames[k]}</b><span>{d}</span></button>)}</div>
  {method === "even" && <div className="sp-note">Каждый день месяца получает 1/{n} плана. Подходит, когда динамики по дням нет или она неизвестна.</div>}
  {method === "week" && <>
   <div className="sp-row"><span className="sp-fld in">Коэффициенты дней недели:</span><div className="eq-seg">
    {history && <button type="button" className={preset === "hist" ? "on" : ""} onClick={() => setPresetWeek("hist")}>По продажам за 8 недель</button>}
    <button type="button" className={preset === "typ" ? "on" : ""} onClick={() => setPresetWeek("typ")}>Типовая неделя сети</button>
    <button type="button" className={preset === "" ? "on" : ""} disabled>Вручную</button></div></div>
   <div className="sp-wk">{weekNames.map((d, i) => <label key={d} className={i > 4 ? "we" : ""}>{d}<input className="sp-kin num" inputMode="decimal" defaultValue={coef(week[i])} key={`${weekFill}-${i}`}
    onChange={e => { const v = typed(e.target.value); setPreset(""); setWeek(w => w.map((x, j) => j === i ? v : x)); }} /></label>)}</div>
   <div className="sp-note">1,00 — средний день. Пятница 1,12 значит: в пятницу план на 12% больше среднего дня. Коэффициенты нормируются, сумма по дням всегда равна плану месяца.</div>
  </>}
  {method === "custom" && <>
   <div className="sp-row"><span className="sp-fld in">Коэффициент каждого дня:</span>
    <button type="button" className="eq-btn" onClick={() => setDays(holidayWeights(week, year, month))}>Заполнить по дням недели и праздникам</button>
    <button type="button" className="eq-btn" onClick={() => setDays(Array<number>(n).fill(1))}>Все = 1</button></div>
   <div className="sp-wk cu">{weekNames.map((d, i) => <span key={d} className={`wh${i > 4 ? " we" : ""}`}>{d}</span>)}{Array.from({ length: offset }, (_, i) => <span key={`x${i}`} />)}
    {days.map((x, d) => <label key={`${d}-${days.length}-${x}`} className={weekdayOf(year, month, d + 1) > 4 ? "we" : ""}><small className="num">{d + 1}</small>
     <input className="sp-kin num" inputMode="decimal" defaultValue={coef(x)} onBlur={e => { const v = typed(e.target.value); setDays(w => w.map((y, j) => j === d ? v : y)); }} /></label>)}</div>
  </>}
  {method === "file" && (!file ? <>
   <div className={`sp-drop${over ? " over" : ""}`}>
    <span className="sp-di"><Icon name="upload" /></span>
    <b>Перетащите файл с коэффициентами</b>
    <span>или <button type="button" className="sp-lnk" onClick={() => input.current?.click()}>выберите файл</button> · xlsx, csv</span>
    <span className="small">Подойдёт любой вид: <b>магазины × дни</b> (код, магазин, столбцы 1…{n}) — у каждого магазина свои коэффициенты; <b>день — коэффициент</b> или <b>Пн…Вс — коэффициент</b> — одни на все магазины.</span>
    <input ref={input} type="file" hidden accept=".xlsx,.csv" onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void readCoefficients(f); }} />
   </div>
   {fileError && <div className="sp-err">{fileError}</div>}
   <div><button type="button" className="sp-lnk" onClick={() => saveXlsx(`Коэффициенты по дням — ${monthLower(month)} ${year}.xlsx`, sheetName(year, month), coefficientRows(scoped.length ? scoped : planned, year, month, week), [8, 30, ...Array<number>(n).fill(7)])}>Скачать шаблон коэффициентов на {monthLower(month)}</button></div>
  </> : <>
   <div className="sp-file"><Icon name="sheet" className="sp-ic g" /><b>{file.name}</b><span className="dim">{file.coef.byStore ? `коэффициенты по магазинам: ${file.coef.byStore.size}` : file.coef.kind === "week" ? "по дням недели — одни на все магазины" : "по дням — одни на все магазины"}</span><span className="sp" /><button type="button" className="sp-lnk" onClick={() => setFile(null)}>Другой файл</button></div>
   {file.coef.unknown.length > 0 && <div className="sp-warn">Не распознаны строки: {file.coef.unknown.slice(0, 6).join(", ")}{file.coef.unknown.length > 6 ? ` и ещё ${file.coef.unknown.length - 6}` : ""} — пропущены.</div>}
  </>)}
  {preview ? <div className="sp-prevd">
   <div className="sp-bars" aria-hidden="true">{preview.sum.map((x, d) => <span key={d} className={weekdayOf(year, month, d + 1) > 4 ? "we" : ""} style={{ height: `${Math.max(2, x / preview.max * 100)}%` }} title={`${d + 1}: ${thousands(x)} тыс. ₽ · ×${coef(x / preview.avg)}`} />)}</div>
   <div className="sp-bl">{preview.sum.map((_, d) => <span key={d}>{d + 1}</span>)}</div>
   <div className="sp-note">{ready.length === 1 ? ready[0].name : `${ready.length} маг.`}: план {thousands(preview.total)} тыс. ₽ → средний день {thousands(preview.avg)}, самый большой — {preview.top + 1}-е: {thousands(preview.max)} тыс. ₽ (×{coef(preview.max / preview.avg)}). Сумма по дням = плану месяца.</div>
  </div> : method !== "file" || file ? <div className="sp-err">{scoped.length ? "Все коэффициенты равны нулю — разложить нечего." : "Для выбранных магазинов нет плана на месяц."}</div> : null}
  {without.length > 0 && <div className="sp-warn">В файле нет коэффициентов для {without.length} маг.: {without.slice(0, 8).map(s => s.name).join(", ")}{without.length > 8 ? "…" : ""} — их разбивка не изменится.</div>}
  {replaced > 0 && <div className="sp-warn">У {replaced} маг. разбивка уже есть — она будет заменена.</div>}
  {error && <p role="alert" className="eq-error">{error}</p>}
  <div className="sp-mft"><span className="sp" /><button type="button" className="eq-btn" disabled={busy} onClick={onClose}>Отмена</button>
   <button type="button" className="eq-btn pri" disabled={busy || !ready.length || !preview} onClick={() => void apply()}>{busy ? "Сохранение…" : `Разложить и сохранить · ${ready.length} маг.`}</button></div>
 </Modal>;
}
