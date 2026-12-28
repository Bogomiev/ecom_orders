"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { findMarkdownProduct, loadStoreMarkdowns } from "@/entities/markdown/api";
import { addClosedKinds, displayName, formatDate, formatPrice, formatQuantity, formatQuantityInput, kindTexts, scannedMark, type GoodsKind, type Markdown, type MarkdownProduct } from "@/entities/markdown/model";
import { isTouchDevice } from "@/entities/markdown/photo";
import { completeShelfLifeTask, loadShelfLifeTask, saveShelfLifeItem, startShelfLifeTask } from "@/entities/shelf-life/api";
import {
 actionBlock, daysLabel, expiryOf, leftOf, lotErrors, markdownPercent, parseAmount, returnText, termText, toneOf,
 type LotAction, type LotDraft, type ShelfLifeTask, type ShelfLifeTaskItem,
} from "@/entities/shelf-life/model";
import { Dialog } from "@/shared/ui/dialog";
import { LoadingDots } from "@/shared/ui/loading-dots";
import { MarkdownForm } from "@/widgets/markdown/ui/markdown-form";
import { Toast, useToast } from "@/widgets/markdown/ui/markdown-ui";
import { countedText, draftLots, groupItems, itemView, lotAdvice, lotInputs, taskCounts, type ItemFilter, type ItemView, type LotAdvice } from "../model/shelf-life-task";
import "./shelf-life-task.css";

export type ShelfLifeTaskProps = { task_id: number; onClose: () => void };

const subscribeNone = () => () => {};
const svg = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
const icons = {
 task: <svg {...svg}><rect x="4" y="5" width="16" height="16" rx="2" /><path d="M4 10h16M9 3v4M15 3v4M12 13v3l2 1.5" /></svg>,
 search: <svg {...svg}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>,
 chevron: <svg {...svg} className="sl-chev"><path d="M9 6l6 6-6 6" /></svg>,
 yes: <svg {...svg} strokeWidth={2.5}><path d="M20 6 9 17l-5-5" /></svg>,
 info: <svg {...svg}><circle cx="12" cy="12" r="9.5" /><path d="M12 11v6M12 7.5v.01" /></svg>,
};
const actionNames: Record<LotAction, string> = { markdown: "Уценка", return: "Возврат", writeoff: "Списание" };
// The actions of a date — only icons, as in the prototype; the name is in the tip.
const actionTitles: Record<LotAction, string> = { markdown: "Уценить", return: "Вернуть поставщику", writeoff: "Списать" };
const actionIcons: Record<LotAction, ReactNode> = {
 markdown: <svg {...svg}><path d="M19 5 5 19" /><circle cx="6.5" cy="6.5" r="2.5" /><circle cx="17.5" cy="17.5" r="2.5" /></svg>,
 return: <svg {...svg}><path d="M9 14 4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></svg>,
 writeoff: <svg {...svg}><circle cx="12" cy="12" r="9.5" /><path d="m5.3 5.3 13.4 13.4" /></svg>,
};
const actionOrder: LotAction[] = ["markdown", "return", "writeoff"];
// «Списание» is hidden in the store for now and adding a return is closed: the task marks such a date without a request.
const closedKinds: readonly GoodsKind[] = [...addClosedKinds, "writeoff"];
const requestStatus: Record<string, string> = { pending: "на согласовании", approved: "согласована", rejected: "отклонена", done: "завершена", cancelled: "отозвана" };
const dueTime = (due: string) => due.slice(11, 16);

