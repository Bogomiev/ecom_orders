"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { addMarkdownPhoto, finishMarkdown, loadStoreMarkdowns } from "@/entities/markdown/api";
import { arrangeMarkdowns, codeLabel, displayName, shortCode, defaultView, discountedPrice, formatDate, formatMoney, formatPrice, formatQuantity, localToday, shelfLabel, daysLeftLabel, daysBetween, statusCounts, storeChipLabels, storeStatusOrder, type Markdown, type MarkdownStatus, type MarkdownView } from "@/entities/markdown/model";
import { isTouchDevice, preparePhoto } from "@/entities/markdown/photo";
import { Dialog } from "@/shared/ui/dialog";
import { MarkdownForm } from "./markdown-form";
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

// «Уценка» of a store: its batches (a product and a production date), each approved on its own. Pending and approved
// batches are listed, finished ones — on the day of the change; while some batch is pending the list reloads every
// minute. The store is not told that RMS approves batches automatically.
export function MarkdownDialog({ storeId, onClose, onChanged }: { storeId: string; onClose: () => void; onChanged: (list: Markdown[]) => void }) {
 const [list, setList] = useState<Markdown[] | null>(null);
 const [error, setError] = useState("");
 const [version, setVersion] = useState(0);
 const [filter, setFilter] = useState<MarkdownStatus | "all">("all");
 const [mode, setMode] = useState<"list" | "new">("list");
 const [openId, setOpenId] = useState<number | null>(null);
 const [fresh, setFresh] = useState<number[]>([]);
 const [toast, setToast] = useToast();
 const view = parseView(useSyncExternalStore(subscribeView, readView, () => ""));
 const mobile = useSyncExternalStore(subscribeNone, isTouchDevice, () => false);
 const today = localToday();

 useEffect(() => {
  let active = true;
  loadStoreMarkdowns(storeId).then(v => { if (active) { setList(v); setError(""); onChanged(v); } }, (e: Error) => { if (active) setError(e.message); });
  return () => { active = false; };
 }, [storeId, version, onChanged]);
 const reload = () => setVersion(v => v + 1);
 const waiting = (list ?? []).some(v => v.status === "pending");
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
   <span className="md-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M20.59 13.41 13.42 20.6a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" /><circle cx="7" cy="7" r="1.5" /></svg></span>
   <div className="md-title"><h2 id="md-title">{mode === "new" ? "Добавить на уценку" : "Уценка"}</h2><small>{mode === "new" ? "Один товар — одна партия" : "Каждая партия (товар + дата производства) согласуется отдельно"}</small></div>
   <button type="button" className="md-x" aria-label="Закрыть" onClick={() => mode === "new" ? setMode("list") : onClose()}>×</button>
  </header>
  {mode === "new" ? <MarkdownForm storeId={storeId} list={all} today={today} mobile={mobile} onToast={setToast} onCancel={() => setMode("list")}
   onSent={(created, photoError) => { setMode("list"); setFilter("all"); setFresh([created.id]); reload(); setToast(photoError ? `Партия отправлена, но фото не загрузились: ${photoError}. Добавьте их в карточке.` : "Партия отправлена на согласование"); }} />
   : <>
    <div className="md-tools">
     <div className="md-chips" role="group" aria-label="Статус">
      <button type="button" className={`md-chip${filter === "all" ? " on" : ""}`} aria-pressed={filter === "all"} onClick={() => setFilter("all")}><b className="num">{all.length}</b>Все</button>
      {storeStatusOrder.map(s => <button key={s} type="button" className={`md-chip md-c-${s}${filter === s ? " on" : ""}`} aria-pressed={filter === s} onClick={() => setFilter(filter === s ? "all" : s)}><b className="num">{counts[s]}</b>{storeChipLabels[s]}</button>)}
     </div>
     <div className="md-tb-row">
     <div className="md-seg" role="group" aria-label="Порядок строк">
      <button type="button" className={view.group === "status" ? "on" : ""} aria-pressed={view.group === "status"} onClick={() => saveView({ ...view, group: "status" })}>По статусам</button>
      <button type="button" className={view.group === "product" ? "on" : ""} aria-pressed={view.group === "product"} onClick={() => saveView({ ...view, group: "product" })}>По товарам</button>
     </div>
     <button type="button" className="md-btn add" onClick={() => setMode("new")}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>Добавить товар на уценку</button>
     </div>
    </div>
    <div className="md-body">
     {error && <p role="alert" className="md-error">{error} <button type="button" className="md-btn" onClick={reload}>Повторить</button></p>}
     {!list && !error && <p role="status" className="md-empty">Загрузка…</p>}
     {list && <div className="md-table">
      <div className="md-row md-th"><span>Товар</span><span className="r">Кол-во</span>{sortButton("produced", "Произведён")}{sortButton("expires", "Годен до")}<span>Фото</span><span className="r">Статус</span></div>
      {rows.map(v => <MarkdownRow key={v.id} v={v} today={today} fresh={fresh.includes(v.id)} onOpen={() => setOpenId(v.id)} />)}
      {!rows.length && <div className="md-empty">{filter === "all" ? "Товаров на уценке нет." : `В статусе «${storeChipLabels[filter]}» ничего нет.`}</div>}
     </div>}
    </div>
   </>}
  {open && <MarkdownCard v={open} today={today} mobile={mobile} onClose={() => setOpenId(null)} onToast={setToast} onChanged={reload} />}
  <Toast text={toast} />
 </Dialog>;
}

