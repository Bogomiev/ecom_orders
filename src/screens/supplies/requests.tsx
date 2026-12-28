"use client";

import { useState } from "react";
import { nextSupplyRequests } from "@/entities/supply/api";
import {
 dayRange, daysBetween, daysText, deadlineOf, isLate, kindNames, matches, monthList, monthOf, monthTitle, nearest, numberOf, plural, S, shortDay, supplyStatuses,
 type SupplyRequest, type SupplySetup,
} from "@/entities/supply/model";
import { SupplyGlyph, SupplyStatus } from "@/entities/supply/ui";
import { Help } from "../equipment/equipment-ui";
import { Search } from "./parts";
import type { RequestList, SupplyData } from "./use-supplies";

// The steps of a request are the filter too; the weekly requests nobody filled in time are seen only in «Все».
const filters: { key: string; name: string; fits: (r: SupplyRequest) => boolean }[] = [
 { key: "work", name: "В работе", fits: r => r.status < S.received && !r.gone },
 ...supplyStatuses.map((name, i) => ({ key: String(i), name, fits: (r: SupplyRequest) => r.status === i && !r.gone })),
 { key: "all", name: "Все", fits: () => true },
];
// The requests a mark is for: the office takes them to the picking or ships them.
const markable = (r: SupplyRequest) => r.status === S.submitted || r.status === S.picking;
const pickText = (r: SupplyRequest) => r.status === S.picking && r.pick_done > 0 ? `собрано ${r.pick_done} из ${r.pick_total}` : "";

function Term({ request: r, today }: { request: SupplyRequest; today: string }) {
 if (r.gone) return <span className="dim">приём был {shortDay(deadlineOf(r))}</span>;
 if (r.status === S.new) return isLate(r, today) ? <span className="sp-bad">не оформлена<small className="sp-bad">приём закрыт {shortDay(deadlineOf(r))}</small></span> : <>подать до <b className="num">{shortDay(deadlineOf(r))}</b></>;
 if (r.status < S.received) return isLate(r, today) ? <span className="sp-bad">опаздывает<small className="sp-bad">доставить до {shortDay(r.deliver)}</small></span>
  : r.deliver ? <>доставить до <b className="num">{shortDay(r.deliver)}</b></> : <>{nearest}<small>оформлена {shortDay(r.dates[S.submitted])}</small></>;
 const late = r.deliver ? daysBetween(r.deliver, r.dates[S.received]) : 0;
 return <>получена <b className="num">{shortDay(r.dates[S.received])}</b>{late > 0 && <small className="sp-wrn">позже на {daysText(late)}</small>}</>;
}

