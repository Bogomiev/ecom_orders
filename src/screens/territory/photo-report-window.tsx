"use client";

import { useEffect, useState } from "react";
import { checkPhotoReport, loadPhotoReport } from "@/entities/photo-report/api";
import {
 clock, configItems, earlierOf, frameTitle, guideOf, itemTitle, maxText, openRemarks, photosOf, photoUrl, redone, reportStates, rowText, stampText, stateOf, takenAgain,
 type Asked, type Photo, type PhotoConfig, type PhotoItem, type PhotoReportView, type PhotoRow,
} from "@/entities/photo-report/model";
import { PhotoIcon, PhotoSpec, Picture } from "@/entities/photo-report/ui";
import { dayLabel } from "@/entities/schedule/model";
import { Dialog } from "@/shared/ui/dialog";

const reasons = { again: ["Пустые места на полках", "Не видно ценников", "Товар развёрнут не лицом", "Кадр обрезан", "Снято сбоку", "Нерезко или блики"], extra: ["Крупно ценники", "Общий вид", "С другой стороны"] };
const groups = [["e", "Оборудование"], ["a", "Участки магазина"]] as const;

type Props = { row: PhotoRow; now: string; config: PhotoConfig | null; onNeedConfig: () => void; asked: Asked[]; onAsked: (v: Asked[]) => void; onClose: () => void; onChanged: (text: string, close: boolean) => void };
// The report of a store: its photos by objects, the remarks collected and sent at once; a photo pressed opens the viewer.
// A report not sent yet shows what the store has to shoot.
export function ReportWindow({ row, now, config, onNeedConfig, asked, onAsked, onClose, onChanged }: Props) {
 const [report, setReport] = useState<PhotoReportView | null>(null), [error, setError] = useState(""), [busy, setBusy] = useState(false), [at, setAt] = useState<number | null>(null);
 const sent = row.sent_at !== "", state = stateOf(row, now), stamp = `${row.status} ${row.sent_at} ${row.redone_at}`;
 // It is loaded again when its state has changed meanwhile.
 useEffect(() => {
  if (!row.id) { onNeedConfig(); return; }
  let active = true;
  loadPhotoReport(row.id).then(v => { if (active) { setReport(v); setError(""); } }, (e: Error) => { if (active) setError(e.message); });
  return () => { active = false; };
 }, [row.id, stamp, onNeedConfig]);
 const store = config?.stores.find(s => s.id === row.store.id), wanted: PhotoItem[] | null = report?.items ?? (row.id || !config ? null : store ? configItems(config, store) : []);
 const can = state === "new" && report?.status === "sent", notes = can ? asked : report ? openRemarks(report).filter(v => !redone(report, v)) : [];
 const photos = report && sent ? photosOf(report) : [], photo = at === null ? undefined : photos[at], day = row.due.slice(0, 10), [label, tone] = reportStates[state];
 async function check(input: Parameters<typeof checkPhotoReport>[1], text: string, close: boolean) {
  if (busy || !report) return;
  setBusy(true); setError("");
  try { const v = await checkPhotoReport(report.id, input); if (!close) setReport(v); else onAsked([]); onChanged(text, close); }
  catch (e) { setError((e as Error).message); }
  finally { setBusy(false); }
 }
 const back = () => { if (busy) return; if (at !== null) setAt(null); else onClose(); };
 const step = (by: number) => setAt(v => v === null ? v : Math.max(0, Math.min(photos.length - 1, v + by)));
 const typing = (t: EventTarget | null) => t instanceof HTMLElement && ["TEXTAREA", "INPUT", "SELECT"].includes(t.tagName);

 const cells = (item: PhotoItem) => {
  const list = photos.map((p, i) => ({ p, i })).filter(v => v.p.item?.id === item.id), extra = notes.find(v => v.object === item.id && v.extra);
  if (!list.length) return <div key={item.id} className="pf-p none"><span className="im">{report?.skipped[item.id] ? "Не снято" : "Фото нет"}</span><b>{itemTitle(item)}</b>{report?.skipped[item.id] && <small>Причина: {report.skipped[item.id]}</small>}</div>;
  return list.map(({ p, i }, n) => { const own = notes.find(v => v.object === item.id && !v.extra && v.frame === p.frame), q = own ?? (n ? undefined : extra), again = takenAgain(p);
   return <button key={p.shot.id} type="button" className={`pf-p${q ? " re" : ""}`} onClick={() => setAt(i)}><span className="im"><Picture src={photoUrl(p.shot.id, true)} lazy />{q ? <span className="eq-chip cc">{q.extra ? "Нужно ещё фото" : "Переснять"}</span> : again && <span className="eq-chip g">{again}</span>}</span><b>{itemTitle(item)}</b><small>{q ? q.text : frameTitle(item, p.frame)}</small></button>; });
 };
 const problems = photos.map((p, i) => ({ p, i })).filter(v => !v.p.item), text = rowText(row, now);
 const sub = sent ? [dayLabel(day), text.when[0].toLowerCase() + text.when.slice(1), report?.employee].filter(Boolean).join(" · ") : `${dayLabel(day)} · ${state === "wait" ? `срок до ${clock(row.due)}` : "отчёт не сдан"}`;
 return <Dialog ariaLabelledBy="pf-title" className="eq-app eq-dlg pf-m" closeOnBackdrop={at === null && !asked.length} onClose={back} onKeyDown={e => { if (at !== null && !typing(e.target) && (e.key === "ArrowLeft" || e.key === "ArrowRight")) { e.preventDefault(); step(e.key === "ArrowLeft" ? -1 : 1); } }}>
  <header className="pf-mh">{photo && <button type="button" className="pf-x" aria-label="К списку фото" onClick={() => setAt(null)}><PhotoIcon name="back" /></button>}<div><h2 id="pf-title">{row.store.name}</h2><small>{photo ? `${dayLabel(day)} · фото ${at! + 1} из ${photos.length}` : sub}</small></div>{!photo && <span className={`eq-chip ${tone}`}>{label}</span>}<button type="button" className="pf-x" aria-label="Закрыть" disabled={busy} onClick={onClose}><PhotoIcon name="close" /></button></header>
  {photo && report ? <Viewer key={photo.shot.id} report={report} photo={photo} can={can} notes={notes} first={at === 0} last={at === photos.length - 1} onStep={step} onAsk={v => onAsked([...asked.filter(q => !same(q, v)), v])} onTakeBack={v => onAsked(asked.filter(q => !same(q, v)))} />
   : <div className="pf-mb">
    {error && <p role="alert" className="eq-error">{error}</p>}
    {!sent && row.late && <div className="pf-note"><b>Магазин сообщил в {stampText(row.late.at, day)}:</b> {row.late.reason}. Сдаст до {row.late.till}.</div>}
    {!sent && row.ready > 0 && <p>Магазин начал съёмку: готово {row.ready} из {row.objects} объектов. Фото появятся здесь после отправки.</p>}
    {!wanted ? !error && <p role="status" className="dim">Загрузка…</p>
     : sent ? <>{groups.map(([key, title]) => { const list = wanted.filter(i => i.group === key); return list.length > 0 && <section key={key}><h3>{title}</h3><div className="pf-g">{list.map(cells)}</div></section>; })}
      {problems.length > 0 && <section><h3>Проблемные места</h3><div className="pf-g">{problems.map(({ p, i }) => <button key={p.shot.id} type="button" className="pf-p" onClick={() => setAt(i)}><span className="im"><Picture src={photoUrl(p.shot.id, true)} lazy /></span><small>{p.shot.note}</small></button>)}</div></section>}</>
     : <section><h3>Что магазин должен снять</h3>{wanted.length ? <div className="pf-l">{wanted.map(i => <div key={i.id}><span className="g">{itemTitle(i)}{i.comment && <small>{i.comment}</small>}</span><PhotoSpec rule={i} frames={i.frames.length} /></div>)}</div> : <p className="dim">У магазина нет оборудования и включённых участков.</p>}</section>}
   </div>}
  {!photo && report && sent && <footer className="pf-mf">
   {can ? notes.length ? <><span>Замечаний: {notes.length}. Магазин доснимет только эти кадры.</span><button type="button" className="eq-btn pri" disabled={busy} onClick={() => void check({ remarks: asked }, "Замечания отправлены магазину", true)}>Отправить на пересъёмку</button></>
     : <><span>Нажмите на фото, чтобы рассмотреть его или попросить переснять.</span><button type="button" className="eq-btn pri" disabled={busy} onClick={() => void check({ accept: true }, "Отчёт принят", true)}><PhotoIcon name="check" />Принять отчёт</button></>
    : state === "retake" ? <span>Замечания отправлены магазину в {stampText(report.retake_at, day)}{report.checked_by ? `, ${report.checked_by}` : ""}.</span>
    : state === "ok" && <><span>Принят в {stampText(report.checked_at, day)}{report.checked_by ? `, ${report.checked_by}` : ""}</span><button type="button" className="eq-btn" disabled={busy} onClick={() => void check({ reopen: true }, "Отчёт снова на проверке", false)}>Вернуть на проверку</button></>}</footer>}
 </Dialog>;
}
// One remark about a photo and one request for one more photo of an object.
const same = (a: Asked, b: Asked) => a.object === b.object && a.extra === b.extra && (a.extra || a.frame === b.frame);

