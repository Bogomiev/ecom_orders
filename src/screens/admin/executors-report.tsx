"use client";

import { useEffect, useState, type ReactNode } from "react";
import { loadExecutors } from "@/entities/executor/api";
import { hoursText, lastMonth, periodError, personMatches, sortBy, thisMonth, type ExecutorKind, type Executors, type Period } from "@/entities/executor/model";
import { shortDay } from "@/entities/temperature/model";

const kinds: [ExecutorKind, string][] = [["sellers", "Продавцы"], ["pickers", "Сборщики"], ["technicians", "Мастера"]];
const PAGE = 100;
const whole = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });
const storesText = (list: string[]) => list.length > 2 ? `${list.slice(0, 2).join(", ")} и ещё ${list.length - 2}` : list.join(", ") || "—";

// «Результаты»: what the sellers, the pickers of the warehouse and the technicians did for a period.
export function ExecutorsReport() {
 const [kind, setKind] = useState<ExecutorKind>("sellers"), [period, setPeriod] = useState<Period | null>(null), [query, setQuery] = useState("");
 const [data, setData] = useState<Executors | null>(null), [error, setError] = useState("");
 const wrong = period ? periodError(period) : "";
 useEffect(() => {
  if (wrong) return;
  let active = true;
  loadExecutors(period).then(v => { if (active) { setData(v); setError(""); } }, (e: Error) => { if (active) setError(e.message); });
  return () => { active = false; };
 }, [period, wrong]);
 const shown = period ?? (data ? { from: data.from, to: data.to } : { from: "", to: "" });
 // The counts and the rows are of the period loaded last: till the new one comes they are dimmed.
 const stale = data !== null && (data.from !== shown.from || data.to !== shown.to) && !error;
 const quick = (label: string, p: Period) => { const on = shown.from === p.from && shown.to === p.to; return <button type="button" className={on ? "on" : ""} aria-pressed={on} onClick={() => setPeriod(p)}>{label}</button>; };
 const pick = (k: ExecutorKind) => { setKind(k); setQuery(""); };
 return <>
  <div className="eq-toolbar"><div className="eq-seg" role="group" aria-label="Кого показать">{kinds.map(([k, l]) => <button key={k} type="button" className={kind === k ? "on" : ""} aria-pressed={kind === k} onClick={() => pick(k)}>{l}{data && <span className="num">{data[k].length}</span>}</button>)}</div>
   {data && <div className="eq-seg" role="group" aria-label="Период">{quick("Этот месяц", thisMonth(data.today))}{quick("Прошлый месяц", lastMonth(data.today))}</div>}
   <label className="eq-rlab">с <input type="date" className="eq-inp" value={shown.from} max={data?.today} onChange={e => setPeriod({ ...shown, from: e.target.value })} /></label>
   <label className="eq-rlab">по <input type="date" className="eq-inp" value={shown.to} max={data?.today} onChange={e => setPeriod({ ...shown, to: e.target.value })} /></label>
   <input type="search" className="eq-inp eq-search" placeholder={kind === "sellers" ? "Имя или магазин" : kind === "technicians" ? "Имя или регион" : "Имя или бейдж"} aria-label="Найти исполнителя" value={query} onChange={e => setQuery(e.target.value)} /></div>
  {(wrong || error) && <p role="alert" className="eq-error">{wrong || error}</p>}
  {!data && !error && <p role="status" className="eq-empty">Загрузка…</p>}
  {data && <div className={stale ? "ex-old" : ""} aria-busy={stale}>
   {kind === "sellers" ? <Table key="s" list={data.sellers} query={query} text={v => `${v.name} ${v.stores.join(" ")}`} first="amount" empty="Продаж и смен за период нет."
     columns={[["name", "Продавец", v => <b>{v.name}</b>], [null, "Магазины", v => <span title={v.stores.join(", ")}>{storesText(v.stores)}</span>], ["shifts", "Смены", v => v.shifts], ["receipts", "Чеки", v => whole.format(v.receipts)], ["amount", "Сумма чеков, ₽", v => whole.format(v.amount)], ["checks", "Замеры температур", v => v.checks || "—"], ["last", "Последний день", v => shortDay(v.last)]]} />
    : kind === "pickers" ? <Table key="p" list={data.pickers} query={query} text={v => `${v.name} ${v.badge}`} first="requests" empty="Сборщиков пока нет."
     columns={[["name", "Сборщик", v => <><b>{v.name}</b>{!v.id && <small>нет в списке сборщиков</small>}</>], [null, "Бейдж", v => v.badge ? <span className="num">{v.badge}</span> : <span className="dim">{v.id ? "нет" : "—"}</span>], ["requests", "Собрано заявок", v => v.requests || "—"], ["positions", "Позиций", v => v.positions ? whole.format(v.positions) : "—"], ["pieces", "Единиц товара", v => v.pieces ? whole.format(v.pieces) : "—"], ["last", "Последний день", v => v.last ? shortDay(v.last) : "—"]]} />
    : <Table key="t" list={data.technicians} query={query} text={v => `${v.name} ${v.regions.join(" ")}`} first="name" empty="Мастеров пока нет."
     columns={[["name", "Мастер", v => <><b>{v.name}</b>{v.phone && <small className="num">{v.phone}</small>}</>], [null, "Регионы", v => v.regions.join(", ") || "все регионы"], ["work", "В работе", v => v.work || "—"], ["ext", "У подрядчиков", v => v.ext || "—"], ["late", "Просрочено", v => v.late ? <span className="eq-chip c num">{v.late}</span> : "—"], ["closed", "Закрыто", v => v.closed || "—"], ["hours", "Среднее время", v => hoursText(v.hours)], ["last", "Последняя закрыта", v => v.last ? shortDay(v.last) : "—"]]} />}</div>}
 </>;
}

