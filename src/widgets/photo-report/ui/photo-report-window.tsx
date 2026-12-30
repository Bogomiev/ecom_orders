"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { preparePhoto } from "@/entities/markdown/photo";
import { addPhoto, deletePhoto, sendPhotoReport, skipObject, tellLate } from "@/entities/photo-report/api";
import {
 canShoot, clock, frameTitle, framesOf, frameWanted, freeFrame, guideOf, itemDone, itemTitle, lateHours, maxFrame, maxText, nextFrame, openRemarks, photoUrl, progressOf, PROBLEM, redone, shotOf, stampText,
 type PhotoItem, type PhotoReport,
} from "@/entities/photo-report/model";
import { PhotoIcon, PhotoSpec, Picture } from "@/entities/photo-report/ui";
import { dayLabel } from "@/entities/schedule/model";
import { useCurrentSeller } from "@/entities/seller";
import { Dialog } from "@/shared/ui/dialog";

type Page = { at: "list" } | { at: "item"; id: string } | { at: "problem"; file: File } | { at: "late" } | { at: "rules" };
type Run = (step: () => Promise<PhotoReport>) => Promise<PhotoReport | null>;
const problems = ["Не горит вывеска", "Не работает телевизор", "Протечка", "Повреждён потолок", "Повреждён пол", "Повреждена стена"];
const delays = ["Много покупателей", "Приёмка товара", "Не работает служебный смартфон"];
const groups = [["e", "Оборудование"], ["a", "Участки магазина"]] as const;