function MarkdownRow({ v, today, fresh, onOpen }: { v: Markdown; today: string; fresh: boolean; onOpen: () => void }) {
 const price = Number(v.price ?? 0);
 return <div className={`md-row md-line${v.status === "done" ? " is-done" : ""}${fresh ? " fresh" : ""}`} tabIndex={0} role="button" onClick={onOpen} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(); } }}>
  <div className="md-nm"><b>{displayName(v.name)}</b><small>{shortCode(v)} · {formatPrice(v.price, v.is_weight)}</small></div>
  <div className="r num md-q">{formatQuantity(v.quantity, v.is_weight)}</div>
  <div className="num"><span className="md-ml">Произведён </span>{formatDate(v.produced)}</div>
  <div className="md-exp"><span className="md-ml">Годен до </span><ExpiryCell v={v} today={today} short /></div>
  <div><PhotoThumb photos={v.photos} /></div>
  <div className="r"><StatusPill status={v.status} /></div>
  {v.status === "approved" && v.discount !== null && <div className="md-verdict ok"><b>−{v.discount}%</b> · новая цена {price > 0 ? `${formatMoney(discountedPrice(price, v.discount))}${v.is_weight ? "/кг" : ""}` : "—"}</div>}
  {v.status === "rejected" && <div className="md-verdict no"><b>Отклонена</b> · {v.decision}</div>}
  {v.status === "done" && <div className="md-verdict done">{v.discount !== null ? `Была согласована −${v.discount}%` : "Завершена до согласования"} · завершил {v.status_by}</div>}
 </div>;
}

// The card of a batch: its dates and photos, the approval; «Завершено» while it is pending or approved.
function MarkdownCard({ v, today, mobile, onClose, onToast, onChanged }: { v: Markdown; today: string; mobile: boolean; onClose: () => void; onToast: (t: string) => void; onChanged: () => void }) {
 const [busy, setBusy] = useState("");
 const [asking, setAsking] = useState(false);
 const [error, setError] = useState("");
 const price = Number(v.price ?? 0);
 async function finish() {
  setBusy("finish"); setError("");
  try { await finishMarkdown(v.id); onChanged(); onClose(); onToast(`Завершена: ${displayName(v.name)}, от ${formatDate(v.produced, true)} — уйдёт из списка в конце дня`); }
  catch (e) { setError((e as Error).message.startsWith("Запись используется") ? "Статус партии уже изменился — обновите список." : (e as Error).message); setBusy(""); }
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
   {(v.status === "pending" || v.status === "approved") && !asking && <button type="button" className="md-btn" disabled={Boolean(busy)} title="Товар распродан или партию нужно убрать из списка" onClick={() => setAsking(true)}>Завершено</button>}
   <button type="button" className="md-x" aria-label="Закрыть" disabled={Boolean(busy)} onClick={onClose}>×</button>
  </header>
  <div className="md-body">
   {asking && <div className="md-confirm" role="alert"><span>Завершить партию? Нажимайте, когда товар распродан или партию нужно убрать из списка.</span><button type="button" className="md-btn pri" disabled={busy === "finish"} onClick={() => void finish()}>Да, завершить</button><button type="button" className="md-btn" disabled={busy === "finish"} onClick={() => setAsking(false)}>Нет</button></div>}
   <div className="md-det-status"><span className="md-dim">Добавлено {formatDate(v.created_at)}</span><StatusPill status={v.status} />{v.status === "done" && <span className="md-dim">Завершил {v.status_by}</span>}
    <div className="md-det-price"><span>Текущая цена <b className="num">{formatPrice(v.price, v.is_weight)}</b></span>{v.discount !== null && price > 0 && <span className="after">Со скидкой <b className="num">{formatMoney(discountedPrice(price, v.discount))}{v.is_weight ? "/кг" : ""}</b></span>}</div></div>
   {v.status === "approved" && <div className="md-office ok"><b>Согласовано: −{v.discount}%</b>{v.decision && <p>{v.decision}</p>}</div>}
   {v.status === "rejected" && <div className="md-office no"><b>Отклонено{v.status_by ? ` · ${v.status_by}` : ""}</b><p>{v.decision}</p></div>}
   {v.status === "done" && <div className="md-office done"><b>Завершена · {v.discount !== null ? `была согласована: −${v.discount}%` : "до согласования"}</b></div>}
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
   {v.comment && <><div className="md-sec">Комментарий магазина</div><p className="md-text">{v.comment}</p></>}
   {error && <p role="alert" className="md-error">{error}</p>}
  </div>
 </Dialog>;
}
