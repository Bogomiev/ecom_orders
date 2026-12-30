"use client";

import { useCallback, useEffect, useState } from "react";
import { loadPhotoConfig, loadPhotoDay } from "@/entities/photo-report/api";
import { passes, photoUrl, reportFilters, reportStates, rowText, sortRows, stateOf, type Asked, type PhotoConfig, type PhotoDay, type PhotoRow, type ReportFilter } from "@/entities/photo-report/model";
import { PhotoIcon, Picture } from "@/entities/photo-report/ui";
import { dayLabel } from "@/entities/schedule/model";
import { Help } from "../equipment/equipment-ui";
import { ReportWindow } from "./photo-report-window";
import { PhotoSettings } from "./photo-settings";
import { useStoreScope } from "./store-scope";
import "./schedules.css";
import "./photo-reports.css";

const REFRESH_MS = 60_000;

// «Фотоотчёты» of «АРМ ТУ» (from the «АРМ территориального управляющего» prototype): who has sent the photos of the day, the
// check of a report photo by photo, «Что снимать» — the areas every store takes photos of.
export function PhotoReports() {
 const [day, setDay] = useState(""), [data, setData] = useState<PhotoDay | null>(null), [error, setError] = useState(""), [version, setVersion] = useState(0), [toast, setToast] = useState("");
 const [filter, setFilter] = useState<ReportFilter>("all"), [opened, setOpened] = useState<string | null>(null), [setting, setSetting] = useState(false);
 // The remarks not sent yet stay while the page is open: a report may be closed and opened again.
 const [drafts, setDrafts] = useState<Record<number, Asked[]>>({}), [config, setConfig] = useState<PhotoConfig | null>(null);
 useEffect(() => {
  let active = true;
  const load = () => void loadPhotoDay(day).then(v => { if (active) { setData(v); setError(""); } }, (e: Error) => { if (active) setError(e.message); });
  load();
  const timer = setInterval(load, REFRESH_MS);
  return () => { active = false; clearInterval(timer); };
 }, [day, version]);
 useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 4000); return () => clearTimeout(t); }, [toast]);
 const reload = useCallback(() => setVersion(v => v + 1), []);
 const needConfig = useCallback(() => { void loadPhotoConfig().then(setConfig, (e: Error) => setError(e.message)); }, []);
 const { shown, bar, empty } = useStoreScope(data?.rows.map(r => r.store) ?? []);
 const now = data?.now ?? "", rows = data ? data.rows.filter(r => shown.includes(r.store)) : [], list = sortRows(rows.filter(r => passes(stateOf(r, now), filter)), now), row = data?.rows.find(r => r.store.id === opened);
 const today = now.slice(0, 10), sent = rows.filter(r => r.sent_at).length, open = (r: PhotoRow) => setOpened(r.store.id);
 const chip = (r: PhotoRow) => { const [label, tone] = reportStates[stateOf(r, now)]; return <span className={`eq-chip ${tone}`}>{label}</span>; };
 const photos = (r: PhotoRow) => r.sent_at ? <span className="pf-th">{r.thumbs.map(id => <Picture key={id} src={photoUrl(id, true)} lazy />)}<em>{r.shots} фото</em></span> : <span className="dim">{r.ready ? `Готово ${r.ready} из ${r.objects} объектов` : "—"}</span>;
 return <>
  <div className="eq-head"><div><h1>Фотоотчёты <Help>
   <p>Магазин снимает своё оборудование и участки, которые вы включили в «Что снимать», и отправляет отчёт до 12:00. Если магазин открывается позже, у него два часа после открытия.</p>
   <p>Откройте отчёт и нажмите на фото, чтобы рассмотреть его. Плохое фото можно попросить переснять: магазин доснимет только кадры с замечаниями. Если всё в порядке — примите отчёт.</p>
   <p>Дни сдачи задаёт расписание задания «Фотоотчёт» в «Администрировании». Оборудование берётся из приложения «Оборудование», правила его съёмки — в типах оборудования.</p>
  </Help></h1>{data && data.rows.length > 0 && <p>{data.day === today ? "Сегодня, " : ""}{dayLabel(data.day)} · сдали {sent} из {rows.length}</p>}</div><span className="sp" />
   <button type="button" className="eq-btn" onClick={() => { needConfig(); setSetting(true); }}><PhotoIcon name="photo" />Что снимать</button></div>
  {bar}
  <div className="eq-toolbar">{data && data.days.length > 0 && <select className="eq-inp" aria-label="День отчёта" value={data.day} onChange={e => { setDay(e.target.value); setFilter("all"); }}>{(data.days.includes(data.day) ? data.days : [data.day, ...data.days]).map(d => <option key={d} value={d}>{d === today ? `Сегодня, ${dayLabel(d)}` : dayLabel(d)}</option>)}</select>}
   <div className="eq-seg" role="radiogroup" aria-label="Состояние отчёта">{(Object.keys(reportFilters) as ReportFilter[]).map(k => <button key={k} type="button" role="radio" aria-checked={filter === k} className={filter === k ? "on" : ""} onClick={() => setFilter(k)}>{reportFilters[k]}<span className="num">{rows.filter(r => passes(stateOf(r, now), k)).length || ""}</span></button>)}</div></div>
  {error && <p role="alert" className="eq-error">{error}</p>}
  {!data && !error && <p role="status" className="eq-empty">Загрузка…</p>}
  {data && !data.rows.length && <div className="eq-card eq-empty">Фотоотчёты магазинам ещё не назначены. Дни сдачи задаёт расписание задания «Фотоотчёт»: «Администрирование» → «Задания».</div>}
  {data && data.rows.length > 0 && !list.length && <div className="eq-card eq-empty">{rows.length ? "Нет магазинов по этому фильтру" : empty}</div>}
  {list.length > 0 && <>
   <div className="eq-card eq-tw pf-tw"><table className="eq-t pf-t"><colgroup><col /><col style={{ width: 150 }} /><col style={{ width: 230 }} /><col style={{ width: 240 }} /></colgroup><thead><tr><th>Магазин</th><th>Состояние</th><th>Сдача</th><th>Фото</th></tr></thead>
    <tbody>{list.map(r => { const t = rowText(r, now); return <tr key={r.store.id} className="row" tabIndex={0} onClick={() => open(r)} onKeyDown={e => { if (e.key === "Enter") open(r); }}><td><b>{r.store.name}</b><small>{r.store.address}</small></td><td>{chip(r)}</td><td>{t.when}{t.note && <small className="pf-msg">{t.note}</small>}</td><td>{photos(r)}</td></tr>; })}</tbody></table></div>
   <div className="pf-c">{list.map(r => { const t = rowText(r, now); return <button key={r.store.id} type="button" className="eq-card pf-card" onClick={() => open(r)}><span className="t"><span><b>{r.store.name}</b><small>{t.when}</small></span>{chip(r)}</span>{t.note && <small className="pf-msg">{t.note}</small>}{r.sent_at ? photos(r) : r.ready ? <small>Готово {r.ready} из {r.objects} объектов</small> : null}</button>; })}</div></>}
  {row && <ReportWindow key={row.store.id} row={row} now={now} config={config} onNeedConfig={needConfig} asked={drafts[row.id] ?? []} onAsked={v => setDrafts(d => ({ ...d, [row.id]: v }))} onClose={() => setOpened(null)} onChanged={(text, close) => { reload(); setToast(text); if (close) setOpened(null); }} />}
  {setting && <PhotoSettings config={config} onConfig={setConfig} onReload={needConfig} onClose={() => { setSetting(false); reload(); }} />}
  {toast && <div className="sc-toast" role="status">{toast}</div>}
 </>;
}
