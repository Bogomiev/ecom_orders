"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { editPlan, loadPlanDays, loadPlanLog, loadPlanYear } from "@/entities/sales-plan/api";
import {
 daySales, daysIn, delta, millions, moment, monthClosed, monthDative, monthGenitive, monthLower, monthNames, monthProgress, monthShort, networkDays, parseCellAmount,
 percent, planIndex, planTone, rubles, sumDays, thousands, weekdays,
 type PlanDayStore, type PlanDays, type PlanStore, type PlanUpload, type PlanYear,
} from "@/entities/sales-plan/model";
import { dayPlanRows, isSplitMethod, methodNames, sheetName } from "@/entities/sales-plan/split";
import { ManagerShell } from "../admin/manager-shell";
import { Help } from "../equipment/equipment-ui";
import { GenerateDialog } from "./generate-dialog";
import { ImportDialog } from "./import-dialog";
import { MotivationList } from "./motivation-page";
import { SplitDialog } from "./split-dialog";
import { Icon, Modal, saveXlsx } from "./ui";
import "./sales-plans.css";

// «Планы продаж» (from the «Планы продаж магазинов» prototype): the plans of the stores by month, uploaded from
// Excel — one file per month, a new upload replaces the month — or formed from another month by a coefficient. A plan
// is corrected right in its cell; a month opens by day (the sales of each day against its plan) and its plans are
// split by day. Past months are closed. For admins only (the shell refuses everyone else, RMS too).
export function SalesPlansPage() {
 const active = useSearchParams().get("section") === "motivation" ? "motivation" : "plans";
 return <ManagerShell active={active} title="Планы продаж">{() => active === "motivation" ? <MotivationList /> : <PlanTable />}</ManagerShell>;
}

const thisYear = () => new Date().getFullYear();
const LOCKED = "Прошедший месяц закрыт: править, формировать и раскладывать по дням нельзя. Загрузить план из Excel можно с отдельным подтверждением";
function useToast() {
 const [toast, setToast] = useState("");
 useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 2600); return () => clearTimeout(t); }, [toast]);
 return [toast, setToast] as const;
}
function YearSwitch({ year, onChange }: { year: number; onChange: (y: number) => void }) {
 const now = thisYear();
 return <div className="eq-seg" role="radiogroup" aria-label="Год">{[now - 1, now, now + 1].map(y => <button key={y} type="button" role="radio" aria-checked={y === year} className={y === year ? "on" : ""} onClick={() => onChange(y)}>{y}</button>)}</div>;
}
type Dialog = { kind: "import"; year: number; month: number } | { kind: "split" } | { kind: "generate" } | { kind: "log" } | null;

