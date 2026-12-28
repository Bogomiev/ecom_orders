"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { addMarkdownPhoto, finishMarkdown, loadStoreMarkdowns, setMarkdownDocument, withdrawMarkdown } from "@/entities/markdown/api";
import { addClosedKinds, arrangeMarkdowns, sendClosedKinds, codeLabel, displayName, documentLabel, shortCode, defaultView, discountedPrice, formatDate, formatMoney, formatPrice, formatQuantity, kindChipLabel, kindTexts, localToday, shelfLabel, shortMark, daysLeftLabel, daysBetween, statusCounts, storeStatusOrder, type GoodsKind, type Markdown, type MarkdownStatus, type MarkdownView } from "@/entities/markdown/model";
import { isTouchDevice, preparePhoto } from "@/entities/markdown/photo";
import { Dialog } from "@/shared/ui/dialog";
import { MarkdownForm } from "./markdown-form";
import { MarkdownSend } from "./markdown-send";
import { ExpiryCell, PhotoPicker, PhotoStrip, PhotoThumb, StatusPill, Toast, useToast } from "./markdown-ui";

// The view of the table (grouping and sorting) is remembered in the browser.
const viewKey = "markdown-table";
const viewEvent = "markdown-table";
function readView(): string { return localStorage.getItem(viewKey) ?? ""; }
function subscribeView(changed: () => void) {
 window.addEventListener(viewEvent, changed);
 return () => window.removeEventListener(viewEvent, changed);
}
function parseView(raw: string): MarkdownView {
 try { const v = JSON.parse(raw) as Partial<MarkdownView>; return { group: v.group === "product" ? "product" : "status", sort: v.sort === "produced" ? "produced" : "expires", dir: v.dir === -1 ? -1 : 1 }; }
 catch { return defaultView; }
}
function saveView(v: MarkdownView) { localStorage.setItem(viewKey, JSON.stringify(v)); window.dispatchEvent(new Event(viewEvent)); }
const subscribeNone = () => () => {};

// The icon of the window of a kind: a price tag, a return arrow, a bin.
export function KindIcon({ kind, className }: { kind: GoodsKind; className?: string }) {
 const svg = { className, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeLinecap: "round" as const, strokeLinejoin: "round" as const, strokeWidth: 1.8 };
 return kind === "return" ? <svg {...svg}><path d="M9 14 4 9l5-5" /><path d="M4 9h11a5 5 0 0 1 0 10h-3" /></svg>
  : kind === "writeoff" ? <svg {...svg}><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6" /></svg>
  : <svg {...svg}><path d="M20.59 13.41 13.42 20.6a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" /><circle cx="7" cy="7" r="1.5" /></svg>;
}

