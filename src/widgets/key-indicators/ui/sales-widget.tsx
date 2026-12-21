"use client";

import { useEffect, useRef, useState } from "react";
import { useIsStoreAuthorized, useSelectedStore } from "@/entities/store";
import { loadStoreSales } from "@/entities/sales-plan/api";
import { rubles } from "@/entities/sales-plan/model";
import { dayBar, dayMonth, depth, percent, total, type SalesChannel, type SalesDay, type StoreSales } from "@/entities/sales-plan/sales";
import { MonthBlock } from "./month-block";
import { MotivationWidget } from "./motivation-widget";
import "./sales-widget.css";

// RMS takes the sales from 1C every 30 minutes; the widget asks again every minute and on coming back to the tab
// or the window, so the new sales show up without reloading the page.
const refreshEvery = 60_000;

// «Продажи и план» (from the «Виджет продаж» prototype): today and yesterday of the selected store against the
// plan of the day, by channel — the store (receipts) and e-com (orders by the delivery date).
export function SalesWidget() {
 const store = useSelectedStore();
 const authorized = useIsStoreAuthorized();
 const storeId = authorized ? store?.id : undefined;
 if (!storeId) return <p className="sw-empty">Выберите магазин, чтобы увидеть продажи и план.</p>;
 return <StoreSalesView key={storeId} storeId={storeId} />;
}

function StoreSalesView({ storeId }: { storeId: string }) {
 const [data, setData] = useState<StoreSales | null>(null);
 const [error, setError] = useState("");
 const [day, setDay] = useState<"today" | "yesterday">("today");
 const [help, setHelp] = useState(false);
 const helpRef = useRef<HTMLDivElement>(null);
 useEffect(() => {
  let active = true;
  let asked = 0;
  const load = () => { asked = Date.now(); return loadStoreSales(storeId).then(v => { if (active) { setData(v); setError(""); } }, (e: Error) => { if (active) setError(e.message); }); };
  void load();
  const timer = setInterval(() => void load(), refreshEvery);
  // Coming back fires both the visibility and the focus event: one request for both.
  const visible = () => { if (document.visibilityState === "visible" && Date.now() - asked > 5_000) void load(); };
  document.addEventListener("visibilitychange", visible);
  window.addEventListener("focus", visible);
  return () => { active = false; clearInterval(timer); document.removeEventListener("visibilitychange", visible); window.removeEventListener("focus", visible); };
 }, [storeId]);
 useEffect(() => {
  if (!help) return;
  const click = (e: MouseEvent) => { if (!helpRef.current?.contains(e.target as Node)) setHelp(false); };
  const key = (e: KeyboardEvent) => { if (e.key === "Escape") setHelp(false); };
  document.addEventListener("mousedown", click);
  document.addEventListener("keydown", key);
  return () => { document.removeEventListener("mousedown", click); document.removeEventListener("keydown", key); };
 }, [help]);

 if (!data) return <div className="sw-sales">{error ? <p role="alert" className="sw-error">{error}</p> : <p className="sw-empty">Загрузка продаж…</p>}</div>;
 const shown = day === "today" ? data.today : data.yesterday;
 // Before the store opens the usual pace is about nothing: no mark then.
 const pace = data.pace !== null && data.pace >= 0.01 ? data.pace : null;
 const preliminary = data.yesterday.report === false;
 return <div className="sw-stack"><div className="sw-sales">
  <div className="sw-head" ref={helpRef}>
   <span className="sw-title">Продажи и план</span>
   <button type="button" className="sw-q" aria-expanded={help} aria-label="Пояснение" onClick={() => setHelp(v => !v)}>?</button>
   <span className="sw-upd">{data.last_receipt ? `Время актуальности данных: ${data.last_receipt}` : "чеков сегодня нет"}</span>
   {help && <div className="sw-help" role="dialog" aria-label="Пояснение">
    <p><b>Сегодня</b> — продажи по чекам кассы и заказам e-com с доставкой на сегодня. Данные приходят из 1С каждые 30 минут, «время актуальности данных» — время последнего чека в них; виджет обновляется сам. Серая метка на полосе — сколько плана обычно набрано к этому часу (по чекам последних четырёх недель).</p>
    <p><b>Вчера</b> — итог дня. Он окончательный, когда сформирован отчёт о розничных продажах (ОРП). Пока отчёта нет — сумма серая, цифры предварительные.</p>
    <p>Полоса — выполнение плана дня, под ней справа — план дня в рублях. План дня — из плана магазина на месяц: поровну на все дни или, если в файле плана месяц разбит на периоды, — сумма периода поровну на его дни. Цветом — доля продаж <i className="sw-sw retail" />в магазине и <i className="sw-sw ecom" />в e-com. Тёмная метка — план, если он перевыполнен.</p>
    <p><b>Чеки</b> — в e-com это заказы, отменённые не считаются. <b>Глубина</b> — сколько строк в среднем в чеке. Нажмите на день, чтобы увидеть разбивку по каналам.</p>
   </div>}
  </div>
  {error && <p role="alert" className="sw-error">{error}</p>}
  <div className="sw-days">
   <DayTile label="Сегодня" day={data.today} pace={pace} now={data.now} active={day === "today"} onClick={() => setDay("today")} />
   <DayTile label="Вчера" day={data.yesterday} pace={null} now="" active={day === "yesterday"} preliminary={preliminary} onClick={() => setDay("yesterday")} />
  </div>
  <table className="sw-table">
   <thead><tr><th>{day === "today" ? "Сегодня" : "Вчера"}</th><th>Сумма, ₽</th><th title="Чеков в магазине, заказов в e-com">Чеки</th><th>Строки</th><th title="Строк в чеке">Глуб.</th></tr></thead>
   <tbody>
    <ChannelRow name="Магазин" kind="retail" c={shown.retail} />
    <ChannelRow name="E-com" kind="ecom" c={shown.ecom} />
    <ChannelRow name="Итого" c={total(shown)} />
   </tbody>
  </table>
  {day === "yesterday" && (data.yesterday.report
   ? <div className="sw-note good"><b>Данные за {dayMonth(data.yesterday.date)} полные.</b> Отчёт о розничных продажах сформирован.</div>
   : <div className="sw-note warn"><b>Отчёт о розничных продажах за {dayMonth(data.yesterday.date)} не сформирован.</b> Цифры по чекам кассы, после закрытия отчёта могут измениться.</div>)}
 </div>
 <MonthBlock data={data} storeId={storeId} />
 <MotivationWidget storeId={storeId} />
 </div>;
}

