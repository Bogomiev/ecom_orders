"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { formatRange, type TemperatureMode } from "@/entities/equipment-type/model";
import { assignDraft, assignReady, dueOptions, OTHER_WORK, splitContractors, termOf, visitOptions, visitText, WORKS, type Contractor, type EquipmentRequest, type RequestAction, type TechnicianView } from "@/entities/equipment-request/model";
import { judge, shortDay, typedValue } from "@/entities/temperature/model";
import { Dialog } from "@/shared/ui/dialog";
import { Glyph } from "@/widgets/temperatures";

// The steps of a technician are taken in a sheet at the bottom of the phone. A step sent returns "" or why it was refused.
type Sent = Promise<string>;
function Sheet({ title, busy, dirty, error, onClose, footer, children }: { title: string; busy?: boolean; dirty?: boolean; error?: string; onClose: () => void; footer?: ReactNode; children: ReactNode }) {
 return <Dialog ariaLabelledBy="sv-title" className="sv sv-sheet" closeOnBackdrop={!busy && !dirty} onClose={() => { if (!busy) onClose(); }}>
  <header><h2 id="sv-title">{title}</h2><button type="button" className="sv-back" aria-label="Закрыть" disabled={busy} onClick={onClose}>×</button></header>
  <div className="body">{children}{error && <p role="alert" className="sv-err">{error}</p>}</div>
  {footer && <footer>{footer}</footer>}
 </Dialog>;
}
// The choices as large buttons.
function Choice<T extends string | number>({ items, value, onPick }: { items: [T, string][]; value: T | T[]; onPick: (v: T) => void }) {
 return <div className="sv-ch">{items.map(([k, l]) => { const on = Array.isArray(value) ? value.includes(k) : value === k; return <button key={k} type="button" className={on ? "on" : ""} aria-pressed={on} onClick={() => onPick(k)}>{l}</button>; })}</div>;
}

// The camera reads the label where the browser can (Chrome on Android), elsewhere the code is typed.
type Detector = { detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
const detectorOf = () => (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
function Camera({ onCode }: { onCode: (code: string) => void }) {
 const video = useRef<HTMLVideoElement>(null), [state, setState] = useState<"wait" | "on" | "off">(() => detectorOf() && navigator.mediaDevices ? "wait" : "off"), found = useRef(onCode);
 useEffect(() => { found.current = onCode; });
 const works = state !== "off";
 useEffect(() => {
  if (!works) return;
  let stream: MediaStream | null = null, timer = 0, alive = true, last = "";
  const detector = new (detectorOf()!)({ formats: ["qr_code"] });
  const look = async () => {
   const codes = await detector.detect(video.current!).catch(() => []);
   if (!alive) return;
   // The same label in the frame is told once.
   if (codes[0] && codes[0].rawValue !== last) { last = codes[0].rawValue; found.current(last); }
   timer = window.setTimeout(() => void look(), 250);
  };
  navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } }).then(async s => {
   stream = s;
   if (!alive) { s.getTracks().forEach(t => t.stop()); return; }
   video.current!.srcObject = s; await video.current!.play(); setState("on"); void look();
  }).catch(() => { if (alive) setState("off"); });
  return () => { alive = false; clearTimeout(timer); stream?.getTracks().forEach(t => t.stop()); };
 }, [works]);
 return <>{works && <video ref={video} className="sv-video" muted playsInline />}<div className="sv-cam"><Glyph name="scan" /><p>{state === "on" ? "Наведите камеру на ярлык оборудования." : state === "wait" ? "Включаем камеру…" : "Введите код, который напечатан на ярлыке под QR."}</p></div></>;
}