// «Уценка» (and «Возврат», «Списание» — the same window of the kind; their approved batches are sent by the store with
// «Вернуть товар» / «Списать товар») of a store: its batches (a product with its production and expiry dates), each approved on its own. Pending and approved
// batches are listed, finished ones — on the day of the change; while some batch is pending the list reloads every
// minute. The store is not told that RMS approves batches automatically.
export function MarkdownDialog({ storeId, kind = "markdown", onClose, onChanged }: { storeId: string; kind?: GoodsKind; onClose: () => void; onChanged: (list: Markdown[]) => void }) {
 const texts = kindTexts[kind];
 const [list, setList] = useState<Markdown[] | null>(null);
 const [error, setError] = useState("");
 const [version, setVersion] = useState(0);
 const [filter, setFilter] = useState<MarkdownStatus | "all">("all");
 const [mode, setMode] = useState<"list" | "new" | "send">("list");
 const [openId, setOpenId] = useState<number | null>(null);
 const [fresh, setFresh] = useState<number[]>([]);
 const [toast, setToast] = useToast();
 const view = parseView(useSyncExternalStore(subscribeView, readView, () => ""));
 const mobile = useSyncExternalStore(subscribeNone, isTouchDevice, () => false);
 const today = localToday();

 useEffect(() => {
  let active = true;
  loadStoreMarkdowns(storeId, kind).then(v => { if (active) { setList(v); setError(""); onChanged(v); } }, (e: Error) => { if (active) setError(e.message); });
  return () => { active = false; };
 }, [storeId, kind, version, onChanged]);
 const reload = () => setVersion(v => v + 1);
 // A return sent waits for the number of its document from 1C.
 const waiting = (list ?? []).some(v => v.status === "pending" || (v.status === "done" && Boolean(v.return_request_id) && !v.document && v.return_status !== "CANCELLED"));
 useEffect(() => {
  if (!waiting) return;
  const timer = setInterval(() => setVersion(v => v + 1), 60_000);
  return () => clearInterval(timer);
 }, [waiting]);

 const all = list ?? [];
 const counts = statusCounts(all);
 const rows = arrangeMarkdowns(all, filter, view);
 const open = openId === null ? null : all.find(v => v.id === openId) ?? null;
 const sortButton = (key: MarkdownView["sort"], label: string) => {
  const on = view.sort === key;
  return <button type="button" className={`md-sort${on ? " on" : ""}`} title={on ? (view.dir === 1 ? "Сначала ранние — нажмите, чтобы сначала поздние" : "Сначала поздние — нажмите, чтобы сначала ранние") : "Сортировать по этой дате"}
   onClick={() => saveView(on ? { ...view, dir: view.dir === 1 ? -1 : 1 } : { ...view, sort: key, dir: 1 })}>{label} <i>{on ? (view.dir === 1 ? "↑" : "↓") : "↕"}</i></button>;
 };

 return <Dialog ariaLabelledBy="md-title" onClose={() => { if (mode === "list" && openId === null) onClose(); }} closeOnBackdrop={false} className="md-dialog">
  <header className="md-head">
   <span className="md-icon" aria-hidden="true"><KindIcon kind={kind} /></span>
   <div className="md-title"><h2 id="md-title">{mode === "new" ? texts.newTitle : mode === "send" ? texts.send : texts.title}</h2><small>{mode === "new" ? "Один товар — одна партия" : mode === "send" ? (kind === "return" ? "Отметьте согласованные партии — они уйдут в 1С одним документом возврата" : "Отметьте согласованные партии — они будут списаны")
    : "Каждая партия (товар + даты производства и годности) согласуется отдельно"}</small></div>
   <button type="button" className="md-x" aria-label="Закрыть" onClick={() => mode !== "list" ? setMode("list") : onClose()}>×</button>
  </header>
  {mode === "send" && kind !== "markdown" ? <MarkdownSend storeId={storeId} kind={kind} list={all} onCancel={() => setMode("list")}
   onSent={n => { setMode("list"); setFilter("done"); reload(); setToast(kind === "return" ? `Отправлено в 1С партий: ${n}. Номер документа появится, когда 1С его пришлёт.` : `Списано партий: ${n}`); }} />
   : mode === "new" ? <MarkdownForm storeId={storeId} kind={kind} list={all} today={today} mobile={mobile} onToast={setToast} onCancel={() => setMode("list")}
   onSent={(created, photoError) => { setMode("list"); setFilter("all"); setFresh([created.id]); reload(); setToast(photoError ? `Партия отправлена, но фото не загрузились: ${photoError}. Добавьте их в карточке.` : texts.sent); }} />
   : <>
    <div className="md-tools">
     <div className="md-chips" role="group" aria-label="Статус">
      <button type="button" className={`md-chip${filter === "all" ? " on" : ""}`} aria-pressed={filter === "all"} onClick={() => setFilter("all")}><b className="num">{all.length}</b>Все</button>
      {storeStatusOrder.map(s => <button key={s} type="button" className={`md-chip md-c-${s}${filter === s ? " on" : ""}`} aria-pressed={filter === s} onClick={() => setFilter(filter === s ? "all" : s)}><b className="num">{counts[s]}</b>{kindChipLabel(s, kind)}</button>)}
     </div>
     <div className="md-tb-row">
     <div className="md-seg" role="group" aria-label="Порядок строк">
      <button type="button" className={view.group === "status" ? "on" : ""} aria-pressed={view.group === "status"} onClick={() => saveView({ ...view, group: "status" })}>По статусам</button>
      <button type="button" className={view.group === "product" ? "on" : ""} aria-pressed={view.group === "product"} onClick={() => saveView({ ...view, group: "product" })}>По товарам</button>
     </div>
     <button type="button" className="md-btn add" disabled={addClosedKinds.includes(kind)} title={addClosedKinds.includes(kind) ? "Добавление товара на возврат пока недоступно" : undefined} onClick={() => setMode("new")}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>{texts.add}</button>
     {kind !== "markdown" && <button type="button" className="md-btn pri" disabled={!counts.approved || sendClosedKinds.includes(kind)} title={sendClosedKinds.includes(kind) ? "Отправка возврата в 1С пока недоступна" : counts.approved ? undefined : "Пока нет согласованных партий"} onClick={() => setMode("send")}>{texts.send}{counts.approved ? ` · ${counts.approved}` : ""}</button>}
     </div>
    </div>
    <div className="md-body">
     {error && <p role="alert" className="md-error">{error} <button type="button" className="md-btn" onClick={reload}>Повторить</button></p>}
     {!list && !error && <p role="status" className="md-empty">Загрузка…</p>}
     {list && <div className="md-table">
      <div className="md-row md-th"><span>Товар</span><span className="r">Кол-во</span>{sortButton("produced", "Произведён")}{sortButton("expires", "Годен до")}<span>Фото</span><span className="r">Статус</span></div>
      {rows.map(v => <MarkdownRow key={v.id} v={v} kind={kind} today={today} fresh={fresh.includes(v.id)} onOpen={() => setOpenId(v.id)} />)}
      {!rows.length && <div className="md-empty">{filter === "all" ? texts.empty : `В статусе «${kindChipLabel(filter, kind)}» ничего нет.`}</div>}
     </div>}
    </div>
   </>}
  {open && <MarkdownCard v={open} kind={kind} today={today} mobile={mobile} onClose={() => setOpenId(null)} onToast={setToast} onChanged={reload} />}
  <Toast text={toast} />
 </Dialog>;
}

