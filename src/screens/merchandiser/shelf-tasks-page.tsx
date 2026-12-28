"use client";

import { useEffect, useMemo, useState } from "react";
import { formatDate } from "@/entities/markdown/model";
import { loadShelfLifeTasks } from "@/entities/shelf-life/api";
import { isLateTask, taskState, taskStateOrder, taskStates, type ShelfLifeTaskRow, type ShelfLifeTasks } from "@/entities/shelf-life/model";
import { Drawer } from "../equipment/drawer";
import { Help } from "../equipment/equipment-ui";
import "./shelf-life.css";

const periods: [number, string][] = [[0, "Сегодня"], [6, "Неделя"], [29, "Месяц"]];

// «АРМ товароведа» → «Результаты заданий» (from the prototype): how the stores do the task «Контроль сроков годности» — the
// last task of every store with its status and results; a store opens its tasks of the period.
export function ShelfTasksPage() {
 const [days, setDays] = useState(6);
 const [version, setVersion] = useState(0);
 const [data, setData] = useState<ShelfLifeTasks | null>(null);
 const [error, setError] = useState("");
 const [query, setQuery] = useState("");
 const [openStore, setOpenStore] = useState<string | null>(null);
 useEffect(() => {
  let alive = true;
  loadShelfLifeTasks(days).then(v => { if (alive) { setData(v); setError(""); } }).catch((e: Error) => { if (alive) setError(e.message); });
  return () => { alive = false; };
 }, [days, version]);
 const tasks = useMemo(() => data?.tasks ?? [], [data]);
 const today = data?.today ?? "", due = data?.task_due ?? "12:00";
 const last = useMemo(() => { const m = new Map<string, ShelfLifeTaskRow>(); for (const t of tasks) if (!m.has(t.store_id)) m.set(t.store_id, t); return [...m.values()]; }, [tasks]);
 const q = query.trim().toLowerCase();
 const rows = last.filter(t => !q || `${t.store_code} ${t.store_name}`.toLowerCase().includes(q)).sort((a, b) => taskStateOrder[taskState(a, today)] - taskStateOrder[taskState(b, today)] || a.store_name.localeCompare(b.store_name, "ru"));
 const sum = (k: "items" | "checked" | "expired" | "return" | "markdown" | "writeoff") => tasks.reduce((s, t) => s + t[k], 0);
 const done = tasks.filter(t => t.status === "completed"), ontime = done.filter(t => !isLateTask(t, due));
 const open = openStore ? tasks.filter(t => t.store_id === openStore) : [];
 return <div className="sl-page">
  <div className="eq-head"><div><h1>Результаты заданий <Help>
   <p>Как магазины выполняют задание «Контроль сроков годности»: статус, начало и окончание, проверенные позиции, найденная просрочка и заявки. Щелчок по магазину — все его задания за период.</p>
   <p>Что попадает в задание, задаётся в разделе «Правила и сроки», до какого времени его выполнить — там же, за шестерёнкой.</p>
  </Help></h1><p>Контроль сроков годности в магазинах</p></div>
   <span className="sp" /><button type="button" className="eq-btn" onClick={() => setVersion(v => v + 1)}>Обновить</button></div>
  <div className="eq-toolbar"><div className="eq-seg" role="radiogroup" aria-label="Период">{periods.map(([d, l]) => <button key={d} type="button" role="radio" aria-checked={days === d} className={days === d ? "on" : ""} onClick={() => setDays(d)}>{l}</button>)}</div>
   <input type="search" className="eq-inp eq-search" placeholder="Найти магазин" aria-label="Найти магазин" value={query} onChange={e => setQuery(e.target.value)} /></div>
  {error && <p role="alert" className="eq-error">{error}</p>}
  {data && <div className="eq-tiles">
   <div className={`eq-tile${done.length < tasks.length ? " w" : ""}`}><span className="l">Заданий выполнено</span><span className="v">{done.length} / {tasks.length}</span><span className="s">в срок до {due} — {ontime.length}{tasks.length ? ` (${Math.round(ontime.length / tasks.length * 100)}%)` : ""}</span></div>
   <div className="eq-tile"><span className="l">Позиций проверено</span><span className="v">{sum("checked")}</span><span className="s">из {sum("items")} в заданиях</span></div>
   <div className={`eq-tile${sum("expired") ? " c" : ""}`}><span className="l">Просрочка на полке</span><span className="v">{sum("expired")}</span><span className="s">дат с истёкшим сроком</span></div>
   <div className="eq-tile"><span className="l">Заявки из заданий</span><span className="v">{sum("return") + sum("markdown") + sum("writeoff")}</span><span className="s">возврат {sum("return")} · уценка {sum("markdown")} · списание {sum("writeoff")}</span></div>
  </div>}
  <div className="eq-card"><div className="eq-tw"><table className="eq-t sl-t">
   <thead><tr><th>Магазин</th><th>Последнее задание</th><th>Статус</th><th className="r">Начало</th><th className="r">Окончание</th><th className="r">Проверено</th><th className="r">Просрочка</th><th className="r">К возврату</th><th className="r">На уценку</th><th className="r">К списанию</th></tr></thead>
   <tbody>{rows.map(t => <tr key={t.task_id} className={`row${openStore === t.store_id ? " selrow" : ""}`} tabIndex={0} onClick={() => setOpenStore(t.store_id)} onKeyDown={e => { if (e.key === "Enter") setOpenStore(t.store_id); }}>
    <td className="nm"><b>{t.store_code}</b><small>{t.store_name}</small></td>
    <td className="nm"><b className="num">{formatDate(t.date)}</b><small>{t.manual ? "вне графика" : "по графику"}</small></td>
    <td className="nm"><StateChip t={t} today={today} due={due} /></td>
    <TaskCells t={t} />
   </tr>)}</tbody>
  </table>{data === null && !error ? <p role="status" className="eq-empty">Загрузка…</p> : data && !rows.length && <p className="eq-empty">{q ? "Магазин не найден" : "Заданий «Контроль сроков годности» за период нет — задайте расписание типа задания в администрировании"}</p>}</div></div>
  {openStore && open.length > 0 && <Drawer title={open[0].store_name} label="Задания магазина" onClose={() => setOpenStore(null)} head={<div className="sl-dsub">{open[0].store_code} · заданий за период: {open.length}</div>}>
   <table className="eq-t sl-t"><thead><tr><th>День</th><th>Статус</th><th className="r">Начало</th><th className="r">Окончание</th><th className="r">Проверено</th><th className="r">Просрочка</th><th className="r">Возврат</th><th className="r">Уценка</th><th className="r">Списание</th></tr></thead>
    <tbody>{open.map(t => <tr key={t.task_id}><td className="nm"><b className="num">{formatDate(t.date)}</b><small>{t.manual ? "вне графика" : "по графику"}</small></td><td className="nm"><StateChip t={t} today={today} due={due} /></td><TaskCells t={t} /></tr>)}</tbody></table>
  </Drawer>}
 </div>;
}
function StateChip({ t, today, due }: { t: ShelfLifeTaskRow; today: string; due: string }) {
 const s = taskState(t, today), [label, cls] = taskStates[s];
 return <><span className={`eq-chip ${cls}`}>{label}</span>{isLateTask(t, due) && <small className="warn">после {due}</small>}</>;
}
function TaskCells({ t }: { t: ShelfLifeTaskRow }) {
 const v = (n: number) => n || <span className="dim">—</span>;
 return <>
  <td className="r num">{t.started || "—"}</td><td className="r num">{t.finished ? t.finished.slice(11) : "—"}</td>
  <td className="r num">{t.checked} / {t.items}</td><td className={`r num${t.expired ? " crit" : ""}`}>{v(t.expired)}</td>
  <td className="r num">{v(t.return)}</td><td className="r num">{v(t.markdown)}</td><td className="r num">{v(t.writeoff)}</td>
 </>;
}
