"use client";

import { useEffect, useRef, useState } from "react";
import { monthGenitive, rubles } from "@/entities/sales-plan/model";
import { monthStats, percent, type MonthMode, type StoreSales } from "@/entities/sales-plan/sales";
import { placeArt } from "./month-art";
import { RatingDialog } from "./rating-dialog";

const plural = (n: number, one: string, few: string, many: string) => { const m = n % 10, h = n % 100; return m === 1 && h !== 11 ? one : m >= 2 && m <= 4 && (h < 12 || h > 14) ? few : many; };

// «С начала месяца» (from the «Виджет продаж» prototype): the sales of the store since the 1st against the plan by now
// and the plan of the month, the place of the store in the network (opens the rating) and what is left to sell.
export function MonthBlock({ data, storeId }: { data: StoreSales; storeId: string }) {
 const [mode, setMode] = useState<MonthMode>("today");
 const [rating, setRating] = useState(false);
 const [help, setHelp] = useState(false);
 const helpRef = useRef<HTMLDivElement>(null);
 useEffect(() => {
  if (!help) return;
  const click = (e: MouseEvent) => { if (!helpRef.current?.contains(e.target as Node)) setHelp(false); };
  const key = (e: KeyboardEvent) => { if (e.key === "Escape") setHelp(false); };
  document.addEventListener("mousedown", click);
  document.addEventListener("keydown", key);
  return () => { document.removeEventListener("mousedown", click); document.removeEventListener("keydown", key); };
 }, [help]);

 const month = data.month;
 if (!month) return null;
 // The first day has no days before it: only «with today» then.
 const period = month.day > 1 ? mode : "today";
 const m = monthStats(data, period);
 if (!m) return null;
 const short = `${monthGenitive[Number(data.today.date.slice(5, 7)) - 1]?.slice(0, 3) ?? ""}.`;
 const place = m.place, change = place ? place.was - place.place : 0;
 return <div className="sw-sales sw-month">
  <div className="sw-head" ref={helpRef}>
   <span className="sw-title">С начала месяца</span>
   <button type="button" className="sw-q" aria-expanded={help} aria-label="Пояснение" onClick={() => setHelp(v => !v)}>?</button>
   <span className="sw-mseg" role="radiogroup" aria-label="Период">
    <button type="button" role="radio" aria-checked={period === "today"} className={period === "today" ? "on" : ""} title="По сегодня: сегодняшние продажи и план по темпу" onClick={() => setMode("today")}>1–{month.day} {short}</button>
    <button type="button" role="radio" aria-checked={period === "past"} className={period === "past" ? "on" : ""} title="Только прошедшие дни, без сегодня" disabled={month.day < 2} onClick={() => setMode("past")}>{month.day > 1 ? `1–${month.day - 1} ${short}` : "—"}</button>
   </span>
   {help && <div className="sw-help" role="dialog" aria-label="Пояснение">
    <p><b>С начала месяца</b> — продажи магазина нарастающим итогом с 1-го числа, магазин и e-com вместе.</p>
    <p><b>Переключатель дат</b>: «1–{month.day}» — с сегодняшними продажами, план на сегодня берётся по обычному темпу к этому часу; «1–{month.day - 1}» — только полностью прошедшие дни, без сегодня.</p>
    <p><b>% плана на сегодня / за прошедшие дни</b> — накопленные продажи к плану за этот же период. <b>% плана месяца</b> — ко всему плану месяца.</p>
    <p>Вся полоса — план месяца, метка — где магазин должен быть сейчас.</p>
    <p><b>Место</b> — позиция магазина среди всех магазинов сети по % выполнения плана. В тройке — маленький пьедестал, ниже — лесенка: вверх, если место выросло или не изменилось, вниз — если упало. Нажмите, чтобы открыть рейтинг.</p>
   </div>}
  </div>
  <span className="sw-val sw-mval">{rubles(m.sum)}<small> ₽</small></span>
  <div className="sw-pp">
   <span className="sw-pc"><b className={m.share === null ? "" : m.share >= 1 ? "up" : "down"}>{m.share === null ? "—" : percent(m.share)}</b><span>плана {period === "today" ? "на сегодня" : "за прошедшие дни"}</span><small>{m.share === null ? "плана на месяц нет" : `${rubles(m.planToDate)} ₽`}</small></span>
   <span className="sw-pc"><b>{m.monthShare === null ? "—" : percent(m.monthShare)}</b><span>плана месяца</span><small>{m.plan === null ? "—" : `${rubles(m.plan)} ₽`}</small></span>
   {place && <button type="button" className={`sw-rk${place.place <= 3 ? " top" : ""}`} aria-haspopup="dialog"
    title={`${place.place} место из ${place.total}${change > 0 ? `, ▲ ${change}` : change < 0 ? `, ▼ ${-change}` : ""} за день — открыть рейтинг`}
    aria-label={`${place.place} место из ${place.total}${change > 0 ? `, поднялись на ${change}` : change < 0 ? `, опустились на ${-change}` : ""}. Открыть рейтинг`} onClick={() => setRating(true)}>
    <svg viewBox="0 0 70 52" className="sw-rpic" aria-hidden="true" dangerouslySetInnerHTML={{ __html: placeArt(place.place, place.was) }} />
    {change !== 0 && <span className={`sw-rk-ch ${change > 0 ? "up" : "down"}`} aria-hidden="true"><svg viewBox="0 0 10 10"><path d={change > 0 ? "M5 1.5 L9 7 H1z" : "M5 8.5 L9 3 H1z"} fill="currentColor" /></svg>{Math.abs(change)}</span>}
   </button>}
  </div>
  {m.bar && <span className="sw-bar" role="img" aria-label={`Выполнение плана месяца ${percent(m.monthShare ?? 0)}`}><i className="retail sw-mfill" style={{ width: `${m.bar.fill}%` }} /><b className="sw-mk" style={{ left: `${Math.min(100, m.bar.mark)}%` }} title={`План на дату: ${rubles(m.planToDate)} ₽`} /></span>}
  {m.left !== null && <span className="sw-sub"><span>Осталось продать {rubles(m.left)} ₽ за {m.daysLeft} {plural(m.daysLeft, "день", "дня", "дней")}</span></span>}
  {rating && <RatingDialog period={period} storeId={storeId} onClose={() => setRating(false)} />}
 </div>;
}