export function SupplyRequests({ data, list, setup, onOpen, onCreate, onPrint }: {
 data: SupplyData; list: RequestList & { month: string }; setup: SupplySetup; onOpen: (id: number) => void; onCreate: () => void; onPrint: (ids: number[]) => void;
}) {
 const { today, month } = data;
 const [query, setQuery] = useState("");
 const [group, setGroup] = useState(0);
 const [filter, setFilter] = useState("work");
 const [marked, setMarked] = useState<ReadonlySet<number>>(new Set());
 const [busy, setBusy] = useState(false);

 const months = monthList(list.first, today), at = months.indexOf(month);
 const found = list.requests.filter(r => (!group || r.group_id === group) && matches(r, query));
 const inMonth = found.filter(r => month === "all" || monthOf(r) === month);
 const actual = found.filter(markable);
 const tail = month === "all" ? 0 : found.filter(r => r.status < S.received && !r.gone && monthOf(r) < month).length;
 const fits = filters.find(f => f.key === filter)!.fits;
 const shown = inMonth.filter(fits).sort((a, b) => Number(isLate(b, today)) - Number(isLate(a, today)) || b.from.localeCompare(a.from) || (b.status === S.received ? 0 : a.status - b.status) || a.id - b.id);
 const can = shown.filter(markable), chosen = can.filter(r => marked.has(r.id));
 const status = chosen.length && chosen.every(r => r.status === chosen[0].status) ? chosen[0].status : null;
 const mark = (ids: number[], on: boolean) => setMarked(v => { const next = new Set(v); ids.forEach(id => { if (on) next.add(id); else next.delete(id); }); return next; });

 async function moveChosen() {
  if (status !== S.submitted && status !== S.picking) return;
  setBusy(true);
  try {
   await nextSupplyRequests(chosen.map(r => r.id), status);
   setMarked(new Set());
   data.say(`${chosen.length} ${plural(chosen.length, "заявка", "заявки", "заявок")} → ${supplyStatuses[status + 1]}`);
  } catch (e) {
   data.say(status === S.picking && (e as { status?: number }).status === 400 ? "Среди отмеченных есть заявка, где у всех позиций 0: отгружать нечего." : (e as Error).message);
  } finally { setBusy(false); data.reload(); }
 }

 return <>
  <div className="eq-head"><h1>Заявки магазинов<Help>
   <p>В первый день приёма по графику заявки создаются сами: у каждого магазина группы — в статусе «Новая».</p>
   <p>Вне графика заявку создаёте вы кнопкой «Новая заявка»: дозаявку или первую заявку нового магазина. Количество можете заполнить сами или оставить магазину.</p>
   <p>Магазин заполняет бланк — «Оформлена магазином». Дальше вы при необходимости правите «К отгрузке» и берёте заявку на комплектацию. При сборке отмечаете, сколько отгружено на самом деле: сначала там то же, что «К отгрузке». «Получена» ставит магазин при приёмке.</p>
   <p>Если магазин ошибся, откройте заявку и нажмите «Вернуть в «Новая»»: магазин увидит, что исправить, и оформит её заново. Это возможно до отгрузки.</p>
   <p>«Печать актуальных» — накладные сразу по всем заявкам «Оформлена магазином» и «На комплектации» за все месяцы, по две на лист А4, или маркеры с QR, по восемь на лист. Если выбрана группа или введён поиск, печатаются только подходящие.</p>
   <p>Сборщики на складе работают на своей странице: адрес сайта и /picking. Устройство входит один раз — по ссылке и PIN общего пользователя склада с должностью «Сборщик», затем каждый сборщик сканирует свой бейдж.</p>
   <p>Месяц заявки — месяц начала приёма, у созданной вручную — день создания.</p>
  </Help></h1><span className="sp" />
   <button type="button" className="eq-btn" disabled={!actual.length} onClick={() => onPrint(actual.map(r => r.id))}><SupplyGlyph name="print" />Печать актуальных: {actual.length}</button>
   <button type="button" className="eq-btn pri" onClick={onCreate}><SupplyGlyph name="plus" />Новая заявка</button>
  </div>
  <div className="eq-toolbar">
   <div className="sp-mbar">
    <button type="button" className="eq-btn" aria-label="Предыдущий месяц" disabled={at <= 0} onClick={() => data.setMonth(months[at - 1])}>←</button>
    <select className="eq-inp" aria-label="Месяц" value={month} onChange={e => data.setMonth(e.target.value)}>{months.toReversed().map(m => <option key={m} value={m}>{monthTitle(m)}</option>)}<option value="all">Все месяцы</option></select>
    <button type="button" className="eq-btn" aria-label="Следующий месяц" disabled={at < 0 || at === months.length - 1} onClick={() => data.setMonth(months[at + 1])}>→</button>
   </div>
   <Search value={query} placeholder="Магазин или номер" onChange={setQuery} />
   <select className="eq-inp" aria-label="Группа магазинов" value={group} onChange={e => setGroup(Number(e.target.value))}><option value={0}>Все группы</option>{setup.groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
  </div>
  <div className="sp-pipe" role="group" aria-label="Статус заявки">{filters.map(f => <button key={f.key} type="button" className={filter === f.key ? "on" : ""} aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}><span>{f.name}</span><b>{inMonth.filter(f.fits).length}</b></button>)}</div>
  {tail > 0 && <div className="eq-note sp-w">За прошлые месяцы не завершено: {tail} <button type="button" className="sp-lnk" onClick={() => { data.setMonth("all"); setFilter("work"); }}>Показать</button></div>}
  {chosen.length > 0 && <div className="sp-sel"><span>Отмечено: <b>{chosen.length}</b></span>
   {status !== null ? <button type="button" className="eq-btn" disabled={busy} onClick={() => void moveChosen()}>{status === S.submitted ? "Взять на комплектацию" : "Отгрузить"}</button> : <span>Отметьте заявки в одном статусе, чтобы перевести их вместе</span>}
   <button type="button" className="eq-btn" onClick={() => onPrint(chosen.map(r => r.id))}><SupplyGlyph name="print" />Печать</button>
   <button type="button" className="eq-btn" onClick={() => setMarked(new Set())}>Снять отметки</button></div>}
  {list.month !== month ? <div className="eq-card eq-empty" role="status">Загружаем…</div> : !shown.length ? <div className="eq-card eq-empty">Таких заявок нет</div>
   : <div className="eq-card eq-tw"><table className="eq-t sp-t"><thead><tr>
    <th>{can.length > 0 && <input type="checkbox" aria-label="Отметить все" checked={chosen.length === can.length} onChange={e => mark(can.map(r => r.id), e.target.checked)} />}</th>
    <th>Заявка</th><th>Магазин</th><th>Статус</th><th>Срок</th><th className="r">Позиций</th><th>Изменения</th></tr></thead>
    <tbody>{shown.map(r => <tr key={r.id} className="row" tabIndex={0} onClick={() => onOpen(r.id)} onKeyDown={e => { if (e.key === "Enter" && e.target === e.currentTarget) onOpen(r.id); }}>
     <td onClick={e => { if (markable(r)) e.stopPropagation(); }}>{markable(r) && <input type="checkbox" aria-label={`Отметить ${numberOf(r)}`} checked={marked.has(r.id)} onChange={e => mark([r.id], e.target.checked)} />}</td>
     <td className="num">{numberOf(r)}<small>{r.kind ? <span className="sp-kd">{kindNames[r.kind]}</span> : dayRange(r.from, r.to)}</small></td>
     <td><b className="sp-store">{r.store}</b><small>{r.group || "без группы"}</small></td>
     <td><SupplyStatus request={r} />{pickText(r) && <small>{pickText(r)}</small>}</td>
     <td><Term request={r} today={today} /></td>
     <td className="r num">{r.status ? r.positions : "—"}</td>
     <td>{r.fixed > 0 && <span className="sp-wrn">исправлено: {r.fixed}</span>}{r.short > 0 && <small className="sp-bad">недополучено: {r.short}</small>}{r.reason && <span className="sp-wrn">на исправлении</span>}{!r.fixed && !r.short && !r.reason && <span className="dim">—</span>}</td>
    </tr>)}</tbody></table></div>}
 </>;
}