function DayTile({ label, day, pace, now, active, preliminary, onClick }: { label: string; day: SalesDay; pace: number | null; now: string; active: boolean; preliminary?: boolean; onClick: () => void }) {
 const bar = dayBar(day, pace);
 const sum = total(day).sum;
 return <button type="button" className={`sw-day${active ? " on" : ""}`} aria-pressed={active} onClick={onClick}>
  <span className="sw-lbl">{label}<span className="sw-dt">· {dayMonth(day.date)}</span></span>
  <span className={`sw-val${preliminary ? " pre" : ""}`}>{rubles(sum)}<small> ₽</small></span>
  <span className="sw-bar" role="img" aria-label={bar.done !== null ? `Выполнение плана ${percent(bar.done)}` : "Плана на день нет"}>
   <i className="retail" style={{ width: `${bar.retail}%` }} title={`Магазин: ${rubles(day.retail.sum)} ₽`} />
   <i className="ecom" style={{ width: `${bar.ecom}%` }} title={`E-com: ${rubles(day.ecom.sum)} ₽`} />
   {bar.usual !== null && <b className="sw-mk" style={{ left: `${bar.usual}%` }} title={`Обычно к ${now}: ${percent(pace ?? 0)} плана`} />}
   {bar.plan !== null && <b className="sw-mk plan" style={{ left: `${bar.plan}%` }} title={`План ${rubles(day.plan ?? 0)} ₽`} />}
  </span>
  <span className="sw-sub">{bar.done === null ? <span>плана на месяц нет</span> : <>
   <span className={`sw-p ${bar.done >= (pace ?? 1) ? "up" : "down"}`} title={pace !== null ? `Обычно к ${now}: ${percent(pace)} плана` : undefined}>{percent(bar.done)}</span>
   <span>плана</span>
  </>}
   {day.plan !== null && <span className="sw-plan" title="План дня">{rubles(day.plan)} ₽</span>}
  </span>
  {day.report !== null && <span className={`sw-status ${day.report ? "ok" : "wait"}`} title={day.report ? "Отчёт о розничных продажах сформирован" : "Отчёт о розничных продажах не сформирован"}><i />{day.report ? "ОРП" : "нет ОРП"}</span>}
 </button>;
}

function ChannelRow({ name, kind, c }: { name: string; kind?: "retail" | "ecom"; c: SalesChannel }) {
 return <tr className={kind ? "" : "tot"}>
  <td>{kind && <i className={`sw-sw ${kind}`} />}{name}</td><td>{rubles(c.sum)}</td><td>{c.count}</td><td>{rubles(c.lines)}</td><td>{depth(c)}</td>
 </tr>;
}
