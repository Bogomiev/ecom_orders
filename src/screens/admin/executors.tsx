"use client";

import { useCallback, useEffect, useState } from "react";
import { loadPeople, markPrinted } from "@/entities/executor/api";
import { badgeSheets, type BadgeData } from "@/entities/executor/badge";
import { inNow, inState, needsBadge, personCode, personMatches, personTypes, placeTime, storeTitle, typeName, type People, type Person, type PersonState, type PersonType } from "@/entities/executor/model";
import { printSvgPages } from "@/entities/store-equipment/label";
import { Help } from "@/screens/equipment/equipment-ui";
import "@/screens/equipment/requests.css";
import { ExecutorCard, StoreGlyph } from "./executor-card";
import { ExecutorsReport } from "./executors-report";
import "./executors.css";

const PAGE = 100;
const states: [PersonState, string][] = [["on", "Работают"], ["now", "Сейчас в системе"], ["nobadge", "Без бейджа"], ["off", "Заблокированы"], ["all", "Все"]];
const dayText = (day: string) => `${day.slice(8)}.${day.slice(5, 7)}.${day.slice(0, 4)}`;
export const badgeOf = (p: Person, stores: Map<string, string>): BadgeData => ({ store: storeTitle(stores.get(p.store_id) ?? "") || typeName(p.type), name: p.name, code: personCode(p) });