function PlanTable() {
 const [year, setYear] = useState(thisYear);
 const [month, setMonth] = useState(() => new Date().getMonth() + 1);
 // The chosen month opened by day (a click on the chosen month opens and closes it).
 const [expanded, setExpanded] = useState(false);
 const [data, setData] = useState<{ year: number; plan: PlanYear; previous: PlanYear } | null>(null);
 const [error, setError] = useState("");
 const [onlyMissing, setOnlyMissing] = useState(false);
 const [editing, setEditing] = useState<{ store: string; month: number } | null>(null);
 // The journal of the uploads opens by its button or by the old link (?section=log), which its closing drops.
 const byLink = useSearchParams().get("section") === "log", router = useRouter();
 const [dialog, setDialog] = useState<Dialog>(() => byLink ? { kind: "log" } : null);
 const [selected, setSelected] = useState<Set<string>>(() => new Set());
 const [toast, setToast] = useToast();
 const [version, setVersion] = useState(0);
 const reload = useCallback(() => setVersion(v => v + 1), []);
 const table = useRef<HTMLDivElement>(null);
 const [dayData, setDayData] = useState<{ key: string; days: PlanDays } | null>(null);
 const [dayError, setDayError] = useState("");
 const open = expanded ? month : null;
 useEffect(() => {
  let active = true;
  Promise.all([loadPlanYear(year), loadPlanYear(year - 1)])
   .then(([plan, previous]) => { if (active) { setData({ year, plan, previous }); setError(""); } }, (e: Error) => { if (active) setError(e.message); });
  return () => { active = false; };
 }, [year, version]);
 useEffect(() => {
  if (open === null) return;
  let active = true;
  loadPlanDays(year, open).then(days => { if (active) { setDayData({ key: `${year}-${open}`, days }); setDayError(""); } }, (e: Error) => { if (active) setDayError(e.message); });
  return () => { active = false; };
 }, [year, open, version]);
 const plan = data?.year === year ? data.plan : null;
 const index = useMemo(() => planIndex(plan), [plan]);
 const days = open !== null && dayData?.key === `${year}-${open}` ? dayData.days : null;
 const byStore = useMemo(() => new Map(days?.stores.map(s => [s.store_id, s])), [days]);
 const network = useMemo(() => days ? networkDays(days) : null, [days]);
 const dayCount = open !== null ? daysIn(year, open) : 0;
 const progress = open !== null && plan ? monthProgress({ year, month: open, days: dayCount, current: plan.current }) : { done: 0, today: 0 };
 // The chosen month stays in view when the table is wider than the page; a month opened by day comes to the left and
 // its head stays next to the column of the stores.
 useEffect(() => {
  const wrap = table.current, th = wrap?.querySelector<HTMLElement>("th.cur"), first = wrap?.querySelector<HTMLElement>("th.st"), head = wrap?.querySelector<HTMLElement>(".sp-exh");
  if (!wrap || !th) return;
  if (head && first) head.style.left = `${first.offsetWidth + 6}px`;
  if (open === month && first) wrap.scrollLeft = Math.max(0, th.offsetLeft - first.offsetWidth - 4);
  else if (th.offsetLeft + th.offsetWidth > wrap.scrollLeft + wrap.clientWidth) wrap.scrollLeft = th.offsetLeft + th.offsetWidth - wrap.clientWidth + 80;
 }, [plan, month, open]);
 const previous = useMemo(() => planIndex(data?.year === year ? data.previous : null), [data, year]);
 const [curYear, curMonth] = (plan?.current ?? "").split("-").map(Number);
 const closed = (m: number) => plan ? monthClosed(year, m, plan.current) : false;
 const stores = plan?.stores ?? [];
 const loaded = plan?.months[month - 1] ?? null;
 const missing = loaded ? stores.filter(s => index.get(s.id, month)?.amount == null) : [];
 const showMissing = onlyMissing && missing.length > 0;
 const rows = showMissing ? missing : stores;
 const sum = index.totals[month - 1], count = index.counts[month - 1];
 const prevMonth = month === 1 ? { y: year - 1, m: 12 } : { y: year, m: month - 1 };
 const prevSum = prevMonth.y === year ? (plan?.months[prevMonth.m - 1] ? index.totals[prevMonth.m - 1] : 0) : (data?.previous.months[prevMonth.m - 1] ? previous.totals[prevMonth.m - 1] : 0);
 const prevCount = prevMonth.y === year ? index.counts[prevMonth.m - 1] : previous.counts[prevMonth.m - 1];
 const lastYear = data?.previous.months[month - 1] ? previous.totals[month - 1] : 0;
 const compare = [prevSum ? `к ${monthDative[prevMonth.m - 1]}: ${delta(sum, prevSum)}` : "", lastYear ? `к ${year - 1}: ${delta(sum, lastYear)}` : ""].filter(Boolean).join(" · ");
 const label = `${monthLower(month)}${year !== thisYear() ? ` ${year}` : ""}`;
 // The plans of a month and how many of them are split by day.
 const planned = (m: number) => plan ? plan.plans.filter(p => p.month === m && p.amount !== null) : [];
 const split = (m: number) => planned(m).filter(p => p.day_method).length;
 const status = (m: number): [string, string] => !plan?.months[m - 1] ? ["no", "нет"] : planned(m).length && split(m) === planned(m).length ? ["dd", "по дням"] : ["ok", "загружен"];
 // A month opens by day when it has a plan or has begun (the sales of its days).
 const canOpen = (m: number) => Boolean(plan?.months[m - 1]) || year * 12 + m <= curYear * 12 + curMonth;
 const selectedPlanned = stores.filter(s => selected.has(s.id) && index.get(s.id, month)?.amount != null);
 const selectedSplit = selectedPlanned.filter(s => index.get(s.id, month)?.day_method);

 function chooseMonth(m: number) {
  setEditing(null);
  if (m === month) { setExpanded(e => !e); return; }
  setMonth(m);
  setExpanded(canOpen(m));
 }
 function toggle(id: string, on: boolean) { setSelected(s => { const n = new Set(s); if (on) n.add(id); else n.delete(id); return n; }); }
 const allChecked = rows.length > 0 && rows.every(s => selected.has(s.id)), someChecked = rows.some(s => selected.has(s.id));
 function toggleAll(on: boolean) { setSelected(s => { const n = new Set(s); rows.forEach(r => on ? n.add(r.id) : n.delete(r.id)); return n; }); }

 async function save(store: PlanStore, m: number, raw: string) {
  setEditing(null);
  const old = index.get(store.id, m)?.amount ?? null;
  const amount = parseCellAmount(raw);
  if (amount === undefined) { setToast("Введите сумму плана в тыс. ₽"); return; }
  if (amount === old) return;
  try {
   await editPlan(year, m, store.id, amount);
   setToast(`${store.name}, ${monthLower(m)} ${year}: ${old !== null ? thousands(old) : "нет"} → ${amount !== null ? thousands(amount) : "нет"} тыс. ₽`);
   reload();
  } catch (e) { setToast((e as Error).message); }
 }
 // The plans by day of the chosen month to Excel: the stores split by day (the chosen ones when some are chosen).
 async function exportDays() {
  try {
   const d = days && open === month ? days : await loadPlanDays(year, month);
   const list = new Map(d.stores.map(s => [s.store_id, s]));
   const out = stores.filter(s => !selected.size || selected.has(s.id)).flatMap(s => {
    const x = list.get(s.id), amount = index.get(s.id, month)?.amount;
    return x?.plan && isSplitMethod(x.method) && amount != null ? [{ store: s, amount, method: x.method, plan: x.plan }] : [];
   });
   if (!out.length) { setToast("Нет разложенных по дням магазинов для выгрузки"); return; }
   saveXlsx(`План продаж по дням — ${monthLower(month)} ${year}.xlsx`, sheetName(year, month), dayPlanRows(year, month, out), [8, 30, 14, 18, ...Array<number>(daysIn(year, month)).fill(11)]);
  } catch (e) { setToast((e as Error).message); }
 }
 const openSplit = () => { if (closed(month)) { setToast(`${monthNames[month - 1]} ${year} — прошедший месяц, раскладывать по дням нельзя`); return; } setDialog({ kind: "split" }); };
 const openGenerate = () => { if (closed(month)) { setToast(`${monthNames[month - 1]} ${year} — прошедший месяц, формировать план нельзя`); return; } setDialog({ kind: "generate" }); };
 const done = (text: string) => { setDialog(null); setToast(text); reload(); };

 // The days of the opened month for a store (nothing in the month: dashes; not loaded yet: one cell).
 function dayCellsOf(s: PlanDayStore | undefined, m: number) {
  if (!days) return <td className="dl dim" colSpan={dayCount + 1}>{dayError || "Загрузка…"}</td>;
  if (!s) return <DayCells year={year} month={m} count={dayCount} progress={progress} fact={null} retail={null} ecom={null} plan={null} />;
  return <DayCells year={year} month={m} count={dayCount} progress={progress} fact={s.retail.map((_, d) => daySales(s, d))} retail={s.retail} ecom={s.ecom} plan={s.plan} method={s.method} />;
 }
 const rowSpan = open !== null ? 2 : undefined;

 return <>
  <div className="eq-head"><div><h1>Планы по месяцам <Help>
   <p>Планы продаж торговых точек по месяцам, суммы в тыс. ₽. План загружается из Excel — один файл на один месяц, повторная загрузка заменяет план месяца целиком.</p>
   <ul className="sp-legend">
    <li><i className="sel" />выбранный месяц — по нему считаются плитки; выбрать — щелчок по заголовку месяца</li>
    <li><b className="sp-dot">•</b> текущий месяц</li>
    <li><i className="miss" />магазин без плана на выбранный месяц</li>
    <li><i className="man" />исправлено вручную — наведите, чтобы увидеть сумму из файла</li>
    <li><b className="sp-no">нет</b> — магазина не было в файле · <b>—</b> план не загружен</li>
    <li>Щелчок по сумме — исправить: Enter — сохранить, Esc — отменить, пусто — убрать план. Сумму можно ввести в тыс. ₽ или целиком.</li>
    <li><b>Щелчок по месяцу</b> — развернуть его по дням, повторный щелчок — свернуть. В заголовке раскрытого месяца — «Разложить по дням» (равномерно, по дням недели, свои коэффициенты или из Excel) и выгрузка плана по дням в Excel.</li>
    <li>Дни: «Факт» — продажи с 1-го числа, дальше — продажи каждого дня (магазин и e-com по дате доставки) в тыс. ₽, выходные на сером фоне. Цвет — к плану дня: <b className="sp-good">выполнен</b>, <b className="sp-warn-t">от 90%</b>, <b className="sp-bad">меньше</b>; сегодня в рамке — день ещё идёт; у будущих дней — <i className="sp-fut">план дня</i>. Подробности — при наведении.</li>
    <li>План дня — по разбивке, если план разложен по дням; иначе по периодам файла плана или план месяца поровну на дни. Сумма по дням всегда равна плану месяца; если план месяца исправят или загрузят заново, дни пересчитаются пропорционально.</li>
    <li><b>Прошедшие месяцы закрыты</b> (замок у месяца): править суммы, формировать и раскладывать по дням нельзя. Загрузить план из Excel можно, но после проверки файла нужно отдельное подтверждение.</li>
    <li><b>Сформировать</b> — план текущего или будущего месяца как коэффициент от другого месяца (например, ноябрь ×1,05); коэффициент можно поменять у отдельного магазина.</li>
    <li><b>Галочки у магазинов</b> — выбрать магазины; над таблицей появится панель: сформировать план, разложить по дням, выгрузить дни в Excel — только для выбранных.</li>
   </ul>
  </Help></h1></div></div>
  {error && <p role="alert" className="eq-error">{error}</p>}
  <div className="eq-tiles">
   <div className={`eq-tile${loaded ? "" : " w"}`}><span className="l">План сети · {monthNames[month - 1]} {year}</span><span className="v num">{loaded ? millions(sum) : "—"}</span><span className="s">{loaded ? `млн ₽${compare ? ` · ${compare}` : ""}` : "план на месяц не загружен"}</span></div>
   <div className="eq-tile"><span className="l">Магазинов · {monthLower(month)}</span><span className="v num">{stores.length}</span><span className="s">{loaded ? `с планом ${count}${missing.length ? ` · без плана: ${missing.length}` : ""}` : "плана пока нет"}</span></div>
   <div className="eq-tile"><span className="l">Средний план на магазин</span><span className="v num">{loaded && count ? thousands(sum / count) : "—"}</span><span className="s">{loaded && count ? `тыс. ₽${prevSum && prevCount ? ` · к ${monthDative[prevMonth.m - 1]}: ${delta(sum / count, prevSum / prevCount)}` : ""}` : "план на месяц не загружен"}</span></div>
  </div>
  <div className="eq-card">
   <div className="sp-bar">
    <YearSwitch year={year} onChange={y => { setYear(y); setOnlyMissing(false); setEditing(null); setExpanded(false); }} />
    <div className="eq-seg" role="radiogroup" aria-label="Фильтр магазинов">
     <button type="button" role="radio" aria-checked={!showMissing} className={showMissing ? "" : "on"} onClick={() => setOnlyMissing(false)}>Все</button>
     <button type="button" role="radio" aria-checked={showMissing} className={showMissing ? "on" : ""} disabled={!missing.length} onClick={() => setOnlyMissing(true)}>Без плана на {label}{missing.length > 0 && <b className="sp-cnt num">{missing.length}</b>}</button>
    </div>
    <span className="sp" />
    <button type="button" className="eq-btn" title="Все загрузки, сформированные планы и ручные правки за год" onClick={() => setDialog({ kind: "log" })}><Icon name="history" />Журнал загрузок</button>
    <button type="button" className="eq-btn" disabled={!plan || closed(month)} title={closed(month) ? `${monthNames[month - 1]} ${year} — прошедший месяц, формировать план нельзя` : `Сформировать план на ${monthLower(month)} ${year} как коэффициент от другого месяца`} onClick={openGenerate}><Icon name="stats" />Сформировать</button>
    <button type="button" className="eq-btn pri" disabled={!plan} title={`${loaded ? "Загрузить заново" : "Загрузить"} план на ${monthLower(month)} ${year}`} onClick={() => setDialog({ kind: "import", year, month })}><Icon name="upload" />Загрузить из Excel</button>
   </div>
   {selected.size > 0 && <div className="sp-selbar">
    <b>Выбрано: {selected.size}</b><button type="button" className="sp-lnk" onClick={() => setSelected(new Set())}>снять выбор</button><span className="sp" />
    {closed(month) && <span className="sp-lockt" title={LOCKED}><Icon name="lock" />{monthLower(month)} — месяц закрыт</span>}
    <button type="button" className="eq-btn sm" disabled={closed(month)} title={`Сформировать план на ${monthLower(month)} ${year} для выбранных`} onClick={openGenerate}><Icon name="stats" />Сформировать</button>
    <button type="button" className="eq-btn sm" disabled={closed(month) || !selectedPlanned.length} title={selectedPlanned.length ? undefined : "У выбранных нет плана на месяц"} onClick={openSplit}><Icon name="cal" />Разложить по дням</button>
    <button type="button" className="eq-btn sm" disabled={!selectedSplit.length} onClick={() => void exportDays()}><Icon name="download" />Дни в Excel</button>
   </div>}
   {!plan && !error ? <p className="eq-empty">Загрузка…</p> : <div ref={table} className="eq-tw sp-tw"><table className="eq-t sp-grid">
    <thead><tr><th className="st" rowSpan={rowSpan}><label className="sp-stl"><input type="checkbox" className="sp-ck" aria-label="Выбрать все магазины в списке" checked={allChecked} ref={el => { if (el) el.indeterminate = someChecked && !allChecked; }} onChange={e => toggleAll(e.target.checked)} /><span>Магазин <span className="dim">· тыс. ₽</span></span></label></th>
     {monthShort.map((name, i) => {
      const m = i + 1, upload = plan?.months[i], now = year === curYear && m === curMonth, lock = closed(m), [sc, sl] = status(m);
      const dot = now && <span className="sp-dot"> •</span>;
      if (m === open) {
       const total = planned(m).length, n = split(m);
       return <th key={m} className="m cur exp" colSpan={dayCount + 2}><div className="sp-exh">
        <button type="button" className="sp-mh" aria-expanded="true" title="Свернуть дни" onClick={() => chooseMonth(m)}><b>{lock && <Icon name="lock" className="sp-lk" />}{monthNames[i]}{dot} <Icon name="collapse" className="sp-lk" /></b><small className={sc}>{sl}</small></button>
        <span className="u">{total ? `по дням разложено ${n} из ${total}` : "плана на месяц нет — видны продажи по дням"}</span>
        {lock ? <span className="sp-lockt" title={LOCKED}><Icon name="lock" />месяц закрыт</span>
         : <button type="button" className="eq-btn sm" disabled={!total} onClick={openSplit}><Icon name="cal" />Разложить по дням</button>}
        <button type="button" className="eq-btn sm" disabled={!n} title="Выгрузить план по дням в Excel" onClick={() => void exportDays()}><Icon name="download" />В Excel</button>
       </div></th>;
      }
      return <th key={m} className={`m${m === month ? " cur" : ""}`} rowSpan={rowSpan}><button type="button" className="sp-mh" aria-pressed={m === month}
       title={`${monthNames[i]} ${year}${now ? " (текущий месяц)" : ""}: ${upload ? `план загружен ${moment(upload.at)}, ${upload.user || "—"}, «${upload.file}»` : "план не загружен"}${lock ? ". Прошедший месяц закрыт" : ""}. Щелчок — ${canOpen(m) ? "развернуть по дням" : "показать в плитках"}`} onClick={() => chooseMonth(m)}>
       <b>{lock && <Icon name="lock" className="sp-lk" />}{name}{dot}</b><small className={sc}>{sl}</small></button></th>;
     })}</tr>
     {open !== null && <tr><th className="m cur mh2">Месяц</th><DayHeads year={year} month={open} count={dayCount} today={progress.today} /></tr>}
    </thead>
    <tbody>{rows.map(store => {
     const np = Boolean(loaded) && index.get(store.id, month)?.amount == null, on = selected.has(store.id);
     return <tr key={store.id} className={`${np ? "np" : ""}${on ? " sl" : ""}`}>
      <td className="st"><label className="sp-stl"><input type="checkbox" className="sp-ck" checked={on} aria-label={`Выбрать ${store.name}`} onChange={e => toggle(store.id, e.target.checked)} /><span>{store.name}</span></label>{np && <span className="eq-chip c">без плана</span>}</td>
      {monthShort.map((_, i) => {
       const m = i + 1, cur = m === month ? " cur" : "", lock = closed(m);
       const dayTds = m === open ? dayCellsOf(byStore.get(store.id), m) : null;
       if (!plan?.months[i]) return <Fragment key={m}><td className={`m e${cur}`}>—</td>{dayTds}</Fragment>;
       const p = index.get(store.id, m), edited = Boolean(p?.edited_at);
       if (editing?.store === store.id && editing.month === m) return <Fragment key={m}><td className={`m edit${cur}`}><CellInput value={p?.amount ?? null} onDone={(raw, ok) => ok ? void save(store, m, raw) : setEditing(null)} /></td>{dayTds}</Fragment>;
       const tip = edited ? `Исправлено вручную ${moment(p?.edited_at ?? "")}, ${p?.edited_by || "—"}. Из файла: ${p?.file_amount != null ? `${rubles(p.file_amount)} ₽` : "не было"}.`
        : p?.amount != null ? `${rubles(p.amount)} ₽.` : "Магазина не было в файле.";
       // The periods of the file: what a day of each period is planned at (the share of the plan in force).
       const total = p?.periods?.reduce((a, x) => a + x.amount, 0) ?? 0;
       const perDay = p?.amount != null && total > 0 && !p.day_method ? `\nПо дням: ${p.periods!.map(x => `${x.from}–${x.to}: ${rubles(p.amount! * x.amount / total / (x.to - x.from + 1))} ₽ в день`).join("; ")}` : "";
       const splitTip = p?.day_method && isSplitMethod(p.day_method) ? `\nРазложен по дням: ${methodNames[p.day_method].toLowerCase()}` : "";
       const edit = () => { if (!lock) setEditing({ store: store.id, month: m }); };
       return <Fragment key={m}><td className={`m num${lock ? "" : " ed"}${p?.amount == null ? " miss" : ""}${edited ? " man" : ""}${cur}`} tabIndex={lock ? undefined : 0}
        title={`${tip}${lock ? " Прошедший месяц закрыт" : " Щелчок — исправить"}${perDay}${splitTip}`}
        onClick={edit} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); edit(); } }}>
        {p?.amount != null ? thousands(p.amount) : "нет"}</td>{dayTds}</Fragment>;
      })}
     </tr>;
    })}
     {!rows.length && plan && <tr><td className="st dim" colSpan={13 + (open !== null ? dayCount + 1 : 0)}>Нет магазинов</td></tr>}
    </tbody>
    <tfoot><tr><td className="st">Итого по сети</td>{monthShort.map((_, i) => <Fragment key={i}><td className={`m num${i + 1 === month ? " cur" : ""}${plan?.months[i] ? "" : " e"}`}>{plan?.months[i] ? thousands(index.totals[i]) : "—"}</td>
     {i + 1 === open && (network ? <DayCells year={year} month={i + 1} count={dayCount} progress={progress} fact={network.fact} retail={network.retail} ecom={network.ecom} plan={days?.stores.some(s => s.plan) ? network.plan : null} />
      : <td className="dl dim" colSpan={dayCount + 1}>{dayError || "Загрузка…"}</td>)}</Fragment>)}</tr></tfoot>
   </table></div>}
  </div>
  {dialog?.kind === "import" && plan && <ImportDialog stores={stores} initial={dialog} onClose={() => setDialog(null)} onDone={(y, m, text) => { setDialog(null); setYear(y); setMonth(m); setToast(text); reload(); }} />}
  {dialog?.kind === "split" && plan && <SplitDialog year={year} month={month} plan={plan} stores={stores} selected={selected} onClose={() => setDialog(null)} onDone={done} />}
  {dialog?.kind === "log" && <PlanLog year={year} onClose={() => { setDialog(null); if (byLink) router.replace("/sales-plans"); }} />}
  {dialog?.kind === "generate" && data && <GenerateDialog year={year} month={month} years={[data.plan, data.previous]} stores={stores} selected={selected} onClose={() => setDialog(null)} onDone={done} />}
  {toast && <div className="eq-toast" role="status">{toast}</div>}
 </>;
}

