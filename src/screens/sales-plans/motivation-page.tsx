"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { loadMotivation } from "@/entities/motivation/api";
import {
 actionStores, dayWord, daysBetween, fullDate, newAction, overlaps, payRange, period, statusNames, widgetName,
 type MotAction, type MotList, type MotStatus,
} from "@/entities/motivation/model";
import { AwardIcon } from "@/entities/motivation/ui";
import { Help } from "../equipment/equipment-ui";
import { MotivationDialog } from "./motivation-dialog";
import "./motivation.css";

type Filter = "all" | MotStatus;
const order: Record<MotStatus, number> = { active: 0, planned: 1, draft: 2, finished: 3 };
const onScreen = (a: MotAction, today: string) => !!a.published_at && a.widget.from <= today && today <= a.widget.to;
const resultsOn = (a: MotAction, today: string) => !!a.published_at && !!a.results.from && a.results.from <= today && today <= a.results.to;

// «Мотивационные акции» (from the «Планы продаж магазинов» prototype): a bonus to the sellers for the sales of some
// products. An action is set here — its stores (all, a list or groups with a pay of their own), its products with the
// pay, the widget on the screen of the seller and the results; the stores see it once published.
export function MotivationList() {
 const [data, setData] = useState<MotList | null>(null);
 const [error, setError] = useState("");
 const [filter, setFilter] = useState<Filter>("all");
 const [store, setStore] = useState("");
 const [query, setQuery] = useState("");
 const [open, setOpen] = useState<{ action: MotAction; original: MotAction | null } | null>(null);
 const [toast, setToast] = useState("");
 const [version, setVersion] = useState(0);
 useEffect(() => {
  let active = true;
  loadMotivation().then(v => { if (active) { setData(v); setError(""); } }, (e: Error) => { if (active) setError(e.message); });
  return () => { active = false; };
 }, [version]);
 useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 2600); return () => clearTimeout(t); }, [toast]);
 const saved = useCallback((message: string) => { setOpen(null); setToast(message); setVersion(v => v + 1); }, []);

 const today = data?.today ?? "";
 const actions = useMemo(() => data?.actions ?? [], [data]);
 const stores = useMemo(() => data?.stores ?? [], [data]);
 const storeNames = useMemo(() => new Map(stores.map(s => [s.id, s.name])), [stores]);
 const count = (s: MotStatus) => actions.filter(a => a.status === s).length;
 const active = actions.filter(a => a.status === "active");
 const planned = actions.filter(a => a.status === "planned").sort((a, b) => a.from < b.from ? -1 : 1);
 const drafts = count("draft");
 const activeStores = new Set(active.flatMap(a => actionStores(a, stores)));
 const activeGoods = new Set(active.flatMap(a => a.items.map(i => i.product_id)));
 const screens = actions.filter(a => onScreen(a, today)).length, results = actions.filter(a => resultsOn(a, today)).length;
 const q = query.trim().toLowerCase();
 const list = actions.filter(a => (filter === "all" || a.status === filter) && (!store || actionStores(a, stores).includes(store)) &&
  (!q || `${a.name} ${widgetName(a)}`.toLowerCase().includes(q) || a.items.some(i => `${i.code} ${i.name}`.toLowerCase().includes(q))))
  .sort((a, b) => order[a.status] - order[b.status] || (a.status === "finished" ? (a.to < b.to ? 1 : -1) : (a.from < b.from ? -1 : 1)));
 const filters: [Filter, string, number][] = [["all", "Все", actions.length], ["active", "Действуют", count("active")], ["planned", "Запланированы", planned.length], ["draft", "Черновики", drafts], ["finished", "Завершены", count("finished")]];

 return <>
  <div className="eq-head"><div><h1>Мотивационные акции <Help>
   <p>Мотивационные акции — доплата продавцу за продажу отдельных товаров. Акцию задают здесь, продавцы видят её на виджете на дашборде магазина, а по итогам доплата попадёт в расчёт зарплаты.</p>
   <ul className="sp-legend">
    <li><b>Магазины</b> — все, выбранные или <b>группы</b>: у каждой группы своя доплата за товар.</li>
    <li>Доплата: <b>₽ за штуку</b>, <b>₽ за килограмм</b> или <b>% от суммы продажи</b>.</li>
    <li><b>Виджет</b> — короткое название, что показывать и с какого по какое число. Даты показа могут не совпадать с акцией: например, анонс за несколько дней.</li>
    <li><b>Итоги</b> — с какого по какое число продавцы видят итоги: пьедестал или топ-10 по таблице из Excel, или готовый файл.</li>
    <li><b>Черновик</b> магазины не видят. После «Опубликовать» статус идёт по датам: запланирована → действует → завершена.</li>
    <li>У начавшейся акции дату начала поменять нельзя. У завершённой условия не меняются — можно работать с итогами и скопировать её в новую.</li>
    <li><span className="eq-chip mo-scr">на экране</span> <span className="eq-chip mo-scr">итоги</span> — что продавцы видят на виджете сегодня.</li>
    <li><span className="eq-chip w">пересечение</span> — товар одновременно в другой акции в тех же магазинах и в те же даты: продавцу заплатят по обеим.</li>
    <li>«Мой результат» на виджете считается по чекам магазина, где кассир — текущий продавец.</li>
   </ul>
  </Help></h1></div><span className="sp" />
   <button type="button" className="eq-btn pri" disabled={!data} onClick={() => setOpen({ action: newAction(today), original: null })}><span className="mo-plus">+</span>Новая акция</button>
  </div>
  {error && <p role="alert" className="eq-error">{error}</p>}
  {data && <div className="eq-tiles">
   <div className="eq-tile g"><span className="l">Действуют сейчас</span><span className="v">{active.length}</span><span className="s">{active.length ? `в ${activeStores.size} из ${stores.length} магазинов · ${activeGoods.size} товаров` : "действующих акций нет"}</span></div>
   <div className="eq-tile"><span className="l">На экране продавца</span><span className="v">{screens + results}</span><span className="s">{screens} с условиями · {results} с итогами</span></div>
   <div className="eq-tile"><span className="l">Запланированы</span><span className="v">{planned.length}</span><span className="s">{planned.length ? `ближайшая — с ${fullDate(planned[0].from)}` : "новых акций нет"}</span></div>
   <div className={`eq-tile${drafts ? " w" : ""}`}><span className="l">Черновики</span><span className="v">{drafts}</span><span className="s">{drafts ? "магазины их не видят" : "все акции опубликованы"}</span></div>
  </div>}
  <div className="eq-card">
   <div className="sp-bar">
    <div className="eq-seg" role="radiogroup" aria-label="Статус">{filters.map(([k, l, n]) => <button key={k} type="button" role="radio" aria-checked={filter === k} className={filter === k ? "on" : ""} title={`${l}: ${n}`} onClick={() => setFilter(k)}>{l}</button>)}</div>
    <select className="eq-inp mo-store" aria-label="Магазин" value={store} onChange={e => setStore(e.target.value)}><option value="">Все магазины</option>{stores.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
    <input className="eq-inp mo-q" type="search" placeholder="Акция или товар" aria-label="Найти акцию или товар" value={query} onChange={e => setQuery(e.target.value)} />
   </div>
   {!data ? <p className="eq-empty">{error ? "" : "Загрузка…"}</p> : <div className="eq-tw"><table className="eq-t mo-t">
    <thead><tr><th>Акция</th><th>Период</th><th>Магазины</th><th className="r">Товары</th><th>Доплата</th><th>Статус</th></tr></thead>
    <tbody>{list.length ? list.map(a => {
     const [label, tone] = statusNames[a.status];
     const n = actionStores(a, stores).length;
     const left = a.status === "active" ? `ещё ${dayWord(daysBetween(today, a.to) + 1)}` : a.from > today && a.status !== "finished" ? `через ${dayWord(daysBetween(today, a.from))}` : "";
     const crossed = a.status !== "finished" && a.items.some(i => overlaps(a, i.product_id, actions, stores).length);
     const wn = widgetName(a) !== a.name ? `на виджете: «${widgetName(a)}»` : "";
     const title = a.groups?.length ? a.groups.map(g => `${g.name}: ${g.stores.length}`).join(", ") : a.all ? "Все магазины сети" : a.stores.map(s => storeNames.get(s) ?? "").join(", ");
     return <tr key={a.id} className={`mo-row${a.status === "finished" ? " dn" : ""}`} tabIndex={0} onClick={() => setOpen({ action: structuredClone(a), original: a })} onKeyDown={e => { if (e.key === "Enter") setOpen({ action: structuredClone(a), original: a }); }}>
      <td><b className="mo-n">{a.name}</b>{crossed && <> <span className="eq-chip w" title="Есть товары, которые одновременно входят в другую акцию в тех же магазинах">пересечение</span></>}
       {wn ? <small className="mo-note">{wn}</small> : a.note && <small className="mo-note">{a.note}</small>}</td>
      <td className="num">{period(a.from, a.to)}{left && <small className="mo-note">{left}</small>}</td>
      <td title={title}>{a.groups?.length ? <>{n}<small className="mo-note">{a.groups.length} {a.groups.length < 5 ? "группы" : "групп"}</small></> : a.all ? "Все" : `${n} из ${stores.length}`}</td>
      <td className="r num">{a.items.length}</td>
      <td className="num mo-pay">{payRange(a)}</td>
      <td><span className={`eq-chip ${tone}`}>{label}</span>
       {resultsOn(a, today) ? <><br /><span className="eq-chip mo-scr" title={`Продавцы видят итоги до ${fullDate(a.results.to)}`}><AwardIcon />итоги</span></>
        : onScreen(a, today) ? <><br /><span className="eq-chip mo-scr" title={`На экране продавца до ${fullDate(a.widget.to)}`}><AwardIcon />на экране</span></> : null}</td>
     </tr>;
    }) : <tr><td colSpan={6} className="eq-empty">Акций не найдено{filter !== "all" || store || q ? " — измените фильтр" : ""}</td></tr>}</tbody>
   </table></div>}
  </div>
  {open && data && <MotivationDialog action={open.action} original={open.original} list={data} onClose={() => setOpen(null)} onSaved={saved} />}
  {toast && <div className="eq-toast" role="status">{toast}</div>}
 </>;
}