function MarkdownRow({ v, kind, today, fresh, onOpen }: { v: Markdown; kind: GoodsKind; today: string; fresh: boolean; onOpen: () => void }) {
 const price = Number(v.price ?? 0);
 return <div className={`md-row md-line${v.status === "done" ? " is-done" : v.status === "cancelled" ? " is-cancelled" : ""}${fresh ? " fresh" : ""}`} tabIndex={0} role="button" onClick={onOpen} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(); } }}>
  <div className="md-nm"><b>{displayName(v.name)}</b><small>{shortCode(v)} · {formatPrice(v.price, v.is_weight)}</small></div>
  <div className="r num md-q">{formatQuantity(v.quantity, v.is_weight)}</div>
  <div className="num"><span className="md-ml">Произведён </span>{formatDate(v.produced)}</div>
  <div className="md-exp"><span className="md-ml">Годен до </span><ExpiryCell v={v} today={today} short /></div>
  <div><PhotoThumb photos={v.photos} /></div>
  <div className="r"><StatusPill status={v.status} kind={kind} /></div>
  {v.status === "approved" && v.discount !== null && <div className="md-verdict ok"><b>−{v.discount}%</b> · новая цена {price > 0 ? `${formatMoney(discountedPrice(price, v.discount))}${v.is_weight ? "/кг" : ""}` : "—"}</div>}
  {v.status === "rejected" && <div className="md-verdict no"><b>Отклонена</b> · {v.decision}</div>}
  {v.status === "done" && kind !== "markdown" && <div className="md-verdict done"><b>{documentLabel(v)}</b> · {v.status_by}</div>}
  {v.status === "done" && kind === "markdown" && <div className="md-verdict done">{v.discount !== null ? `Была согласована −${v.discount}%` : "Завершена до согласования"} · завершил {v.status_by}</div>}
  {v.status === "cancelled" && <div className="md-verdict done">Отозвана с согласования · {v.status_by}</div>}
 </div>;
}