// «Контроль сроков годности» (from the prototype «Задание магазина — контроль сроков годности»): the positions of the
// store with a shelf life by the rules of the network, by the storage groups, the nearest expiry first. A position opens
// its dates on the shelf: the quantity of each date, and for a date to sell off — a request for a markdown, a return or
// a write-off (the form of the request opens with the product and the date).
export function ShelfLifeTaskView({ task_id, onClose }: ShelfLifeTaskProps) {
 const [task, setTask] = useState<ShelfLifeTask | null>(null);
 const [error, setError] = useState("");
 const [version, setVersion] = useState(0);
 const [query, setQuery] = useState("");
 const [filter, setFilter] = useState<ItemFilter>("all");
 const [closed, setClosed] = useState<string[]>([]);
 const [openID, setOpenID] = useState<string | null>(null);
 const [completing, setCompleting] = useState<"ask" | "busy" | null>(null);
 const [toast, setToast] = useState("");
 useEffect(() => {
  let active = true;
  loadShelfLifeTask(task_id).then(v => { if (active) { setTask(v); setError(""); } }).catch((e: Error) => { if (active) setError(e.message); });
  return () => { active = false; };
 }, [task_id, version]);
 useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 3200); return () => clearTimeout(t); }, [toast]);

 const today = task?.today ?? "";
 const views = useMemo(() => task ? task.items.map(v => itemView(v, task.today)) : [], [task]);
 const counts = taskCounts(views);
 const groups = groupItems(views, { query, filter });
 const open = task?.status === "new" || task?.status === "in_progress";
 const opened = openID ? task?.items.find(v => v.product_id === openID) ?? null : null;
 const late = task && open && task.due && `${today}T${new Date().toTimeString().slice(0, 5)}` > task.due;
 async function complete() {
  setCompleting("busy"); setError("");
  try { if (task?.status === "new") await startShelfLifeTask(task_id); await completeShelfLifeTask(task_id); onClose(); }
  catch (e) { setError((e as Error).message); setCompleting(null); }
 }
 const chip = (value: ItemFilter, label: string, n: number, extra = "") => <button type="button" className={`sl-filter${extra}${filter === value ? " on" : ""}`} aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}<b>{n}</b></button>;

 return <Dialog ariaLabelledBy="sl-task-title" onClose={() => { if (!opened && !completing) onClose(); }} closeOnBackdrop={false} className="sl-task">
  <header className="sl-head">
   <span className="sl-icon">{icons.task}</span>
   <div className="sl-title"><h2 id="sl-task-title">Контроль сроков годности</h2>
    {task && <small>{task.store_name}{task.due && <> · выполнить до <b className={late ? "late" : ""}>{dueTime(task.due)}</b></>} · {formatDate(today)}</small>}</div>
   {task && <span className="sl-count">{counts.total}</span>}
   <span className="sl-sp" />
   {open && <button type="button" className={`sl-complete${counts.checked < counts.total ? " early" : ""}`} onClick={() => setCompleting("ask")}>Завершить</button>}
   <button type="button" className="sl-close" aria-label="Закрыть" onClick={onClose}>×</button>
  </header>
  {task && task.items.length > 0 && <div className="sl-tools">
   <label className="sl-search">{icons.search}<input type="search" placeholder="Название, код или штрихкод" aria-label="Найти товар" value={query} onChange={e => setQuery(e.target.value)} /></label>
   {chip("all", "Все", counts.total)}
   {chip("todo", "Не проверено", counts.total - counts.checked)}
   {chip("expired", "Просрочено", counts.expired, " crit")}
   {chip("requests", "С заявками", counts.requests)}
   <div className="sl-progress">Проверено {counts.checked} из {counts.total}<div className="bar"><span style={{ width: `${counts.total ? counts.checked / counts.total * 100 : 0}%` }} /></div></div>
  </div>}
  <div className="sl-body">
   {error && <p role="alert" className="sl-error">{error}{!task && <button type="button" onClick={() => setVersion(v => v + 1)}>Повторить</button>}</p>}
   {!task && !error && <p role="status" className="sl-empty"><LoadingDots /></p>}
   {task && !open && <p className="sl-note">Задание {task.status === "completed" ? "завершено" : "отменено"}, даты изменить нельзя.</p>}
   {task && open && counts.checked === 0 && counts.total > 0 && <p className="sl-note">Откройте каждую позицию, найдите товар на полке и укажите даты производства и количество. Если дата подходит к концу срока — оформите уценку прямо из позиции.</p>}
   {groups.map(g => { const isOpen = !closed.includes(g.name), done = g.items.filter(v => v.checked).length;
    return <section key={g.name} className="sl-group">
     <button type="button" className={`sl-sub${isOpen ? " open" : ""}`} aria-expanded={isOpen} onClick={() => setClosed(v => v.includes(g.name) ? v.filter(x => x !== g.name) : [...v, g.name])}>
      {icons.chevron}{g.name || "Без группы хранения"}<span className="cnt">{g.items.length}</span><span className="state">{done === g.items.length ? <span className="done">всё проверено ✓</span> : <>проверено {done} из {g.items.length}</>}</span></button>
     {isOpen && g.items.map(v => <Row key={v.item.product_id} v={v} onOpen={() => setOpenID(v.item.product_id)} />)}
    </section>; })}
   {task && !groups.length && <p className="sl-empty">{!task.items.length ? "Товаров для контроля нет: сроки годности задаёт офис, в задание попадают товары на остатке по правилам сети" : query ? "Ничего не найдено" : filter === "todo" ? "Всё проверено ✓" : filter === "expired" ? "Просрочки нет ✓" : "Позиций с заявками нет"}</p>}
  </div>
  {toast && <div className="sl-toast" role="status"><span className="tick">✓</span>{toast}</div>}
  {opened && task && <ItemDialog key={opened.product_id} task={task} item={opened} editable={open} onClose={() => setOpenID(null)}
   onSaved={(text, close) => { setToast(text); setVersion(v => v + 1); if (close) setOpenID(null); }} />}
  {completing && <Dialog ariaLabel="Завершить задание?" onClose={() => { if (completing !== "busy") setCompleting(null); }} className="sl-confirm">
   <p>Завершить задание?</p>
   {counts.checked < counts.total && <small>Не проверено позиций: {counts.total - counts.checked}. Задание будет завершено не полностью.</small>}
   <div><button type="button" className="primary" disabled={completing === "busy"} onClick={() => void complete()}>Да{completing === "busy" && <LoadingDots />}</button><button type="button" disabled={completing === "busy"} onClick={() => setCompleting(null)}>Нет</button></div>
  </Dialog>}
 </Dialog>;
}