// «Исполнители» of the administration: the sellers, the people of the warehouse, the couriers, the pickers and the technicians
// with their badges and the stores they came in at; «Результаты» — what they did for a period.
export function ExecutorsSection() {
 const [tab, setTab] = useState<"people" | "report">("people");
 const [data, setData] = useState<People | null>(null), [error, setError] = useState("");
 // The card opened, 0 — a new one.
 const [opened, setOpened] = useState<number | null>(null);
 const [query, setQuery] = useState(""), [store, setStore] = useState(""), [type, setType] = useState<PersonType | "">(""), [state, setState] = useState<PersonState>("on"), [size, setSize] = useState(PAGE);
 const [chosen, setChosen] = useState<Set<number>>(new Set());
 const load = useCallback(() => loadPeople().then(v => { setData(v); setError(""); }, (e: Error) => setError(e.message)), []);
 useEffect(() => { void load(); }, [load]);

 const all = data?.executors ?? [], stores = new Map(data?.stores.map(s => [s.id, s.name])), users = new Map(data?.users.map(u => [u.id, u.name])), managers = new Map(data?.stores.map(s => [s.id, s.tu_id]));
 function print(list: Person[]) {
  const ready = list.filter(p => personCode(p)).slice(0, 1000);
  if (!ready.length) { setError("У отмеченных исполнителей нет штрихкода."); return; }
  setError("");
  printSvgPages(badgeSheets(ready.map(p => badgeOf(p, stores))), "a4", "Бейджи", ok => {
   if (!ok) { setError("Браузер не открыл печать."); return; }
   void markPrinted(ready.map(p => p.id)).then(load, (e: Error) => setError(e.message));
  });
 }
 if (data && opened !== null) return <ExecutorCard key={opened} data={data} person={all.find(p => p.id === opened)} onClose={() => { setOpened(null); window.scrollTo(0, 0); }} onSaved={async id => { await load(); if (id) setOpened(id); }} onPrint={p => print([p])} error={error} />;

 const found = all.filter(p => inState(p, state) && (!store || p.store_id === store) && (!type || p.type === type) && personMatches(`${p.name} ${p.tab_no} ${personCode(p)} ${p.onec_badge} ${stores.get(p.store_id) ?? ""}`, query));
 const marked = found.filter(p => chosen.has(p.id)), withCode = found.filter(p => personCode(p)), allOn = withCode.length > 0 && withCode.every(p => chosen.has(p.id));
 const counts: Partial<Record<PersonState, number>> = { now: all.filter(inNow).length, nobadge: all.filter(needsBadge).length };
 const mark = (ids: number[], on: boolean) => setChosen(old => { const next = new Set(old); for (const id of ids) if (on) next.add(id); else next.delete(id); return next; });
 const boss = (p: Person) => { const id = p.boss_id ?? managers.get(p.store_id) ?? null; return id && users.get(id); };
 return <>
  <div className="eq-head"><div><h1>Исполнители <Help>
   <p>Исполнители — продавцы, сотрудники склада, курьеры, сборщики и мастера. Продавцы и сборщики входят на устройстве по бейджу со штрихкодом, мастер — по личной ссылке и ПИН. Один человек может быть и исполнителем, и пользователем системы: тогда под ФИО видно «пользователь».</p>
   <p><b>Продавцы</b>, которые входили по бейджу 1С, появляются здесь сами, их бейдж из 1С продолжает работать. Если выпустить продавцу новый бейдж, старый перестанет действовать.</p>
   <p>Отметьте нескольких и нажмите «Печать бейджей», чтобы напечатать их на одном листе. «Не напечатан» — штрихкод выпущен, но бейдж ещё не печатали.</p>
   <p>«Базовый магазин» — где исполнитель работает постоянно, войти он может и в другом. Руководитель, если он не указан, — территориальный управляющий магазина.</p>
   <p>Уволенного заблокируйте: бейдж сразу перестанет работать, а история сохранится.</p></Help></h1></div><span className="sp" />
   {data && tab === "people" && <button type="button" className="eq-btn pri" onClick={() => { setOpened(0); window.scrollTo(0, 0); }}>+ Новый исполнитель</button>}</div>
  <div className="eq-seg eq-tabs" role="group" aria-label="Что показать">{([["people", "Исполнители"], ["report", "Результаты"]] as const).map(([k, l]) => <button key={k} type="button" className={tab === k ? "on" : ""} aria-pressed={tab === k} onClick={() => setTab(k)}>{l}</button>)}</div>
  {tab === "report" ? <ExecutorsReport /> : <>
  {error && <p role="alert" className="eq-error">{error}</p>}
  {!data && !error && <p role="status" className="eq-empty">Загрузка…</p>}
  {data && <div className="eq-card">
   <div className="eq-toolbar ex-bar">
    <input type="search" className="eq-inp eq-search" placeholder="ФИО, таб. номер, штрихкод" aria-label="Найти исполнителя" value={query} onChange={e => { setQuery(e.target.value); setSize(PAGE); }} />
    <select className="eq-inp" aria-label="Магазин" value={store} onChange={e => setStore(e.target.value)}><option value="">Все магазины</option>{data.stores.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
    <select className="eq-inp" aria-label="Тип исполнителя" value={type} onChange={e => setType(e.target.value as PersonType | "")}><option value="">Все типы</option>{personTypes.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
    <div className="eq-seg" role="group" aria-label="Состояние">{states.map(([k, l]) => <button key={k} type="button" className={state === k ? "on" : ""} aria-pressed={state === k} onClick={() => { setState(k); setSize(PAGE); }}>{l}{counts[k] ? <span className="num">{counts[k]}</span> : null}</button>)}</div>
    <span className="sp" /><button type="button" className="eq-btn" disabled={!marked.length} onClick={() => print(marked)}>Печать бейджей{marked.length ? ` (${marked.length})` : ""}</button></div>
   <div className="eq-tw"><table className="eq-t ex-t"><thead><tr><th className="ex-c"><input type="checkbox" aria-label="Отметить всех" checked={allOn} disabled={!withCode.length} onChange={() => mark(withCode.map(p => p.id), !allOn)} /></th><th>Исполнитель</th><th>Тип · магазин</th><th>Руководитель</th><th>Последние места авторизации</th><th>Бейдж</th></tr></thead>
    <tbody>{found.slice(0, size).map(p => <tr key={p.id} className="row" tabIndex={0} onClick={() => { setOpened(p.id); window.scrollTo(0, 0); }} onKeyDown={e => { if (e.key === "Enter" && e.target === e.currentTarget) { setOpened(p.id); window.scrollTo(0, 0); } }}>
     <td className="ex-c" onClick={e => e.stopPropagation()}><input type="checkbox" aria-label={`Отметить: ${p.name}`} title={personCode(p) ? undefined : "Штрихкода нет"} disabled={!personCode(p)} checked={chosen.has(p.id)} onChange={e => mark([p.id], e.target.checked)} /></td>
     <td className="nm"><b>{inNow(p) && <i className="ex-now" title="Сейчас в системе" />}{p.name}</b><small>{p.tab_no ? `таб. ${p.tab_no}` : "—"}{p.user_id && p.type !== "technician" ? " · пользователь" : ""}</small>{p.blocked && <span className="eq-chip c">Заблокирован</span>}</td>
     <td className="nm"><b>{typeName(p.type)}</b><small>{storeTitle(stores.get(p.store_id) ?? "") || "—"}</small></td>
     <td>{boss(p) || <span className="ex-warn">без руководителя</span>}</td><td><Places person={p} stores={stores} today={data.today} /></td><td><BadgeState person={p} /></td></tr>)}</tbody></table>
    {!found.length && <p className="eq-empty">{all.length ? "Никого не нашлось." : "Исполнителей пока нет."}</p>}</div>
   <div className="eq-pager"><span>Показано {Math.min(size, found.length)} из {found.length}</span>{found.length > size && <button type="button" className="eq-btn" onClick={() => setSize(n => n + PAGE)}>Показать ещё</button>}</div></div>}</>}
 </>;
}

// The two last stores the person came in at.
function Places({ person: p, stores, today }: { person: Person; stores: Map<string, string>; today: string }) {
 if (!p.places.length) return <span className="dim">{p.type === "technician" ? "работает по ссылке" : "на терминалах не входил"}</span>;
 return <div className="ex-plc">{p.places.slice(0, 2).map(v => <div key={v.store_id}><span className={`ex-dev${v.now ? " live" : ""}`}><StoreGlyph /></span><span><b>{storeTitle(stores.get(v.store_id) ?? "закрытый магазин")}</b><small>{v.now ? <b className="ex-good">сейчас в системе</b> : placeTime(v.at, today)}</small></span></div>)}
  {p.places.length > 2 && <small className="dim">ещё магазинов: {p.places.length - 2}</small>}</div>;
}
export function BadgeState({ person: p }: { person: Person }) {
 const title = personCode(p) && `Штрихкод ${personCode(p)}`;
 if (p.type === "technician") return <span className="dim">ссылка и ПИН</span>;
 if (p.printed_at) return <><span className="eq-chip g" title={title}>Напечатан</span><small className="ex-sub num">{dayText(p.printed_at)}</small></>;
 if (p.badge) return <span className="eq-chip w" title={title}>Не напечатан</span>;
 return p.onec ? <span className="eq-chip" title={title || "Штрихкод станет известен после следующего входа"}>Бейдж 1С</span> : <span className="eq-chip w">Не выпущен</span>;
}