export function ScanSheet({ onFind, onClose }: { onFind: (code: string) => string; onClose: () => void }) {
 const [code, setCode] = useState(""), [error, setError] = useState("");
 return <Sheet title="Сканировать QR" error={error} onClose={onClose} footer={<button type="submit" form="sv-scan" className="sv-btn acc" disabled={!code.trim()}>Найти</button>}>
  <Camera onCode={v => setError(onFind(v))} />
  <form id="sv-scan" onSubmit={e => { e.preventDefault(); if (code.trim()) setError(onFind(code)); }}><label className="sv-f">Код с ярлыка<input autoComplete="off" autoCapitalize="characters" enterKeyHint="search" placeholder="EQ-42" value={code} onChange={e => { setCode(e.target.value); setError(""); }} /></label></form>
 </Sheet>;
}

export function VisitSheet({ now, busy, onPick, onClose }: { now: string; busy: boolean; onPick: (visit: string) => Sent; onClose: () => void }) {
 const [error, setError] = useState("");
 return <Sheet title="Когда приедете?" busy={busy} error={error} onClose={onClose}>
  <div className="sv-opt">{visitOptions(now).map(v => { const text = visitText(v, now); return <button key={v} type="button" className="sv-btn" disabled={busy} onClick={() => void onPick(v).then(setError)}>{text[0].toUpperCase() + text.slice(1)}</button>; })}</div>
  <small>Время увидят магазин и центральный офис.</small>
 </Sheet>;
}

export function ContractorSheet({ request: q, view, busy, onSave, onClose }: { request: EquipmentRequest; view: TechnicianView; busy: boolean; onSave: (contractor: number, due: string, comment: string) => Sent; onClose: () => void }) {
 const { now, contractors } = view, edit = q.status === "ext";
 const [draft, setDraft] = useState(() => ({ ...assignDraft(q, contractors, now), to: "contractor" as const }));
 const [termSet, setTermSet] = useState(edit && !q.late), [error, setError] = useState("");
 const { own, near, far } = splitContractors(contractors, q.store.id, draft.contractor);
 const pick = (list: Contractor[]) => <Choice items={list.map(c => [c.id, c.name])} value={draft.contractor} onPick={id => setDraft(d => ({ ...d, contractor: id, due: termSet ? d.due : termOf(now, list.find(c => c.id === id)!.days) }))} />;
 const term = (due: string) => { setTermSet(true); setDraft(d => ({ ...d, due })); };
 return <Sheet title={edit ? "Срок у подрядчика" : "Передать подрядчику"} busy={busy} dirty={draft.comment !== ""} error={error} onClose={onClose}
  footer={<button type="button" className="sv-btn acc" disabled={busy || !assignReady(draft, now)} onClick={() => void onSave(draft.contractor, draft.due, draft.comment.trim()).then(setError)}>{edit ? "Сохранить" : "Передать"}</button>}>
  <div className="sv-f"><span>Кому</span>{pick(near)}{!own && <small>К этому магазину подрядчик не привязан.</small>}
   {far.length > 0 && <details open={!near.length}><summary>Другие подрядчики</summary>{pick(far)}</details>}<small>Список ведёт центральный офис.</small></div>
  <div className="sv-f"><span>Ориентировочный срок выполнения</span><Choice items={dueOptions(now, contractors.find(c => c.id === draft.contractor)?.days).map(d => [d, `до ${shortDay(d)}`])} value={draft.due} onPick={term} />
   <label className="sv-date">Другая дата<input type="date" min={now.slice(0, 10)} value={draft.due} onChange={e => term(e.target.value)} /></label></div>
  <label className="sv-f"><span>Номер заявки у подрядчика или комментарий</span><textarea rows={2} maxLength={500} value={draft.comment} onChange={e => setDraft(d => ({ ...d, comment: e.target.value }))} /></label>
 </Sheet>;
}