// The photo report of a store: what to shoot and what is shot, an object with its rules and examples, the camera of the device,
// the places to point at, «Не успеваю», the rules. Every photo is saved at once, so another device may go on with the report.
export function PhotoReportWindow({ report, now, onChange, onClose, onSent }: { report: PhotoReport; now: string; onChange: (r: PhotoReport) => void; onClose: () => void; onSent: (r: PhotoReport) => void }) {
 const seller = useCurrentSeller(), [page, setPage] = useState<Page>({ at: "list" }), [busy, setBusy] = useState(false), [error, setError] = useState("");
 const body = useRef<HTMLDivElement>(null), top = useRef(0), camera = useRef<HTMLInputElement>(null), shoot = useRef<(f: File) => void>(() => {});
 const again = report.status === "retake", open = canShoot(report), item = page.at === "item" ? report.items.find(i => i.id === page.id) : undefined, { items, done, left } = progressOf(report);
 useEffect(() => { if (body.current) body.current.scrollTop = page.at === "list" ? top.current : 0; }, [page]);
 const go = (to: Page) => { if (page.at === "list" && body.current) top.current = body.current.scrollTop; setError(""); setPage(to); };
 const run: Run = async step => {
  if (busy) return null;
  setBusy(true); setError("");
  try { const r = await step(); onChange(r); return r; } catch (e) { setError((e as Error).message); return null; } finally { setBusy(false); }
 };
 // The camera of a phone (a computer offers a file); what it gives goes to take.
 const take = (then: (f: File) => void) => { shoot.current = then; camera.current?.click(); };
 async function send() {
  if (!seller || left || busy) return;
  setBusy(true); setError("");
  try { onSent(await sendPhotoReport(report.id, seller.name)); } catch (e) { setError((e as Error).message); setBusy(false); }
 }
 const back = () => { if (busy) return; if (page.at === "list") onClose(); else go({ at: "list" }); };
 const [title, note] = page.at === "problem" ? ["Проблемное место", "Опишите, что не так"] : page.at === "late" ? ["Не успеваю сдать отчёт", "Сообщение увидит территориальный управляющий"] : page.at === "rules" ? ["Правила съёмки", "Коротко о главном"]
  : item ? [itemTitle(item), item.group === "e" ? "Оборудование" : "Участок магазина"] : ["Фотоотчёт", `${dayLabel(report.day)} · ${again ? `замечания от ${stampText(report.retake_at, report.day)}` : `сдать до ${clock(report.due)}`}`];

 const row = (i: PhotoItem) => {
  const asks = frameWanted(report, i).filter(v => !redone(report, v)), skipped = report.skipped[i.id], ready = itemDone(report, i), first = framesOf(report, i.id)[0], shot = first === undefined ? undefined : shotOf(report, i.id, first), taken = i.frames.filter((_, f) => shotOf(report, i.id, f)).length;
  const [tone, text] = asks.length ? ["c", asks.length > 1 ? `Замечаний: ${asks.length}` : asks[0].extra ? "Ещё фото" : "Переснять"] : skipped ? ["", "Не снято"] : ready || !open ? ["g", "Готово"] : ["", `${taken} из ${i.frames.length}`];
  return <button key={i.id} type="button" className={`pr-row${asks.length ? " late" : ready ? " ok" : ""}`} onClick={() => go({ at: "item", id: i.id })}>{shot ? <Picture src={photoUrl(shot.id, true)} lazy /> : <span className="ico"><PhotoIcon name={skipped ? "close" : "photo"} /></span>}
   <span className="txt"><b>{itemTitle(i)}</b>{asks.length || skipped ? <small>{asks.length ? asks[0].text : skipped}</small> : <PhotoSpec rule={i} frames={i.frames.length} />}</span><span className={`st ${tone}`}>{text}</span></button>;
 };
 const places = framesOf(report, PROBLEM).map(f => shotOf(report, PROBLEM, f)!);
 const list = <>
  {report.status === "ok" ? <div className="pr-note g">Отчёт принят.</div> : report.status === "sent" ? <div className="pr-note">Отчёт отправлен в {stampText(report.redone_at || report.sent_at, report.day)}. Если управляющий попросит переснять фото, задание снова появится здесь.</div>
   : again ? <div className="pr-note c">Управляющий посмотрел отчёт. Исправьте замечания и переснимите только эти кадры.</div>
   : <><div className="pr-bar"><b>Снято {done} из {report.items.length}</b><span><i style={{ width: `${report.items.length ? done / report.items.length * 100 : 0}%` }} /></span></div>{report.late && <div className="pr-note">Вы сообщили управляющему: {report.late.reason.toLocaleLowerCase("ru")}, сдадите до {report.late.till}.</div>}</>}
  {groups.map(([key, name]) => { const of = items.filter(i => i.group === key); return of.length > 0 && <section key={key}><h3>{name}</h3><div className="pr-rows">{of.map(row)}</div></section>; })}
  {!report.items.length && <p>У магазина нет оборудования и участков для съёмки. Сообщите территориальному управляющему.</p>}
  {!again && (open || places.length > 0) && <section><h3>Проблемные места</h3><div className="pr-rows">{places.map(s => <div key={s.id} className="pr-row"><Picture src={photoUrl(s.id, true)} lazy /><span className="txt">{s.note}</span>{open && <button type="button" className="pr-x" aria-label={`Убрать: ${s.note}`} disabled={busy} onClick={() => void run(() => deletePhoto(report.id, s.id))}><PhotoIcon name="close" /></button>}</div>)}
   {open && freeFrame(report, PROBLEM) <= maxFrame && <button type="button" className="pr-row" disabled={busy} onClick={() => take(file => go({ at: "problem", file }))}><span className="ico"><PhotoIcon name="alert" /></span><span className="txt"><b>Добавить проблемное место</b><small>Не горит вывеска, протечка, повреждены пол, стена или потолок</small></span></button>}</div></section>}</>;

 return <Dialog ariaLabelledBy="pr-title" className="pr pr-win" closeOnBackdrop={page.at === "list"} onClose={back}>
  <header className="pr-head">{page.at !== "list" && <button type="button" className="pr-x" aria-label="Назад" disabled={busy} onClick={back}><PhotoIcon name="back" /></button>}<div><h2 id="pr-title">{title}</h2><small>{note}</small></div>
   {page.at === "list" && <button type="button" className="pr-x q" aria-label="Правила съёмки" title="Правила съёмки" onClick={() => go({ at: "rules" })}>?</button>}<button type="button" className="pr-x" aria-label="Закрыть" disabled={busy} onClick={onClose}><PhotoIcon name="close" /></button></header>
  <input ref={camera} type="file" accept="image/*" capture="environment" hidden aria-label="Снять камерой устройства или выбрать файл" onChange={e => { const file = e.target.files?.[0]; e.target.value = ""; if (file) shoot.current(file); }} />
  {page.at === "list" ? <Body refs={body} error={error} foot={open && report.items.length > 0 && <><span>{left ? `Осталось ${again ? "переснять" : "снять"}: ${left}` : seller ? "Всё снято, можно отправлять" : "Выберите сотрудника вверху страницы: его имя попадёт в отчёт"}</span>{!again && left > 0 && <button type="button" onClick={() => go({ at: "late" })}>{report.late ? "Изменить время" : "Не успеваю"}</button>}<button type="button" className="pri" disabled={left > 0 || !seller || busy} onClick={() => void send()}>{busy ? "Отправляем…" : "Отправить"}</button></>}>{list}</Body>
   : item ? <ItemPage key={item.id} refs={body} report={report} item={item} busy={busy} error={error} run={run} take={take} onBack={back} />
   : page.at === "problem" ? <TextPage refs={body} error={error} busy={busy} chips={problems} label="Что не так и где" button="Добавить в отчёт" file={page.file} onSave={async text => { const r = await run(async () => addPhoto(report.id, { object: PROBLEM, frame: freeFrame(report, PROBLEM), note: text, content: await preparePhoto(page.file) })); if (r) go({ at: "list" }); }} />
   : page.at === "late" ? <TextPage refs={body} error={error} busy={busy} chips={delays} label="Причина" button="Сообщить" hours={lateHours(now, report.due)} onSave={async (text, till) => { const r = await run(() => tellLate(report.id, text, till)); if (r) go({ at: "list" }); }} />
   : <Body refs={body} error=""><Rules due={clock(report.due)} /></Body>}
 </Dialog>;
}

