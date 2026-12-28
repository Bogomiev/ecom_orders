"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { addMarkdownPhoto, createMarkdown, findMarkdownProduct } from "@/entities/markdown/api";
import { batchErrors, batchInput, codeLabel, displayName, daysBetween, daysLeftLabel, emptyBatch, formatPrice, formatQuantity, formatQuantityInput, kindTexts, maxComment, parseDate, parseQuantity, relink, scannedMark, shortMark, type BatchDraft, type GoodsKind, type Markdown, type MarkdownProduct, type ShelfUnit } from "@/entities/markdown/model";
import { preparePhoto } from "@/entities/markdown/photo";
import { loadStoreReasons } from "@/entities/request-rule/api";
import type { RequestReason } from "@/entities/request-rule/model";
import { PhotoPicker } from "./markdown-ui";

type Photo = { file: File; url: string };

// «Добавить товар на уценку» (на возврат, на списание — the same form of the kind): one product and one batch. The first scan picks the product, the next scans of the same
// product add a piece (or the weight of a weighed barcode); another product is an error. A marked product (Честный ЗНАК)
// is counted by the marking codes (DataMatrix) of its units: one scan — one unit, a code only once and not one already
// in an active request. Sending creates the position, then uploads its photos.
// The store chooses a typical reason when the office has turned the rules on (RMS tells it); «Другое» needs a comment.
// A preset (from the task «Контроль сроков годности») opens the form with the product and its batch already chosen.
export type MarkdownPreset = { product: MarkdownProduct; produced: string; shelf: number; quantity: string };
export function MarkdownForm({ storeId, kind = "markdown", list, today, mobile, preset, onSent, onCancel, onToast }: {
 storeId: string; kind?: GoodsKind; list: Markdown[]; today: string; mobile: boolean; preset?: MarkdownPreset; onSent: (created: Markdown, photoError: string) => void; onCancel: () => void; onToast: (text: string) => void;
}) {
 const [scan, setScan] = useState("");
 const [scanError, setScanError] = useState(false);
 const [product, setProduct] = useState<MarkdownProduct | null>(preset?.product ?? null);
 const [draft, setDraft] = useState<BatchDraft>(() => preset ? relink({ ...emptyBatch(), produced: preset.produced, shelf: String(preset.shelf), quantity: preset.product.marked ? "" : preset.quantity }, "produced") : emptyBatch());
 const [photos, setPhotos] = useState<Photo[]>([]);
 const [showMissing, setShowMissing] = useState(false);
 const [busy, setBusy] = useState("");
 const [error, setError] = useState("");
 // undefined — no reason is asked (or RMS has not answered yet: the office decides a request without one).
 const [reasons, setReasons] = useState<RequestReason[]>();
 const scanRef = useRef<HTMLInputElement>(null);
 const photosRef = useRef(photos);
 useEffect(() => { photosRef.current = photos; });
 useEffect(() => () => photosRef.current.forEach(p => URL.revokeObjectURL(p.url)), []);
 useEffect(() => { scanRef.current?.focus(); }, []);
 useEffect(() => {
  let alive = true;
  loadStoreReasons(kind).then(v => { if (alive && v.required) setReasons(v.reasons); }).catch(() => {});
  return () => { alive = false; };
 }, [kind]);

 const check = useMemo(() => product ? batchErrors(draft, product, { today, list, photos: photos.length, mobile, kind, reasons }) : null, [draft, product, today, list, photos.length, mobile, kind, reasons]);
 const other = reasons?.find(r => r.id === draft.reason)?.other ?? false, needComment = !mobile || other;
 const update = (patch: Partial<BatchDraft>, changed?: "produced" | "shelf" | "unit" | "expires") => setDraft(d => changed ? relink({ ...d, ...patch }, changed) : { ...d, ...patch });

 function scanFailed(text: string) { setScanError(true); onToast(text); setTimeout(() => setScanError(false), 900); }
 const notFound = (text: string) => /not found|не найден/i.test(text) || text === "Ошибка RMS";
 // A marking code finds its product by the GTIN in it (as EAN-13 first).
 async function lookup(code: string) {
  const mark = scannedMark(code);
  if (!mark) return { found: await findMarkdownProduct(storeId, code), mark: "" };
  let last: unknown;
  for (const barcode of mark.barcodes) {
   try { return { found: await findMarkdownProduct(storeId, barcode), mark: mark.mark }; }
   catch (e) { last = e; if (!notFound((e as Error).message)) break; }
  }
  throw last;
 }
 const takenMark = (mark: string) => list.some(v => (v.status === "pending" || v.status === "approved") && v.marks?.includes(mark));
 function addMark(mark: string, marks: string[]) {
  if (marks.includes(mark)) { scanFailed("Эта марка уже отсканирована."); return; }
  if (takenMark(mark)) { scanFailed(`${kindTexts[kind].markTaken}.`); return; }
  const next = [...marks, mark];
  setDraft(d => ({ ...d, marks: next, quantity: String(next.length) }));
  if (marks.length) onToast(`Марок: ${next.length}`);
 }
 function removeMark(mark: string) { setDraft(d => { const marks = d.marks.filter(m => m !== mark); return { ...d, marks, quantity: marks.length ? String(marks.length) : "" }; }); }
 async function addByCode(code: string) {
  code = code.trim();
  if (!code || busy) return;
  setScan(""); setBusy("scan"); setError("");
  try {
   const { found, mark } = await lookup(code);
   if (!product) {
    setProduct(found);
    if (found.marked) { setDraft(d => ({ ...d, quantity: "", marks: [] })); if (mark) addMark(mark, []); else onToast("Товар маркированный — отсканируйте код маркировки (DataMatrix) каждой единицы."); }
    else setDraft(d => ({ ...d, quantity: found.quantity > 0 ? formatQuantityInput(found.quantity, found.is_weight) : "" }));
   } else if (found.id !== product.id) {
    scanFailed(`В форме уже выбран «${displayName(product.name)}». Сканируйте только его — или очистите форму.`);
   } else if (product.marked) {
    if (mark) addMark(mark, draft.marks); else scanFailed("Товар маркированный — сканируйте код маркировки (DataMatrix), а не штрихкод.");
   } else {
    const add = found.quantity || (product.is_weight ? 0 : 1);
    const next = Math.round(((parseQuantity(draft.quantity, product.is_weight) ?? 0) + add) * 1000) / 1000;
    if (add > 0) { setDraft(d => ({ ...d, quantity: formatQuantityInput(next, product.is_weight) })); onToast(product.is_weight ? `Вес +${formatQuantity(add, true)} · итого ${formatQuantity(next, true)}` : `Количество: ${formatQuantity(next, false)}`); }
   }
  } catch (e) {
   const text = (e as Error).message;
   scanFailed(notFound(text) ? "Товар не найден. Проверьте штрихкод." : text);
  } finally { setBusy(""); scanRef.current?.focus(); }
 }
 function clear() {
  photos.forEach(p => URL.revokeObjectURL(p.url));
  setProduct(null); setDraft(emptyBatch()); setPhotos([]); setShowMissing(false); setError("");
  setTimeout(() => scanRef.current?.focus());
 }
 function addPhotos(files: File[]) { setPhotos(v => [...v, ...files.map(file => ({ file, url: URL.createObjectURL(file) }))]); }
 function removePhoto(i: number) { setPhotos(v => { URL.revokeObjectURL(v[i].url); return v.filter((_, k) => k !== i); }); }

 async function send() {
  setShowMissing(true);
  if (!product || !check?.ok || busy) { onToast("Заполните выделенные поля"); return; }
  setBusy("send"); setError("");
  let created: Markdown;
  try { created = await createMarkdown(batchInput(draft, product, storeId, kind)); }
  catch (e) { setError((e as Error).message.startsWith("Запись используется") ? "Эта партия или марка уже в другой заявке — обновите список." : (e as Error).message); setBusy(""); return; }
  let photoError = "";
  for (const [i, p] of photos.entries()) {
   setBusy(`photo ${i + 1}`);
   try { await addMarkdownPhoto(created.id, await preparePhoto(p.file)); }
   catch (e) { photoError = (e as Error).message; }
  }
  setBusy("");
  onSent(created, photoError);
 }

 const missing = check && showMissing ? check.missing : [];
 const p = parseDate(draft.produced), x = parseDate(draft.expires);
 const days = x ? daysBetween(today, draft.expires) : null;
 const autoTag = (f: BatchDraft["auto"]) => draft.auto === f ? <span className="md-auto">авто</span> : null;
 const why = !product ? "Сначала отсканируйте товар." : check && !check.ok ? [check.missing.length ? `Укажите: ${check.missing.join(", ")}.` : "", check.wrong.length ? `Исправьте: ${check.wrong.join("; ")}.` : ""].filter(Boolean).join(" ") : "";
 return <div className="md-form">
  <div className="md-body">
   <label className={`md-scan${scanError ? " err" : ""}`}>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5v14M7 5v14M11 5v14M15 5v14M19 5v14" /></svg>
    <input ref={scanRef} value={scan} disabled={busy === "send"} placeholder={!product ? "Отсканируйте штрихкод товара…" : product.marked ? "Сканируйте код маркировки каждой единицы…" : product.is_weight ? "Сканируйте этот же товар — вес прибавится…" : "Сканируйте этот же товар — количество прибавится…"} aria-label="Штрихкод товара"
     onChange={e => setScan(e.target.value)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); void addByCode(scan); } }} />
    {busy === "scan" && <span className="md-dim">поиск…</span>}
   </label>
   {!product ? <div className="md-empty">{kindTexts[kind].scanHint}<br />Дальше сканируйте только этот же товар — количество прибавится, у весового прибавится вес.<br />У маркированного товара сканируйте код маркировки (DataMatrix) каждой единицы.</div>
    : <div className="md-card">
     <div className="md-card-top"><div><div className="md-name">{displayName(product.name)}{product.marked && <span className="md-mark-tag">маркировка</span>}</div><div className="md-code">{codeLabel(product)}</div></div>
      <div className="md-price">{formatPrice(product.price, product.is_weight)}<small>текущая цена</small></div>
      <button type="button" className="md-x" aria-label="Очистить форму" title="Очистить форму — выбрать другой товар" disabled={busy === "send"} onClick={clear}>×</button></div>
     <div className="md-fields">
      <label className="md-field"><span>Дата производства{autoTag("produced")}</span><input type="date" max={today} value={draft.produced} className={missing.includes("дата производства") || check?.wrong.some(w => w.startsWith("Дата производства") || w.startsWith("Эта партия")) ? "err" : ""} onChange={e => update({ produced: e.target.value }, "produced")} /></label>
      <label className="md-field"><span>Срок годности{autoTag("shelf")}</span><div className="md-shelf"><input inputMode="numeric" placeholder="—" value={draft.shelf} onChange={e => { const n = parseInt(e.target.value.replace(/\D/g, ""), 10); update({ shelf: n > 0 ? String(n) : "" }, "shelf"); }} />
       <select aria-label="Единица срока" value={draft.unit} onChange={e => update({ unit: e.target.value as ShelfUnit }, "unit")}><option>сут</option><option>мес</option></select></div></label>
      <label className="md-field"><span>Годен до{autoTag("expires")}</span><input type="date" value={draft.expires} className={missing.includes("годен до") || check?.wrong.some(w => w.startsWith("«Годен до»") || w.startsWith("Срок истёк")) ? "err" : ""} onChange={e => update({ expires: e.target.value }, "expires")} /></label>
      {product.marked ? <div className="md-field md-qty"><span>Количество, шт</span><div className="md-qty-box"><b className={`num${missing.includes("марки") ? " md-crit" : ""}`}>{draft.marks.length} — по маркам</b></div></div>
      : <label className="md-field md-qty"><span>{product.is_weight ? "Вес, кг" : "Количество, шт"}</span><div className="md-qty-box">
       {!product.is_weight && <button type="button" className="md-mini" aria-label="Меньше" onClick={() => update({ quantity: String(Math.max(1, (parseQuantity(draft.quantity, false) ?? 1) - 1)) })}>−</button>}
       <input inputMode={product.is_weight ? "decimal" : "numeric"} value={draft.quantity} className={missing.includes("вес") || missing.includes("количество") || check?.wrong.some(w => w.startsWith("Вес") || w.startsWith("Количество")) ? "err" : ""} onChange={e => update({ quantity: e.target.value })} />
       {!product.is_weight && <button type="button" className="md-mini" aria-label="Больше" onClick={() => update({ quantity: String((parseQuantity(draft.quantity, false) ?? 0) + 1) })}>+</button>}
      </div></label>}
     </div>
     {product.marked && <div className="md-field"><span>Коды маркировки — по одному на единицу</span>
      {draft.marks.length ? <ul className="md-marks">{draft.marks.map(m => <li key={m}><span title={m}>{shortMark(m)}</span><button type="button" aria-label={`Убрать марку ${shortMark(m)}`} onClick={() => removeMark(m)}>×</button></li>)}</ul>
       : <span className={`md-dim${missing.includes("марки") ? " md-crit" : ""}`}>Марок нет — отсканируйте DataMatrix на упаковке каждой единицы</span>}</div>}
     <div className="md-info">{days !== null && p && x && x > p && <span className={`md-days${days <= 3 ? " crit" : ""}`}>{daysLeftLabel(draft.expires, today)}</span>}<span>Достаточно двух из трёх: дата производства, срок годности, годен до — третье посчитается.</span></div>
     {mobile ? <div className="md-field"><span>Фото товара и срока на упаковке</span>
      <div className="md-photos">{photos.map((ph, i) => <div key={ph.url} className="md-ph">
       {/* eslint-disable-next-line @next/next/no-img-element -- a local preview of a photo before upload */}
       <img src={ph.url} alt="" /><button type="button" className="md-ph-x" aria-label="Удалить фото" onClick={() => removePhoto(i)}>×</button></div>)}
       <PhotoPicker camera onPick={addPhotos} disabled={busy === "send"} error={missing.includes("фото")} />
       {!photos.length && <span className="md-dim">Снимите товар и дату на упаковке</span>}</div></div>
      : <div className="md-note">С компьютера фото не приложить — опишите товар в комментарии ниже. Фото можно приложить с телефона.</div>}
     {check && check.wrong.length > 0 && <div className="md-err">{check.wrong.join(" · ")}</div>}
    </div>}
   {product && reasons && <div className="md-field"><span>Причина <b className="md-req">обязательно</b></span>
    <div className={`md-reasons${missing.includes("причина") ? " err" : ""}`} role="radiogroup" aria-label="Причина">{reasons.map(r => <button key={r.id} type="button" role="radio" aria-checked={draft.reason === r.id} className={draft.reason === r.id ? "on" : ""} disabled={busy === "send"} onClick={() => update({ reason: r.id })}>{r.name}</button>)}</div></div>}
   {product && <label className="md-field md-comment"><span>{!needComment ? "Комментарий для офиса — по желанию" : <>Комментарий для офиса <b className="md-req">обязательно</b></>}</span>
    <textarea rows={3} maxLength={maxComment} value={draft.comment} className={missing.includes("комментарий") ? "err" : ""} placeholder={other ? "Опишите причину своими словами" : mobile ? "Например: помята упаковка, товар в витрине у входа" : "С компьютера фото не приложить — опишите состояние товара: упаковка, вид, где лежит"} onChange={e => update({ comment: e.target.value })} /></label>}
   {error && <p role="alert" className="md-error">{error}</p>}
  </div>
  <footer className="md-foot">
   <span className="md-sum">{!product ? "Отсканируйте товар" : `${displayName(product.name)} · ${draft.quantity ? formatQuantity(parseQuantity(draft.quantity, product.is_weight) ?? 0, product.is_weight) : "—"}${check?.ok ? " · всё заполнено" : check?.missing.length ? ` · укажите: ${check.missing.join(", ")}` : " · исправьте ошибки"}`}</span>
   <button type="button" className="md-btn" disabled={busy === "send" || busy.startsWith("photo")} onClick={onCancel}>Отмена</button>
   <span className="md-send" title={why || undefined}><button type="button" className="md-btn pri" disabled={!product || !check?.ok || Boolean(busy)} onClick={() => void send()}>{busy === "send" ? "Отправка…" : busy.startsWith("photo") ? `Фото ${busy.slice(6)} из ${photos.length}…` : "Отправить на согласование"}</button></span>
  </footer>
  {why && <div className="md-why">{why}</div>}
 </div>;
}
