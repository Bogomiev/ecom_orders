"use client";

import { useEffect, useRef, useState } from "react";
import { loadSalesRating } from "@/entities/sales-plan/api";
import { monthGenitive } from "@/entities/sales-plan/model";
import type { MonthMode, RatingStore, SalesRating } from "@/entities/sales-plan/sales";
import { Dialog } from "@/shared/ui/dialog";
import { podiumArt } from "./month-art";
import "./rating.css";

const plural = (n: number, one: string, few: string, many: string) => { const m = n % 10, h = n % 100; return m === 1 && h !== 11 ? one : m >= 2 && m <= 4 && (h < 12 || h > 14) ? few : many; };
const pct = (v: number) => Math.round(v * 100);
const millions = (v: number) => `${(v / 1e6).toFixed(2).replace(".", ",")} млн`;
const norm = (t: string) => t.toLowerCase().replace(/ё/g, "е");

// «Рейтинг магазинов» (from the «Виджет продаж» prototype): the podium of the three best stores of the network by the
// share of the plan done since the 1st, the place of this store and the whole list with a search.
export function RatingDialog({ period, storeId, onClose }: { period: MonthMode; storeId: string; onClose: () => void }) {
 const [data, setData] = useState<SalesRating | null>(null);
 const [error, setError] = useState("");
 const [query, setQuery] = useState("");
 const listRef = useRef<HTMLDivElement>(null);
 const bodyRef = useRef<HTMLDivElement>(null);
 useEffect(() => {
  let active = true;
  loadSalesRating(period).then(v => { if (active) setData(v); }, (e: Error) => { if (active) setError(e.message); });
  return () => { active = false; };
 }, [period]);

 const stores = data?.stores ?? [];
 const me = stores.find(v => v.store_id.toLowerCase() === storeId.toLowerCase());
 const max = stores[0]?.share || 1;
 const q = norm(query.trim());
 const list = stores.filter(v => !q || norm(v.name).includes(q));
 const month = data ? monthGenitive[Number(data.date.slice(5, 7)) - 1] : "";
 function showMe() {
  setQuery("");
  requestAnimationFrame(() => {
   const row = listRef.current?.querySelector<HTMLElement>(".me"), body = bodyRef.current;
   if (row && body) body.scrollTo({ top: row.offsetTop - body.clientHeight / 2, behavior: "smooth" });
  });
 }

 return <Dialog ariaLabelledBy="sw-rt-title" onClose={onClose} className="sw-rt">
  <div className="sw-rt-head">
   <div className="sw-rt-ic" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z" /><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3" /></svg></div>
   <div className="sw-rt-tt" id="sw-rt-title">Рейтинг магазинов<small>% выполнения плана с начала месяца{data ? ` · 1–${data.last} ${month}` : ""}</small></div>
   <button type="button" className="sw-rt-x" aria-label="Закрыть" onClick={onClose}>×</button>
  </div>
  <div className="sw-rt-body" ref={bodyRef}>
   {error ? <p role="alert" className="sw-rt-empty">{error}</p> : !data ? <p role="status" className="sw-rt-empty">Загрузка…</p> : !stores.length ? <p className="sw-rt-empty">Планов на месяц пока нет — рейтинга нет.</p> : <>
    <div className="sw-rt-stage"><div className="sw-rt-stage-t">Лучшие магазины месяца</div>
     <div className="sw-rt-pod"><svg className="sw-rt-podium" viewBox="0 -40 600 370" role="img" aria-label="Пьедестал: три лучших магазина" dangerouslySetInnerHTML={{ __html: podiumArt() }} /></div>
     <div className="sw-rt-names">{[1, 0, 2].map(i => { const v: RatingStore | undefined = stores[i]; return <div key={i} className={`sw-rt-nm p${i + 1}`}>
      <div className="pl">{i + 1} место</div><div className="who">{v?.name ?? "—"}</div><div className="pc">{v ? `${pct(v.share)}%` : ""}</div><div className="where">{v ? `${millions(v.sum)} ₽` : ""}</div></div>; })}</div>
    </div>
    {me && <button type="button" className="sw-rt-mine" onClick={showMe}>Ваш магазин — <b>{me.rank} место</b> из {stores.length}, {pct(me.share)}% плана. {me.rank > 1 ? `До ${me.rank - 1} места не хватает ${pct(stores[me.rank - 2].share) - pct(me.share)} п.п.` : "Вы лидер сети!"} <u>Показать в списке</u></button>}
    <label className={`sw-rt-search${query ? " has" : ""}`}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
     <input type="search" placeholder="Найти магазин по названию или номеру" autoComplete="off" aria-label="Найти магазин" value={query} onChange={e => setQuery(e.target.value)} />
     {query && <button type="button" className="sw-rt-clr" aria-label="Очистить" onClick={() => setQuery("")}>×</button>}</label>
    <div className="sw-rt-count">{q ? `Найдено: ${list.length} ${plural(list.length, "магазин", "магазина", "магазинов")}` : `Всего: ${stores.length} ${plural(stores.length, "магазин", "магазина", "магазинов")}`}</div>
    <div className="sw-rt-list" ref={listRef}>{list.length ? list.map(v => { const mine = v === me; return <div key={v.store_id} className={`sw-rt-row${mine ? " me" : ""}`}>
     <span className={`sw-rt-rk${v.rank <= 3 ? ` g${v.rank}` : ""}`}>{v.rank}</span>
     <span className="sw-rt-main"><span className="sw-rt-n"><Highlight text={v.name} q={q} />{mine && <span className="sw-rt-you">вы</span>}</span><span className="sw-rt-bar"><i style={{ width: `${Math.max(3, v.share / max * 100).toFixed(1)}%` }} /></span></span>
     <span className="sw-rt-val"><b>{pct(v.share)}%</b><small>{millions(v.sum)} ₽</small></span>
    </div>; }) : <div className="sw-rt-empty">Ничего не нашлось. Проверьте название или номер магазина.</div>}</div>
   </>}
  </div>
 </Dialog>;
}

function Highlight({ text, q }: { text: string; q: string }) {
 const k = q ? norm(text).indexOf(q) : -1;
 if (k < 0) return <>{text}</>;
 return <>{text.slice(0, k)}<mark>{text.slice(k, k + q.length)}</mark>{text.slice(k + q.length)}</>;
}