// The card of a batch: its dates, photos and marking codes, the approval; «Завершено» while it is pending or approved,
// «Отозвать» while it is pending — the office will not decide it, the batch may be sent again.
function MarkdownCard({ v, kind, today, mobile, onClose, onToast, onChanged }: { v: Markdown; kind: GoodsKind; today: string; mobile: boolean; onClose: () => void; onToast: (t: string) => void; onChanged: () => void }) {
 const [busy, setBusy] = useState("");
 const [asking, setAsking] = useState<"" | "finish" | "withdraw">("");
 const [error, setError] = useState("");
 const price = Number(v.price ?? 0);
 async function finish() {
  setBusy("finish"); setError("");
  try { await finishMarkdown(v.id); onChanged(); onClose(); onToast(`Завершена: ${displayName(v.name)}, от ${formatDate(v.produced, true)} — уйдёт из списка в конце дня`); }
  catch (e) { setError((e as Error).message.startsWith("Запись используется") ? "Статус партии уже изменился — обновите список." : (e as Error).message); setBusy(""); }
 }
 async function withdraw() {
  setBusy("withdraw"); setError("");
  try { await withdrawMarkdown(v.id); onChanged(); onClose(); onToast(`Отозвана с согласования: ${displayName(v.name)}, от ${formatDate(v.produced, true)}`); }
  catch (e) { setError((e as Error).message.startsWith("Запись используется") ? "Офис уже принял решение по партии — обновите список." : (e as Error).message); setBusy(""); }
 }
 async function addPhotos(files: File[]) {
  setBusy("photo"); setError("");
  let added = 0;
  try { for (const f of files) { await addMarkdownPhoto(v.id, await preparePhoto(f)); added++; } }
  catch (e) { setError((e as Error).message.startsWith("Запись используется") ? "Партия уже согласована — фото добавить нельзя." : (e as Error).message); }
  finally { setBusy(""); if (added) { onChanged(); onToast(`Фото добавлено: ${added}`); } }
 }
 return <Dialog ariaLabel={`Партия: ${displayName(v.name)}`} onClose={() => { if (!busy) onClose(); }} className="md-card-dlg">
  <header className="md-head">
   <div className="md-title"><h2>{displayName(v.name)}</h2><small>{codeLabel(v)}</small></div>
   {v.status === "pending" && !asking && <button type="button" className="md-btn" disabled={Boolean(busy)} title="Отправили по ошибке — отменить отправку на согласование" onClick={() => setAsking("withdraw")}>Отозвать</button>}
   {kind === "markdown" && (v.status === "pending" || v.status === "approved") && !asking && <button type="button" className="md-btn" disabled={Boolean(busy)} title="Товар распродан или партию нужно убрать из списка" onClick={() => setAsking("finish")}>Завершено</button>}
   <button type="button" className="md-x" aria-label="Закрыть" disabled={Boolean(busy)} onClick={onClose}>×</button>
  </header>
  <div className="md-body">
   {asking === "finish" && <div className="md-confirm" role="alert"><span>Завершить партию? Нажимайте, когда товар распродан или партию нужно убрать из списка.</span><button type="button" className="md-btn pri" disabled={busy === "finish"} onClick={() => void finish()}>Да, завершить</button><button type="button" className="md-btn" disabled={busy === "finish"} onClick={() => setAsking("")}>Нет</button></div>}
   {asking === "withdraw" && <div className="md-confirm" role="alert"><span>Отозвать партию с согласования? Офис не будет её рассматривать; при необходимости партию можно отправить заново.</span><button type="button" className="md-btn pri" disabled={busy === "withdraw"} onClick={() => void withdraw()}>Да, отозвать</button><button type="button" className="md-btn" disabled={busy === "withdraw"} onClick={() => setAsking("")}>Нет</button></div>}
   <div className="md-det-status"><span className="md-dim">Добавлено {formatDate(v.created_at)}</span><StatusPill status={v.status} kind={kind} />{v.status === "done" && <span className="md-dim">{kind === "return" ? "Отправил" : kind === "writeoff" ? "Списал" : "Завершил"} {v.status_by}</span>}
    <div className="md-det-price"><span>Текущая цена <b className="num">{formatPrice(v.price, v.is_weight)}</b></span>{v.discount !== null && price > 0 && <span className="after">Со скидкой <b className="num">{formatMoney(discountedPrice(price, v.discount))}{v.is_weight ? "/кг" : ""}</b></span>}</div></div>
   {v.status === "approved" && <div className="md-office ok"><b>{kind === "markdown" ? `Согласовано: −${v.discount}%` : `Согласовано — отправьте кнопкой «${kindTexts[kind].send}»`}</b>{v.decision && <p>{v.decision}</p>}</div>}
   {v.status === "rejected" && <div className="md-office no"><b>Отклонено{v.status_by ? ` · ${v.status_by}` : ""}</b><p>{v.decision}</p></div>}
   {v.status === "done" && kind !== "markdown" && <div className="md-office done"><b>{documentLabel(v)}</b>{kind === "writeoff" && <DocumentEdit v={v} onSaved={() => { onChanged(); onToast("Реквизит документа сохранён"); }} />}</div>}
   {v.status === "done" && kind === "markdown" && <div className="md-office done"><b>Завершена · {v.discount !== null ? `была согласована: −${v.discount}%` : "до согласования"}</b></div>}
   {v.status === "cancelled" && <div className="md-office done"><b>Отозвана с согласования{v.status_by ? ` · ${v.status_by}` : ""}</b></div>}
   <div className="md-grid">
    <div><span>Произведён</span><b className="num">{formatDate(v.produced)}</b></div>
    <div><span>Срок годности</span><b className="num">{shelfLabel(v)}</b></div>
    <div><span>Годен до</span><b className={`num${daysBetween(today, v.expires) <= 3 ? " crit" : ""}`}>{formatDate(v.expires)}</b></div>
    <div><span>Осталось</span><b className="num">{daysLeftLabel(v.expires, today)}</b></div>
    <div><span>Кол-во</span><b className="num">{formatQuantity(v.quantity, v.is_weight)}</b></div>
   </div>
   <PhotoStrip photos={v.photos} title={`${displayName(v.name)}, партия от ${formatDate(v.produced)}`}>
    {v.status === "pending" ? <><PhotoPicker camera={mobile} onPick={files => void addPhotos(files)} disabled={Boolean(busy)} /><span className="md-dim">{busy === "photo" ? "Загрузка фото…" : v.photos.length ? "Можно доснять фото, пока партия не согласована" : "Фото нет — можно добавить, пока партия не согласована"}</span></>
     : <span className="md-dim">{v.photos.length ? "Нажмите, чтобы увеличить" : "Без фото"}</span>}
   </PhotoStrip>
   {v.marks && v.marks.length > 0 && <><div className="md-sec">Коды маркировки · {v.marks.length}</div><ul className="md-marks">{v.marks.map(m => <li key={m}><span title={m}>{shortMark(m)}</span></li>)}</ul></>}
   {v.reason && <><div className="md-sec">Причина</div><p className="md-text">{v.reason}</p></>}
   {v.comment && <><div className="md-sec">Комментарий магазина</div><p className="md-text">{v.comment}</p></>}
   {error && <p role="alert" className="md-error">{error}</p>}
  </div>
 </Dialog>;
}

// The document of a write-off written off: the store may enter or correct it later.
function DocumentEdit({ v, onSaved }: { v: Markdown; onSaved: () => void }) {
 const [value, setValue] = useState(v.document ?? "");
 const [busy, setBusy] = useState(false);
 const [error, setError] = useState("");
 async function save() {
  setBusy(true); setError("");
  try { await setMarkdownDocument(v.id, value.trim()); onSaved(); }
  catch (e) { setError((e as Error).message); }
  finally { setBusy(false); }
 }
 return <div className="md-doc"><input aria-label="Реквизит документа списания" value={value} maxLength={100} placeholder="Реквизит документа списания" onChange={e => setValue(e.target.value)} />
  <button type="button" className="md-btn" disabled={busy || value.trim() === (v.document ?? "")} onClick={() => void save()}>{busy ? "Сохранение…" : "Сохранить"}</button>
  {error && <p role="alert" className="md-error">{error}</p>}</div>;
}