const isWeekend = (year: number, month: number, day: number) => { const wd = new Date(year, month - 1, day).getDay(); return wd === 0 || wd === 6; };

// The heads of the days of an opened month: the sales since the 1st, then the days with their weekdays.
function DayHeads({ year, month, count, today }: { year: number; month: number; count: number; today: number }) {
 return <>
  <th className="dsum" title="Продажи с 1-го числа (магазин и e-com)"><b>Факт</b><small>с 1-го</small></th>
  {Array.from({ length: count }, (_, d) => {
   const wd = new Date(year, month - 1, d + 1).getDay();
   return <th key={d} className={`d${wd === 0 || wd === 6 ? " we" : ""}${d + 1 === today ? " now" : ""}`} title={`${d + 1} ${monthGenitive[month - 1]} ${year}, ${weekdays[wd]}${d + 1 === today ? " — сегодня" : ""}`}><b>{d + 1}</b><small>{weekdays[wd]}</small></th>;
  })}
 </>;
}

// The days of an opened month for a store or the network: the sales since the 1st (rated by the plan of the days
// that are over), the sales of each day that is over (rated by its plan), today (still going) and the plans of the
// days to come. null sales: nothing in the month.
function DayCells({ year, month, count, progress, fact, retail, ecom, plan, method }: { year: number; month: number; count: number; progress: { done: number; today: number }; fact: number[] | null; retail: number[] | null; ecom: number[] | null; plan: number[] | null; method?: string }) {
 const sold = progress.done + (progress.today ? 1 : 0);
 const total = sumDays(fact, sold), doneFact = sumDays(fact, progress.done), donePlan = sumDays(plan, progress.done), monthPlan = sumDays(plan, count);
 const how = isSplitMethod(method) ? ` · ${methodNames[method].toLowerCase()}` : "";
 const sumTip = [`Продажи с 1-го${progress.today ? " по сегодня" : ""}: ${rubles(total)} ₽`,
  monthPlan ? `План месяца: ${rubles(monthPlan)} ₽ — выполнено ${percent(total, monthPlan)}` : "Плана на месяц нет",
  donePlan ? `По вчера: ${rubles(doneFact)} ₽ при плане ${rubles(donePlan)} ₽ (${percent(doneFact, donePlan)})` : ""].filter(Boolean).join("\n");
 return <>
  <td className={`dsum num ${progress.done ? planTone(doneFact, donePlan) : ""}`} title={sumTip}>{fact || plan ? thousands(total) : "—"}</td>
  {Array.from({ length: count }, (_, d) => {
   const day = `${d + 1} ${monthGenitive[month - 1]}`, p = plan?.[d], f = fact?.[d] ?? 0, we = isWeekend(year, month, d + 1) ? " we" : "";
   if (d >= sold) return <td key={d} className={`d num fut${we}`} title={p ? `${day}: план дня ${rubles(p)} ₽${how}` : `${day}: плана нет`}>{p ? thousands(p) : ""}</td>;
   if (!fact) return <td key={d} className={`d e${we}`}>—</td>;
   const now = d + 1 === progress.today;
   const tip = [`${day}${now ? " — сегодня, день ещё идёт" : ""}`, `Продажи: ${rubles(f)} ₽ (магазин ${rubles(retail?.[d] ?? 0)} ₽, e-com ${rubles(ecom?.[d] ?? 0)} ₽)`,
    p ? `План дня: ${rubles(p)} ₽ — ${percent(f, p)}${how}` : "Плана нет"].join("\n");
   return <td key={d} className={`d num${we}${now ? " now" : ` ${planTone(f, p)}`}`} title={tip}>{thousands(f)}</td>;
  })}
 </>;
}