type Refs = { refs: React.RefObject<HTMLDivElement | null>; error: string };
const Body = ({ refs, error, foot, children }: Refs & { foot?: ReactNode; children: ReactNode }) => <><div className="pr-body" ref={refs}>{children}</div>{error && <p role="alert" className="pr-err">{error}</p>}{foot && <footer className="pr-foot">{foot}</footer>}</>;

type ItemProps = Refs & { report: PhotoReport; item: PhotoItem; busy: boolean; run: Run; take: (then: (f: File) => void) => void; onBack: () => void };
// An object: how to shoot it, its photos (one pressed is taken again) and the examples of the instruction.
function ItemPage({ refs, report, item, busy, error, run, take, onBack }: ItemProps) {
 const [reason, setReason] = useState<string | null>(null), [sending, setSending] = useState<{ frame: number; url: string } | null>(null);
 const guide = guideOf(item), again = report.status === "retake", open = canShoot(report), asks = again ? openRemarks(report).filter(v => v.object === item.id) : [], skipped = report.skipped[item.id], next = nextFrame(report, item);
 const own = item.frames.map((_, i) => i), slots = [...new Set([...own, ...framesOf(report, item.id), ...asks.map(v => v.frame)])].sort((a, b) => a - b), free = freeFrame(report, item.id, item.frames.length);
 const url = sending?.url;
 useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
 const shoot = (frame: number) => take(file => { setSending({ frame, url: URL.createObjectURL(file) }); void run(async () => addPhoto(report.id, { object: item.id, frame, note: "", content: await preparePhoto(file) })).then(() => setSending(null)); });
 const slot = (frame: number) => {
  const ask = asks.find(v => v.frame === frame), shot = shotOf(report, item.id, frame), src = sending?.frame === frame ? sending.url : shot && photoUrl(shot.id, true), locked = !open || busy || again && !ask, name = frameTitle(item, frame), waits = ask && !redone(report, ask);
  return <div key={frame} className={`pr-slot${src ? " f" : ""}${waits ? " r" : ""}`}><button type="button" disabled={locked} aria-label={`${name}: ${shot ? "снять заново" : "сделать фото"}`} onClick={() => shoot(frame)}>{src ? <Picture src={src} /> : <PhotoIcon name="photo" />}{sending?.frame === frame && <em role="status">Сохраняем…</em>}</button>
   <span>{name}{ask && <small className={waits ? "c" : "g"}>{waits ? ask.extra ? "Снять" : "Переснять" : "Снято"}</small>}</span>{open && !again && shot && frame >= item.frames.length && <button type="button" className="pr-link" disabled={busy} onClick={() => void run(() => deletePhoto(report.id, shot.id))}>Убрать</button>}</div>;
 };
 const skip = async (text: string) => { const r = await run(() => skipObject(report.id, item.id, text)); if (r && text) onBack(); };
 return <Body refs={refs} error={error} foot={open && !skipped && <><span>{next !== null && item.frames.length > 1 ? frameTitle(item, next) : ""}</span>{next === null ? <button type="button" className="pri" disabled={busy} onClick={onBack}>Готово, к списку</button> : <button type="button" className="pri" disabled={busy} onClick={() => shoot(next)}><PhotoIcon name="photo" />Сделать фото</button>}</>}>
  {asks.map(v => <div key={v.frame} className={`pr-note ${redone(report, v) ? "g" : "c"}`}><b>{v.extra ? "Нужно ещё фото" : `Переснять${item.frames.length > 1 ? `, ${frameTitle(item, v.frame).toLocaleLowerCase("ru")}` : ""}`}:</b> {v.text}</div>)}
  <PhotoSpec rule={item} frames={item.frames.length} long />{guide.hint && <p>{guide.hint}</p>}{item.comment && <div className="pr-note i"><b>Для вашего магазина:</b> {item.comment}</div>}
  {open && <div className="pr-note"><b>Перед съёмкой проверьте:</b> {guide.check[0].toLocaleLowerCase("ru") + guide.check.slice(1)}</div>}
  {skipped ? <div className="pr-note">Не снято: {skipped} {open && !again && <button type="button" className="pr-link" disabled={busy} onClick={() => void skip("")}>Снять всё-таки</button>}</div> : <div className="pr-slots">{slots.map(slot)}</div>}
  {open && !again && !skipped && next === null && free <= maxFrame && <button type="button" className="pr-link" disabled={busy} onClick={() => shoot(free)}>Добавить ещё кадр</button>}
  {(guide.ok.length > 0 || guide.no.length > 0) && <section><h3>Примеры</h3><div className="pr-ex">{guide.ok.map(src => <figure key={src}><Picture src={src} alt="Пример правильного фото" lazy /><b>Верно</b></figure>)}{guide.no.map(([src, why]) => <figure key={src} className="b"><Picture src={src} alt="Пример неверного фото" lazy /><b>Неверно</b>{why}</figure>)}</div></section>}
  {open && !again && !skipped && !framesOf(report, item.id).length && (reason === null ? <button type="button" className="pr-link" disabled={busy} onClick={() => setReason("")}>Не могу снять этот объект</button>
   : <form className="pr-form" onSubmit={e => { e.preventDefault(); if (reason.trim()) void skip(reason.trim()); }}><label>Почему нельзя снять<input autoFocus maxLength={maxText} placeholder="Например, стойку увезли на ремонт" value={reason} onChange={e => setReason(e.target.value)} /></label><button type="submit" disabled={busy || !reason.trim()}>Сохранить причину</button></form>)}
 </Body>;
}