type Result = "repaired" | "part" | "replace";
const results: [Result, string][] = [["repaired", "Отремонтировано"], ["part", "Нужна запчасть"], ["replace", "Нужна замена"]];
// The result of the work: what has been done with the temperature after it, what part is awaited, why it cannot be repaired.
export function FinishSheet({ now, mode, busy, onSave, onClose }: { now: string; mode: TemperatureMode | null; busy: boolean; onSave: (action: RequestAction, text: string) => Sent; onClose: () => void }) {
 const [result, setResult] = useState<Result | null>(null), [works, setWorks] = useState<string[]>([]), [comment, setComment] = useState(""), [error, setError] = useState("");
 const [raw, setRaw] = useState(""), [minus, setMinus] = useState(mode !== null && mode.hi <= 0), [part, setPart] = useState(""), [due, setDue] = useState(() => termOf(now, 4));
 const value = typedValue({ raw, minus }), typed = typeof value === "number", other = works.includes(OTHER_WORK), note = comment.trim();
 const ready = result === "repaired" ? works.length > 0 && typed && (!other || note !== "") : result === "part" ? part.trim() !== "" && due >= now.slice(0, 10) : result === "replace" && note !== "";
 function save() {
  if (!ready || busy) return;
  const sent = result === "repaired" ? onSave({ action: "repaired", works, value: value as number, comment: note }, "Готово. Магазин сделает контрольный замер")
   : result === "part" ? onSave({ action: "part", part: part.trim(), due }, "Заявка ждёт запчасть") : onSave({ action: "replace", comment: note }, "Передано в центральный офис");
  void sent.then(setError);
 }
 const area = (label: string) => <label className="sv-f"><span>{label}</span><textarea rows={2} maxLength={500} value={comment} onChange={e => setComment(e.target.value)} /></label>;
 return <Sheet title="Завершить работу" busy={busy} dirty={result !== null} error={error} onClose={onClose}
  footer={<button type="button" className="sv-btn go" disabled={busy || !ready} onClick={save}>{result === "part" ? "Ждать запчасть" : result === "replace" ? "Передать в офис" : "Готово"}</button>}>
  <div className="sv-res" role="group" aria-label="Результат">{results.map(([k, l]) => <button key={k} type="button" className={result === k ? `on ${k}` : ""} aria-pressed={result === k} onClick={() => setResult(k)}>{l}</button>)}</div>
  {result === "repaired" && <>
   <div className="sv-f"><span>Что сделали</span><Choice items={WORKS.map(w => [w, w])} value={works} onPick={w => setWorks(v => v.includes(w) ? v.filter(x => x !== w) : [...v, w])} /></div>
   <div className="sv-f"><span>Температура после ремонта{mode && `, норма ${formatRange(mode)}`}</span><span className={`sv-t${value === "bad" ? " bad" : ""}`}><button type="button" aria-label={`Знак: ${minus ? "минус" : "плюс"}. Сменить`} onClick={() => setMinus(v => !v)}>{minus ? "−" : "+"}</button><input inputMode="decimal" autoComplete="off" aria-label="Температура после ремонта" aria-invalid={value === "bad"} value={raw} onChange={e => setRaw(e.target.value)} /><i>°C</i></span>
    {value === "bad" ? <small className="bad">Проверьте число</small> : typed && mode && (judge(mode, value) === "ok" ? <small className="ok">в норме</small> : <small className="warn">пока не в норме, магазин проверит через 30 минут</small>)}</div>
   {area(other ? "Что именно сделали" : "Комментарий, если нужен")}</>}
  {result === "part" && <><label className="sv-f"><span>Какая запчасть нужна</span><input autoComplete="off" maxLength={200} value={part} onChange={e => setPart(e.target.value)} /></label>
   <div className="sv-f"><span>Когда ждать</span><Choice items={[1, 4, 10].map(n => { const d = termOf(now, n); return [d, `до ${shortDay(d)}`]; })} value={due} onPick={setDue} /><label className="sv-date">Другая дата<input type="date" min={now.slice(0, 10)} value={due} onChange={e => setDue(e.target.value)} /></label></div></>}
  {result === "replace" && area("Почему ремонтировать нельзя")}
 </Sheet>;
}