// A column: what to sort by (null — nothing), the title, the cell.
type Column<T> = [Extract<keyof T, string> | null, string, (v: T) => ReactNode];
const words = ["name", "stores", "regions"];
function Table<T extends { name: string; id?: number }>({ list, columns, query, text, first, empty}: { list: T[]; columns: Column<T>[]; query: string; text: (v: T) => string; first: Extract<keyof T, string>; empty: string }) {
 const [sort, setSort] = useState<{ key: Extract<keyof T, string>; back: boolean }>({ key: first, back: false }), [size, setSize] = useState(PAGE);
 const found = sortBy(list.filter(v => personMatches(text(v), query)), sort.key, sort.back);
 const left = (key: string | null) => key === null || words.includes(key);
 return <div className="eq-card"><div className="eq-tw"><table className="eq-t"><thead><tr>{columns.map(([key, title]) => <th key={title} className={left(key) ? "" : "r"} aria-sort={key && sort.key === key ? (key === "name") !== sort.back ? "ascending" : "descending" : undefined}>
   {key ? <button type="button" className="ex-sort" onClick={() => setSort({ key, back: sort.key === key && !sort.back })}>{title}{sort.key === key && <span aria-hidden="true"> {(key === "name") !== sort.back ? "↑" : "↓"}</span>}</button> : title}</th>)}</tr></thead>
  <tbody>{found.slice(0, size).map(v => <tr key={v.id || v.name}>
   {columns.map(([key, title, cell]) => <td key={title} className={key === "name" ? "nm" : left(key) ? "" : "r num"}>{cell(v)}</td>)}</tr>)}</tbody></table>
  {!found.length && <p className="eq-empty">{list.length ? "Никого не нашлось." : empty}</p>}</div>
  <div className="eq-pager"><span>Показано {Math.min(size, found.length)} из {found.length}</span>{found.length > size && <button type="button" className="eq-btn" onClick={() => setSize(n => n + PAGE)}>Показать ещё</button>}</div></div>;
}