// The editor of a cell: Enter saves, Esc cancels, leaving the cell saves.
function CellInput({ value, onDone }: { value: number | null; onDone: (raw: string, save: boolean) => void }) {
 const done = useRef(false);
 const finish = (raw: string, save: boolean) => { if (done.current) return; done.current = true; onDone(raw, save); };
 return <input className="sp-cin" inputMode="decimal" autoComplete="off" aria-label="План, тыс. ₽" autoFocus defaultValue={value !== null ? String(Math.round(value / 1000)) : ""}
  onFocus={e => e.target.select()} onBlur={e => finish(e.target.value, true)}
  onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => { if (e.key === "Enter") { e.preventDefault(); finish(e.currentTarget.value, true); } else if (e.key === "Escape") { e.preventDefault(); finish("", false); } }} />;
}

// The journal of a year: uploads (the last one of a month is in force), plans formed from another month and edits
// by hand; an upload for a closed month shows its reason.
function PlanLog({ year: initial, onClose }: { year: number; onClose: () => void }) {
 const [year, setYear] = useState(initial);
 const [data, setData] = useState<{ year: number; list: PlanUpload[] } | null>(null);
 const [error, setError] = useState("");
 useEffect(() => {
  let active = true;
  loadPlanLog(year).then(list => { if (active) { setData({ year, list }); setError(""); } }, (e: Error) => { if (active) setError(e.message); });
  return () => { active = false; };
 }, [year]);
 const list = data?.year === year ? data.list : null;
 return <Modal label="Журнал загрузок" title={<>Журнал загрузок <Help><p>Все загрузки планов из Excel, сформированные планы и ручные правки за год. Действует последняя загрузка по месяцу, предыдущие помечены как заменённые. Загрузка за прошедший месяц отмечена «задним числом», причина — при наведении.</p></Help></>} icon="history" width={1100} onClose={onClose}>
  {error && <p role="alert" className="eq-error">{error}</p>}
  <div className="eq-card">
   <div className="sp-bar"><YearSwitch year={year} onChange={setYear} /></div>
   {!list ? <p className="eq-empty">{error ? "" : "Загрузка…"}</p> : !list.length ? <p className="eq-empty">За {year} год загрузок нет</p> : <div className="eq-tw"><table className="eq-t">
    <thead><tr><th>Когда</th><th>План на</th><th>Файл</th><th className="r">Магазинов</th><th className="r">Сумма, ₽</th><th>Кто</th><th>Статус</th></tr></thead>
    <tbody>{list.map(e => <tr key={e.id}>
     <td className="num">{moment(e.at)}</td><td>{monthNames[e.month - 1]} {e.year}</td>
     <td>{e.kind === "edit" ? <><span className="dim">Ручная правка · </span>{e.store_name || "магазин удалён"}: {e.old_amount !== null ? thousands(e.old_amount) : "нет"} → {e.new_amount !== null ? thousands(e.new_amount) : "нет"} тыс. ₽</> : e.file}
      {e.retro && <span className="eq-chip c sp-tag" title={e.reason ? `Причина: ${e.reason}` : "Причина не указана"}>задним числом</span>}</td>
     <td className="r num">{e.kind === "edit" ? 1 : e.stores}</td>
     <td className="r num">{e.kind === "edit" ? e.new_amount !== null ? rubles(e.new_amount) : "—" : rubles(e.amount)}</td>
     <td>{e.user || "—"}</td>
     <td>{e.kind === "edit" ? <span className="eq-chip w">Правка</span> : e.active ? <span className="eq-chip g">Действует</span> : <span className="eq-chip">Заменён</span>}</td>
    </tr>)}</tbody>
   </table></div>}
  </div>
 </Modal>;
}