type ViewerProps = { report: PhotoReportView; photo: Photo; can: boolean; notes: Asked[]; first: boolean; last: boolean; onStep: (by: number) => void; onAsk: (v: Asked) => void; onTakeBack: (v: Asked) => void };
// A photo large, next to it — the remarks, the same photo in the reports before (to compare) and how it is to be.
function Viewer({ report, photo, can, notes, first, last, onStep, onAsk, onTakeBack }: ViewerProps) {
 const [form, setForm] = useState<"again" | "extra" | null>(null), [text, setText] = useState(""), [before, setBefore] = useState<number | null>(null), [compare, setCompare] = useState(false);
 const { item, frame, shot } = photo, own = notes.filter(v => item && v.object === item.id && (v.extra || v.frame === frame)), earlier = earlierOf(report, photo), old = before === null ? undefined : earlier[before], guide = item && guideOf(item), again = takenAgain(photo), title = item ? itemTitle(item) : "Проблемное место";
 const big = (id: string, caption: string) => <div className="pf-one"><Picture src={photoUrl(id)} alt={caption || title} />{caption && <span className="pf-dt">{caption}</span>}</div>;
 const small = (id: string, caption: string, i: number | null) => <button key={id} type="button" className={`pf-pv${before === i ? " on" : ""}`} aria-pressed={before === i} onClick={() => { setBefore(i); if (i === null) setCompare(false); }}><Picture src={photoUrl(id, true)} lazy /><small>{caption}</small></button>;
 return <div className="pf-lb">
  <div className={`pf-big${old && compare ? " two" : ""}`}>{old && big(old.id, old.title)}{(!old || compare) && big(shot.id, old ? "Этот отчёт" : "")}
   {old && <button type="button" className="eq-btn pf-cmp" onClick={() => setCompare(v => !v)}>{compare ? "Только предыдущее" : "Сравнить с этим отчётом"}</button>}
   {!first && <button type="button" className="pf-ar l" aria-label="Предыдущее фото" onClick={() => onStep(-1)}><PhotoIcon name="back" /></button>}{!last && <button type="button" className="pf-ar r" aria-label="Следующее фото" onClick={() => onStep(1)}><PhotoIcon name="next" /></button>}</div>
  <div className="pf-inf"><div><h3 className="big">{title}</h3><p>{item ? frameTitle(item, frame) : shot.note}{again && ` · ${again.toLowerCase()}`}</p></div>
   {item && guide && <>
    {form ? <form className="pf-rq" onSubmit={e => { e.preventDefault(); const t = text.trim(); if (!t) return; onAsk({ object: item.id, frame, extra: form === "extra", text: t }); setForm(null); setText(""); }}><b>{form === "again" ? "Что исправить на фото" : "Что ещё снять"}</b>
      <div className="eq-chips">{reasons[form].map(r => <button key={r} type="button" className="eq-chip" onClick={() => setText(t => t.trim() ? `${t.trim()}. ${r}` : r)}>{r}</button>)}</div>
      <textarea rows={3} data-autofocus maxLength={maxText} placeholder="Комментарий для магазина" aria-label="Комментарий для магазина" value={text} onChange={e => setText(e.target.value)} />
      <div className="r"><button type="submit" className="eq-btn pri" disabled={!text.trim()}>Добавить замечание</button><button type="button" className="eq-btn" onClick={() => { setForm(null); setText(""); }}>Отмена</button></div></form>
     : <>{own.map(v => <div key={String(v.extra)} className="pf-note c"><b>{v.extra ? "Нужно ещё фото" : "Переснять"}:</b> {v.text}{can && <button type="button" className="eq-btn ghost" onClick={() => onTakeBack(v)}>Убрать</button>}</div>)}
      {can && <div className="r">{!own.some(v => !v.extra) && <button type="button" className="eq-btn danger" onClick={() => setForm("again")}><PhotoIcon name="again" />Переснять</button>}{!own.some(v => v.extra) && <button type="button" className="eq-btn" onClick={() => setForm("extra")}>Запросить ещё фото</button>}</div>}</>}
    <div className="pf-pvs"><h3>Предыдущие фото</h3>{earlier.length ? <div className="pf-pvl">{small(shot.id, "этот отчёт", null)}{earlier.map((v, i) => small(v.id, v.short, i))}</div> : <p className="dim">Этот кадр снят впервые</p>}{old?.remark && <div className="pf-note"><b>Замечание:</b> {old.remark}</div>}</div>
    <h3>Как должно быть</h3><PhotoSpec rule={item} />{guide.hint && <p>{guide.hint}</p>}{item.comment && <div className="pf-note"><b>Для этого магазина:</b> {item.comment}</div>}<p>{guide.check}</p>{guide.ok.length > 0 && <Picture className="sm" src={guide.ok[frame % guide.ok.length]} alt="Пример правильного фото" />}</>}
  </div></div>;
}