function Row({ v, onOpen }: { v: ItemView; onOpen: () => void }) {
 const t = v.left === null ? null : termText(v.left), it = v.item;
 return <button type="button" className={`sl-row t-${v.tone}${v.checked ? " checked" : ""}`} onClick={onOpen}>
  <span className="nm"><b>{displayName(it.name)}</b><small><span className="code">{it.code}</span>{it.source === "added" && <span className="tag">добавлено</span>}{it.marked && <span className="tag">маркировка</span>}</small></span>
  <span className="cell"><small>Остаток</small>{it.stock === null ? "—" : formatQuantity(it.stock, it.is_weight)}</span>
  <span className="cell"><small>Срок</small>{daysLabel(it.shelf_life)}</span>
  <span className="cell"><small>{v.checked ? "Ранняя дата" : it.last ? "По прошлому контролю" : "Дата"}</small>{v.produced ? <>{formatDate(v.produced)}<i> → {formatDate(expiryOf(v.produced, it.shelf_life))}</i></> : <span className="dim">{v.checked ? "распродано" : "не известна"}</span>}</span>
  <span className="term">{t ? <><b>{t.big}</b><small>{t.small}</small></> : <small>—</small>}</span>
  <span className="st">{v.checked ? <span className="ok">{icons.yes}{it.checked_at.slice(11)}</span> : <span className="todo">проверить</span>}
   {it.requests.length > 0 && <span className="req">заявок: {it.requests.length}</span>}</span>
  {icons.chevron}
 </button>;
}

type Form = { kind: LotAction; index: number; list: Markdown[] };
// The scanning of the packages of a date: each scan with what it added (a piece, the weight of a label) and its marking code.
type Scan = { index: number; log: { add: number; mark: string }[]; error: string; busy: boolean };

const scanIcon = <svg {...svg}><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" /><path d="M7 8v8M10 8v8M13 8v8M17 8v8" /></svg>;
const notFound = (text: string) => /not found|не найден/i.test(text) || text === "Ошибка RMS";
const termOf = (left: number) => left < 0 ? `просрочен на ${daysLabel(-left)}` : left === 0 ? "последний день" : `осталось ${daysLabel(left)}`;