type TextProps = Refs & { busy: boolean; chips: string[]; label: string; button: string; file?: File; hours?: string[]; onSave: (text: string, till: string) => Promise<void> };
// A text with the usual answers at hand: what is wrong on the photo, or why the report will be late and by when.
function TextPage({ refs, error, busy, chips, label, button, file, hours, onSave }: TextProps) {
 const [text, setText] = useState(""), [till, setTill] = useState(hours?.[0] ?? ""), [url] = useState(() => file ? URL.createObjectURL(file) : "");
 useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
 const ready = text.trim() !== "";
 return <Body refs={refs} error={error} foot={<><span /><button type="button" className="pri" disabled={busy || !ready} onClick={() => void onSave(text.trim(), till)}>{busy ? "Сохраняем…" : button}</button></>}>
  {url && <Picture className="pr-taken" src={url} alt="Сделанный снимок" />}
  <div className="pr-chips">{chips.map(c => <button key={c} type="button" onClick={() => setText(t => t.trim() ? `${t.trim()}. ${c}` : c)}>{c}</button>)}</div>
  <div className="pr-form"><label>{label}<textarea rows={3} maxLength={maxText} value={text} onChange={e => setText(e.target.value)} /></label>{hours && <label>Когда сдадите<select value={till} onChange={e => setTill(e.target.value)}>{hours.map(h => <option key={h} value={h}>до {h}</option>)}</select></label>}</div></Body>;
}

const Rules = ({ due }: { due: string }) => <>
 <section><h3>Перед съёмкой</h3><ul><li>Товар разложен аккуратно, лицом к покупателю, пустых мест нет.</li><li>Ценники напечатаны по утверждённым шаблонам, стоят в ценникодержателях, стопперы актуальны.</li><li>Чисто, в кадре нет посторонних предметов.</li><li>Журналы заполнены.</li></ul></section>
 <section><h3>Как снимать</h3><ul><li>Снимайте на служебный смартфон. Проверьте, что объектив чистый.</li><li>На фото должны читаться товар, ценники и записи в журналах.</li><li>Личный телефон можно использовать, только если служебный не работает и управляющий разрешил.</li></ul></section>
 <section><h3>Сдача</h3><ul><li>Отчёт сдаёт продавец, который работает в этот день, до {due}.</li><li>Сначала обслужите покупателей, снимайте в свободное время.</li><li>Не успеваете — нажмите «Не успеваю», сообщение увидит управляющий.</li><li>Управляющий может попросить переснять фото или сделать ещё одно.</li></ul></section></>;