// A position (as in the prototype): the stock by the books and the sales, the reasons for its dates with the action to
// take lit in the row; the dates on the shelf and in the back room with the quantity of each (− and +, or scanning the
// packages), the action of a date (a markdown, a return or a write-off — the form of the request opens with the product
// and the date), what is counted against the books, the requests made.
function ItemDialog({ task, item, editable, onClose, onSaved }: { task: ShelfLifeTask; item: ShelfLifeTaskItem; editable: boolean; onClose: () => void; onSaved: (text: string, close: boolean) => void }) {
 const [lots, setLots] = useState<LotDraft[]>(() => draftLots(item));
 const [busy, setBusy] = useState("");
 const [error, setError] = useState("");
 const [show, setShow] = useState(false);
 const [form, setForm] = useState<Form | null>(null);
 const [formToast, setFormToast] = useToast();
 const [scan, setScan] = useState<Scan | null>(null);
 const [code, setCode] = useState("");
 const scanRef = useRef<HTMLInputElement>(null);
 const known = useRef(new Map<string, MarkdownProduct>());
 const mobile = useSyncExternalStore(subscribeNone, isTouchDevice, () => false);
 const today = task.today, w = item.is_weight, problem = lotErrors(lots, today, w);
 useEffect(() => { if (scan && !scan.busy) scanRef.current?.focus(); }, [scan]);
 const patch = (i: number, v: Partial<LotDraft>) => setLots(l => l.map((x, k) => k === i ? { ...x, ...v } : x));
 const unit = w ? "кг" : "шт";
 const round = (n: number) => Math.max(0, Math.round(n * 1000) / 1000);
 // − and + of the quantity of a date: a piece, or 0,1 kg of a weighed product.
 const step = (i: number, d: number) => { const next = round((parseAmount(lots[i].quantity, w) ?? 0) + d * (w ? 0.1 : 1));
  patch(i, { quantity: formatQuantityInput(next, w), ...(next === 0 ? { action: undefined } : {}) }); };

 // A scanned code to its product: a marking code by the GTIN in it (as EAN-13 first); the found ones are kept.
 async function lookup(value: string) {
  const mark = scannedMark(value);
  let last: unknown;
  for (const c of mark ? mark.barcodes : [value]) {
   const hit = known.current.get(c);
   if (hit) return hit;
   try { const p = await findMarkdownProduct(task.store_id, c); known.current.set(c, p); return p; }
   catch (e) { last = e; if (!notFound((e as Error).message)) break; }
  }
  throw last;
 }
 // A package scanned into the open date: the first scan counts the date again from zero, every next one adds a piece
 // (the weight of a weighed label); another product, a factory code of a weighed one, a marking code twice — an error.
 async function addScan(raw: string) {
  const value = raw.trim();
  if (!scan || scan.busy || !value) return;
  setCode("");
  const fail = (text: string) => setScan(s => s && { ...s, error: text, busy: false });
  const mark = scannedMark(value)?.mark ?? "";
  if (item.marked && !mark) { fail("Товар маркированный — сканируйте код маркировки (DataMatrix) упаковки"); return; }
  if (mark && scan.log.some(v => v.mark === mark)) { fail("Эта упаковка уже отсканирована"); return; }
  let add = 1;
  if (w || mark || value !== item.barcode) {
   setScan(s => s && { ...s, busy: true, error: "" });
   try {
    const p = await lookup(value);
    if (p.id !== item.product_id) { fail("Это другой товар — проверьте упаковку"); return; }
    if (w) add = p.quantity;
    if (!add) { fail("Это весовой товар — сканируйте этикетку с весом, а не заводской штрихкод"); return; }
   } catch (e) { const text = (e as Error).message; fail(notFound(text) ? "Штрихкод не найден — отсканируйте ещё раз" : text); return; }
  }
  const index = scan.index, first = !scan.log.length;
  setLots(l => l.map((x, k) => k === index ? { ...x, quantity: formatQuantityInput(round((first ? 0 : parseAmount(x.quantity, w) ?? 0) + add), w) } : x));
  setScan(s => s && { ...s, log: [...s.log, { add, mark }], error: "", busy: false });
 }
 function undoScan() {
  if (!scan?.log.length) return;
  const { add } = scan.log[scan.log.length - 1], index = scan.index;
  setLots(l => l.map((x, k) => k === index ? { ...x, quantity: formatQuantityInput(round((parseAmount(x.quantity, w) ?? 0) - add), w) } : x));
  setScan(s => s && { ...s, log: s.log.slice(0, -1), error: "" });
 }

 async function save(next: LotDraft[], text: string, close: boolean) {
  setBusy("save"); setError("");
  try { await saveShelfLifeItem(task.task_id, item.product_id, lotInputs(next, w)); onSaved(text, close); if (!close) setBusy(""); }
  catch (e) { setError((e as Error).message); setBusy(""); }
 }
 async function act(i: number, kind: LotAction) {
  const l = lots[i];
  if (l.action === kind && !l.markdown_id) { patch(i, { action: undefined }); return; }
  const q = parseAmount(l.quantity, w);
  if (!l.produced || !q) { setShow(true); setError("Сначала укажите дату производства и количество этой даты"); return; }
  if (closedKinds.includes(kind)) { patch(i, { action: kind }); return; }
  setBusy("form"); setError(""); setScan(null);
  try { setForm({ kind, index: i, list: await loadStoreMarkdowns(task.store_id, kind) }); }
  catch (e) { setError((e as Error).message); }
  finally { setBusy(""); }
 }

 if (form) {
  const l = lots[form.index];
  return <Dialog ariaLabelledBy="md-title" onClose={() => setForm(null)} closeOnBackdrop={false} className="md-dialog">
   <header className="md-head"><div className="md-title"><h2 id="md-title">{kindTexts[form.kind].newTitle}</h2><small>Из задания «Контроль сроков годности» · партия от {formatDate(l.produced)}</small></div>
    <button type="button" className="md-x" aria-label="Закрыть" onClick={() => setForm(null)}>×</button></header>
   <MarkdownForm storeId={task.store_id} kind={form.kind} list={form.list} today={today} mobile={mobile} onToast={setFormToast} onCancel={() => setForm(null)}
    preset={{ product: { id: item.product_id, code: item.code, name: item.name, barcode: item.barcode, is_weight: w, marked: item.marked, price: item.price === null ? null : String(item.price), quantity: 0 }, produced: l.produced, shelf: item.shelf_life, quantity: l.quantity }}
    onSent={(created, photoError) => {
     setForm(null);
     const next = lots.map((x, k) => k === form.index ? { ...x, action: form.kind, markdown_id: created.id, fixed: true } : x);
     setLots(next);
     void save(next, photoError ? `Заявка отправлена, но фото не загрузились: ${photoError}` : kindTexts[form.kind].sent, false);
    }} />
   <Toast text={formToast} />
  </Dialog>;
 }

 const amounts = lots.map(l => parseAmount(l.quantity, w));
 const advices = lots.map((l, i) => lotAdvice(item, today, l.produced, amounts[i]));
 const dated = new Set(lots.filter(l => l.produced).map(l => l.produced));
 const notes = lots.map((l, i) => ({ produced: l.produced, a: advices[i] })).filter((v, i, all): v is { produced: string; a: LotAdvice } => v.a !== null && all.findIndex(x => x.produced === v.produced) === i)
  .sort((a, b) => a.produced.localeCompare(b.produced));
 const counted = countedText(amounts.reduce<number>((s, q) => s + (q ?? 0), 0), item.stock, w);
 const markdownRule = item.markdown && item.markdown.mode !== "none" ? `за ${daysLabel(item.markdown.days ?? 0)}${item.steps.length ? ": " : ""}${item.steps.map((s, i) => `${i ? `за ${s.days} дн. ` : ""}−${s.percent}%`).join(" → ")}` : "не предусмотрена";
 const remove = (i: number) => { setScan(null); setLots(v => v.filter((_, k) => k !== i)); };
 return <Dialog ariaLabelledBy="sl-item-title" onClose={() => { if (!busy) onClose(); }} closeOnBackdrop={false} className="sl-item">
  <header className="sl-head">
   <div className="sl-title"><h2 id="sl-item-title">{displayName(item.name)}</h2><small>{item.code}{item.storage_group && ` · ${item.storage_group}`}{item.barcode && ` · ${item.barcode}`}</small></div>
   <span className="sl-sp" /><button type="button" className="sl-close" aria-label="Закрыть" disabled={Boolean(busy)} onClick={onClose}>×</button>
  </header>
  <div className="sl-ibody">
   <div className="sl-kpis">
    {item.last ? <div><small>{item.last.date && `на ${formatDate(item.last.date, true)} `}было с датой {formatDate(item.last.produced, true)}</small><b>{formatQuantity(item.last.quantity, w)}</b></div>
     : <div><small>Срок годности</small><b>{daysLabel(item.shelf_life)}</b></div>}
    <div><small>Остаток по учёту</small><b>{item.stock === null ? "—" : formatQuantity(item.stock, w)}</b></div>
    <div><small>Продажи в неделю</small><b>{formatQuantity(Math.round(item.sales_week * 1000) / 1000, w)}</b></div>
   </div>
   <p className="sl-rules">{item.last && <span>Срок годности <b>{daysLabel(item.shelf_life)}</b></span>}<span>Уценка <b>{markdownRule}</b></span><span>Возврат <b>{item.return ? returnText(item.return) : "не принимается"}</b></span>
    {item.price !== null && <span>Цена <b>{formatPrice(String(item.price), w)}</b></span>}</p>
   {notes.length > 0 && <div className="sl-notes">{notes.map(n => <p key={n.produced} className={`sl-adv t-${n.a.tone}`} role={n.a.tone === "exp" ? "alert" : undefined}>
    {n.a.action ? <i className={`sl-advi a-${n.a.action}`} title={actionTitles[n.a.action]}>{actionIcons[n.a.action]}</i> : <i className="sl-advi">{icons.info}</i>}
    <span>{dated.size > 1 && <b className="d">Дата {formatDate(n.produced, true)}.</b>} {n.a.text}</span></p>)}</div>}
   <section className="sl-sec">
    <h3 className="sl-fl">Сроки на полке и в подсобке</h3>
    <div className="sl-lots">
     {lots.length > 0 && <div className="sl-lh"><span>Произв. · срок годности</span><span>Количество</span><span /><span /></div>}
     {lots.map((l, i) => { const left = l.produced ? leftOf(today, l.produced, item.shelf_life) : null, q = amounts[i], adv = advices[i], lock = !editable || l.fixed;
      const closed = l.action && !l.markdown_id && closedKinds.includes(l.action), tone = left === null ? "" : toneOf(left), scanning = scan?.index === i;
      return <div key={i} className={`sl-lot${tone ? ` t-${tone}` : ""}${q === 0 ? " sold" : ""}${l.action ? ` act-${l.action}` : ""}`}>
       <div className="sl-ld">{l.dated || lock ? <b className="ld">{formatDate(l.produced)}</b>
        : <input type="date" max={today} aria-label="Дата производства" value={l.produced} className={show && !l.produced ? "err" : ""} onChange={e => patch(i, { produced: e.target.value })} />}
        <small className="term">{l.produced && left !== null ? <>годен до <b>{formatDate(expiryOf(l.produced, item.shelf_life))}</b> · {termOf(left)}</> : "укажите дату производства"}</small></div>
       <div className="sl-lq">
        {!lock && <button type="button" className="sl-qb" aria-label="Меньше" disabled={Boolean(busy)} onClick={() => step(i, -1)}>−</button>}
        <input inputMode={w ? "decimal" : "numeric"} aria-label="Количество" placeholder={w ? "0,000" : "0"} value={l.quantity} disabled={lock} className={show && q === null ? "err" : ""} onChange={e => patch(i, { quantity: e.target.value })} />
        {!lock && <button type="button" className="sl-qb" aria-label="Больше" disabled={Boolean(busy)} onClick={() => step(i, 1)}>+</button>}
        <span className="u">{unit}</span>
        {!lock && <button type="button" className={`sl-scb${scanning ? " on" : ""}`} title="Сканировать упаковки" aria-label="Сканировать упаковки" aria-expanded={scanning} disabled={Boolean(busy)}
         onClick={() => { setCode(""); setScan(scanning ? null : { index: i, log: [], error: "", busy: false }); }}>{scanIcon}</button>}
       </div>
       <div className="sl-la">{actionOrder.map(a => { const block = left === null ? "" : actionBlock(item, a, left), on = l.action === a, recd = adv?.action === a && !l.action && !block;
        const pct = a === "markdown" && left !== null ? markdownPercent(item.markdown, item.steps, left) : null;
        const title = `${actionTitles[a]}${pct !== null && !block ? ` −${pct}%` : ""}${recd ? " — рекомендуем" : ""}${block ? ` — ${block}` : closedKinds.includes(a) ? " — заявка пока не создаётся, дата будет отмечена в задании" : ""}`;
        return <button key={a} type="button" className={`sl-ab a-${a}${on ? " on" : ""}${recd ? " rec" : ""}`} title={title} aria-label={title} aria-pressed={on} disabled={lock || Boolean(block) && !on || q === 0 || Boolean(busy)}
         onClick={() => void act(i, a)}>{actionIcons[a]}</button>; })}</div>
       <div className="sl-lx">{!lock && <button type="button" className="sl-del" aria-label={l.dated ? "Распродано — убрать дату" : "Удалить строку"} title={l.dated ? "Распродано — убрать дату" : "Удалить строку"} disabled={Boolean(busy)} onClick={() => remove(i)}>×</button>}</div>
       {scanning && scan && <div className="sl-scan">
        <div className="sl-scrow"><label className={scan.error ? "err" : ""}>{scanIcon}<input ref={scanRef} value={code} autoComplete="off" aria-label="Поле сканирования"
         placeholder={item.marked ? "Сканируйте код маркировки каждой упаковки" : w ? "Сканируйте этикетку с весом" : "Сканируйте штрихкод упаковки"}
         onChange={e => setCode(e.target.value)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); void addScan(code); } }} />{scan.busy && <LoadingDots />}</label>
         <button type="button" className="sl-btn pri" onClick={() => setScan(null)}>Готово</button></div>
        {scan.error && <p className="sl-scerr" role="alert">{scan.error}</p>}
        <p className="sl-scinfo">{scan.log.length ? <>Отсканировано <b>{scan.log.length} уп.</b> · итого <b>{formatQuantity(q ?? 0, w)}</b>
         <span className="sl-sclog">{scan.log.slice(-8).map((v, k) => <span key={k}>+{w ? formatQuantity(v.add, true) : 1}</span>)}{scan.log.length > 8 && <em>…ещё {scan.log.length - 8}</em>}</span>
         <button type="button" className="sl-link" onClick={undoScan}>отменить последний</button></>
         : <>Сканируйте каждую упаковку с датой {l.produced ? formatDate(l.produced, true) : "этой строки"} — количество посчитается заново{w ? " по весу с этикеток" : ""}.</>}</p>
       </div>}
       {(l.markdown_id || closed) && <div className="sl-fc">{l.markdown_id ? <span className="ok">{actionNames[l.action ?? "markdown"]}: заявка №{l.markdown_id} создана</span> : <span className="t-warn">{actionNames[l.action!]} — дата отмечена в задании, заявка пока не создаётся</span>}</div>}
      </div>; })}
     {!lots.length && <div className="sl-gone"><span>{item.last ? <>Дата <b>{formatDate(item.last.produced)}</b> распродана — товара на полке нет</> : "Товара на полке нет"}</span>
      {editable && item.last && <button type="button" className="sl-link" onClick={() => setLots([{ produced: item.last!.produced, quantity: "", dated: true }])}>вернуть строку</button>}</div>}
    </div>
    <div className="sl-lf">{editable && <button type="button" className="sl-add" disabled={lots.length >= 50 || Boolean(busy)} onClick={() => { setShow(false); setLots(v => [...v, { produced: "", quantity: "" }]); }}>+ Добавить срок</button>}
     <span className={`sl-counted${counted.ok ? " ok" : ""}`}>{counted.ok ? "✓ " : ""}Учтено <b>{counted.total}</b>{counted.text && (counted.ok ? ` — ${counted.text}` : ` ${counted.text}`)}</span></div>
    {error && <p role="alert" className="sl-error">{error}</p>}
    {show && problem && <p className="sl-error">{problem}</p>}
   </section>
   <section className="sl-sec">
    <h3 className="sl-fl">Заявки по позиции</h3>
    {item.requests.length ? <div className="sl-reqs">{item.requests.map(r => <div key={r.id} className="sl-rli">
     <div><b>{actionNames[r.kind]}{r.kind === "markdown" && r.discount !== null ? ` −${r.discount}%` : ""}</b> · {formatQuantity(r.quantity, w)} · дата {formatDate(r.produced, true)}<small>№{r.id} от {formatDate(r.created)}</small></div>
     <span className={`sl-st st-${r.status}`}>{requestStatus[r.status] ?? r.status}</span></div>)}</div>
     : <p className="sl-none">По позиции заявок нет</p>}
   </section>
  </div>
  <footer className="sl-foot">
   <span className="sl-sum">{item.checked_at ? `Проверено в ${item.checked_at.slice(11)}` : ""}</span>
   <button type="button" className="sl-btn" disabled={Boolean(busy)} onClick={onClose}>{editable ? "Отмена" : "Закрыть"}</button>
   {editable && <button type="button" className="sl-btn pri" disabled={Boolean(busy)} onClick={() => { setShow(true); if (!problem) void save(lots, "Позиция проверена", true); }}>{busy === "save" ? "Сохранение…" : "Сохранить"}</button>}
  </footer>
 </Dialog>;
}
