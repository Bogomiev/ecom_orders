"use client";

import { useEffect, useState, type ReactNode } from "react";
import { approveGoodsRequest, loadRequestHistory, loadStoreReturn, rejectGoodsRequest, revokeGoodsRequest } from "@/entities/goods-request/api";
import {
 approvalMessage, decisionError, defaultDiscount, discounts, documentKinds, isAuto, isLate, isUnchecked, maxMessage, quickReasons, queueNames, returnStatusNames, revokeWarning, whenLabel,
 type GoodsRequest, type RequestEvent, type StoreReturn,
} from "@/entities/goods-request/model";
import { daysBetween, discountedPrice, displayName, documentLabel, formatDate, formatMoney, formatPrice, formatQuantity, kindStatusLabel, plural, shortMark } from "@/entities/markdown/model";
import { PhotoStrip } from "@/widgets/markdown/ui/markdown-ui";
import { Dialog } from "@/shared/ui/dialog";
import { Drawer } from "../equipment/drawer";
import { DocCard, DocChip, Icon, KindBadge, QueueChip, ReturnStatusChip, Sec, StatusChip, discountLabel, docNumber, storeLabel, sumLabel, sumOf, unitsLabel, type Doc } from "./request-ui";

// The card of a request (from the prototype): the batch, the photos, the comment of the store, the decision, the
// document of 1C it went to and the history; the footer decides it, checks an automatic approval or cancels an
// approval (the request is pending again).
export function RequestDrawer({ r, doc, now, today, onClose, onChanged, onReopened, onToast, onConflict, onCheck, checking, onOpenDoc }: {
 r: GoodsRequest; doc: Doc | null; now: Date; today: string; onClose: () => void; onChanged: (v: GoodsRequest) => void; onReopened: (v: GoodsRequest) => void; onToast: (text: string) => void;
 onConflict: () => void; onCheck: () => void; checking: boolean; onOpenDoc: (d: Doc) => void;
}) {
 const [discount, setDiscount] = useState(r.discount ?? defaultDiscount);
 const [message, setMessage] = useState("");
 const [error, setError] = useState("");
 const [busy, setBusy] = useState(false);
 const [revoking, setRevoking] = useState(false);
 const price = Number(r.price ?? 0);
 const left = daysBetween(today, r.expires);
 const newPrice = (d: number) => price > 0 ? `${formatMoney(discountedPrice(price, d))}${r.is_weight ? "/кг" : ""}` : "—";
 async function decide(approve: boolean) {
  const problem = decisionError(r.kind, approve, r.kind === "markdown" ? discount : null, message);
  if (problem) { setError(problem); return; }
  setBusy(true); setError("");
  try {
   const v = approve ? await approveGoodsRequest(r.id, r.kind === "markdown" ? discount : null, approvalMessage(r.kind, message)) : await rejectGoodsRequest(r.id, message.trim());
   onToast(`№ ${r.id} ${approve ? "согласована" : "отклонена"}`);
   onChanged(v);
  } catch (e) { setError((e as Error).message); if (/уже решили/.test((e as Error).message)) onConflict(); } finally { setBusy(false); }
 }
 // The approval is cancelled: the request is pending again and the card stays open to decide it.
 async function revoke() {
  setBusy(true); setError("");
  try { const v = await revokeGoodsRequest(r.id); setRevoking(false); setMessage(""); onToast(`№ ${r.id} возвращена на согласование, магазин увидит пересмотр`); onReopened(v); }
  catch (e) { setError((e as Error).message); setRevoking(false); if (/уже решили/.test((e as Error).message)) onConflict(); } finally { setBusy(false); }
 }
 const what = r.kind === "markdown" ? `Уценка ${discountLabel(r)}${price > 0 && r.discount !== null ? ` · новая цена ${newPrice(r.discount)}` : ""}` : r.kind === "return" ? "Возврат поставщику" : "Списание";
 let decision: ReactNode;
 if (r.status === "pending") decision = <div className="mr-dec">
  {r.manual && <div className="mr-verd n"><b>Согласование отменено</b><span>{r.kind === "markdown" ? "Автоматически уценка больше не согласуется — решите её вручную." : "Решите заявку заново."}</span><small>{r.status_by} · {whenLabel(r.status_at, now)}</small></div>}
  {r.kind === "markdown" && <div className="mr-row"><span className="mr-lab">Скидка</span>
   <div className="eq-seg" role="radiogroup" aria-label="Скидка">{discounts.map(d => <button key={d} type="button" role="radio" aria-checked={discount === d} className={discount === d ? "on" : ""} onClick={() => setDiscount(d)}>−{d}%</button>)}</div>
   <span className="mr-npr">{price > 0 && <s className="num">{formatPrice(r.price, r.is_weight)}</s>}<b className="num">{newPrice(discount)}</b></span></div>}
  <div className="mr-row"><span className="mr-lab">Быстрая причина отказа</span><div className="mr-fchips">{quickReasons[r.kind].map(q => <button key={q} type="button" className="mr-fc sm" onClick={() => { setMessage(q); setError(""); }}>{q}</button>)}</div></div>
  <textarea className={`eq-inp mr-ta${error && !message.trim() ? " err" : ""}`} rows={3} maxLength={maxMessage} aria-label="Сообщение магазину" value={message} onChange={e => { setMessage(e.target.value); setError(""); }}
   placeholder={`Сообщение магазину. При согласовании можно оставить пустым — магазин увидит ${r.kind === "markdown" ? "скидку и новую цену" : "стандартный текст"}. При отказе — обязательно причина.`} />
 </div>;
 else if (r.status === "rejected") decision = <div className="mr-verd c"><b>Отклонено</b><span>{r.decision}</span><small>{r.status_by} · {whenLabel(r.status_at, now)}</small></div>;
 else if (r.status === "approved" && !r.status_by) decision = <div className="mr-verd a"><b>Согласовано автоматически</b><span>{what}</span>
  <small>{whenLabel(r.status_at, now)} · {r.checked_at ? `проверено: ${r.checked_by}, ${whenLabel(r.checked_at, now)}` : <b className="warn">ещё не проверено сотрудником</b>}</small></div>;
 else if (r.status === "approved") decision = <div className="mr-verd g"><b>Согласовано</b><span>{what}</span>{r.decision && <span>{r.decision}</span>}<small>{r.status_by} · {whenLabel(r.status_at, now)}</small></div>;
 else if (r.status === "cancelled") decision = <div className="mr-verd n"><b>Отозвана магазином</b><span>Магазин отменил отправку на согласование — решение не нужно.</span><small>{r.status_by} · {whenLabel(r.status_at, now)}</small></div>;
 else if (r.kind !== "markdown") decision = <div className="mr-verd n"><b>{kindStatusLabel("done", r.kind)}</b><span>{documentLabel(r)}</span><small>{r.status_by} · {whenLabel(r.status_at, now)}</small></div>;
 else decision = <div className="mr-verd n"><b>Завершена</b><span>{r.discount !== null ? `Была согласована ${discountLabel(r)}${isAuto(r) ? " автоматически" : ""}` : "Завершена магазином до решения"}</span><small>{r.status_by} · {whenLabel(r.status_at, now)}</small></div>;
 const err = error && <span className="mr-err" role="alert">{error}</span>;
 const footer = r.status === "pending" ? <>{err}<span className="sp" />
  <button type="button" className="eq-btn danger" disabled={busy} onClick={() => void decide(false)}><Icon name="no" className="mr-bi" />Отклонить</button>
  <button type="button" className="eq-btn pri" disabled={busy} onClick={() => void decide(true)}><Icon name="yes" className="mr-bi" />Согласовать</button></>
  : revoking ? <div className="eq-confirm" role="alert"><span>{revokeWarning(r)}</span><button type="button" className="eq-btn danger" disabled={busy} onClick={() => void revoke()}>{r.status_by ? "Вернуть на согласование" : "Отменить автосогласование"}</button><button type="button" className="eq-btn" disabled={busy} onClick={() => setRevoking(false)}>Не отменять</button></div>
  : r.status === "approved" ? <>{err}<button type="button" className="eq-btn danger" disabled={busy || checking} onClick={() => setRevoking(true)}><Icon name="undo" className="mr-bi" />{r.status_by ? "Вернуть на согласование" : "Отменить автосогласование"}</button><span className="sp" />
   {isUnchecked(r) ? <button type="button" className="eq-btn pri" disabled={checking || busy} onClick={onCheck}><Icon name="yes" className="mr-bi" />Проверено</button> : <button type="button" className="eq-btn" onClick={onClose}>Закрыть</button>}</>
  : <><span className="sp" /><button type="button" className="eq-btn" onClick={onClose}>Закрыть</button></>;
 const kv: [string, ReactNode, string?][] = [
  ["Магазин", storeLabel(r)], ["Сотрудник", r.created_by], ["Поступила", whenLabel(r.created_at, now)],
  ["Произведён", formatDate(r.produced)], ["Годен до", formatDate(r.expires), left <= 3 ? "crit" : ""],
  ["Осталось", left < 0 ? "срок истёк" : left === 0 ? "истекает сегодня" : `${left} ${plural(left, "день", "дня", "дней")}`, left <= 3 ? "crit" : ""],
  ["Количество", formatQuantity(r.quantity, r.is_weight)], ["Цена", formatPrice(r.price, r.is_weight)], ["Сумма", sumLabel(r)],
 ];
 return <Drawer label={`Заявка № ${r.id}`} busy={busy} onClose={onClose} footer={footer}
  title={<>{displayName(r.name)}<small className="mr-sub num">{r.code} · партия от {formatDate(r.produced)}</small></>}
  head={<div className="mr-dhead"><KindBadge kind={r.kind} /><span className="dim">№ <span className="num">{r.id}</span></span><StatusChip r={r} />{isLate(r, now) && <span className="eq-chip c">просрочено</span>}</div>}>
  <div className="mr-body">
   <div className="mr-kvg">{kv.map(([k, v, cls]) => <div key={k}><span>{k}</span><b className={cls}>{v}</b></div>)}<div className="w3"><span>Причина</span><b>{r.reason || "—"}</b></div></div>
   <Sec title={`Фото · ${r.photos.length}`}>{r.photos.length ? <PhotoStrip photos={r.photos} title={displayName(r.name)} /> : <span className="crit small">Магазин не приложил фото</span>}</Sec>
   {r.marks && r.marks.length > 0 && <Sec title={`Коды маркировки · ${r.marks.length}`}><MarkList marks={r.marks} /></Sec>}
   {r.comment && <Sec title="Комментарий магазина"><div className="mr-cmt">{r.comment}</div></Sec>}
   <Sec title="Решение">{decision}</Sec>
   {r.status === "approved" && <div className="mr-verd n small">{r.kind === "markdown" ? "Магазин применяет скидку и завершает уценку сам, когда партия продана или снята с продажи."
    : r.kind === "return" ? "Ждёт документа «Возврат товаров поставщику»: магазин отправляет возврат в 1С кнопкой «Вернуть товар». Заявка завершится, когда документ будет сформирован."
    : "Ждёт документа «Акт списания товаров»: магазин списывает товар кнопкой «Списать товар» и указывает реквизит документа."}</div>}
   {doc && <Sec title="Документ в учётной системе"><DocCard d={doc} when={v => whenLabel(v, now)} onOpen={() => onOpenDoc(doc)} /></Sec>}
   <Sec title="История"><History r={r} now={now} /></Sec>
  </div>
 </Drawer>;
}

// The history of a request: the changes RMS keeps (loaded when the card opens) and the check of an automatic approval.
function History({ r, now }: { r: GoodsRequest; now: Date }) {
 const [events, setEvents] = useState<RequestEvent[] | null>(null);
 const [error, setError] = useState("");
 const stamp = `${r.status}|${r.status_at}|${r.checked_at}`;
 useEffect(() => {
  let alive = true;
  loadRequestHistory(r.id).then(v => { if (alive) { setEvents(v); setError(""); } }).catch((e: Error) => { if (alive) setError(e.message); });
  return () => { alive = false; };
 }, [r.id, stamp]);
 if (error) return <p role="alert" className="eq-error">{error}</p>;
 if (!events) return <p role="status" className="dim small">Загрузка…</p>;
 const lines = events.map((e, i) => ({ at: e.at, ...eventLine(r, e, i === 0) }));
 if (r.checked_at) lines.push({ at: r.checked_at, tone: "good", text: `Автосогласование проверено · ${r.checked_by}` });
 lines.sort((a, b) => a.at.localeCompare(b.at));
 return <ul className="mr-tl">{lines.map((l, i) => <li key={i} className={l.tone}><span className="w num">{whenLabel(l.at, now)}</span><span>{l.text}</span></li>)}</ul>;
}
function eventLine(r: GoodsRequest, e: RequestEvent, first: boolean): { tone: string; text: string } {
 const by = e.by ? ` · ${e.by}` : "";
 switch (e.status) {
  case "pending": return first ? { tone: "", text: `Заявка из магазина ${storeLabel(r)}${by}` } : { tone: "crit", text: `Согласование отменено, заявка возвращена на согласование${by}` };
  case "approved": return e.by ? { tone: "good", text: `Согласовано${by}` } : { tone: "accent", text: "Автосогласовано: никто не решил вовремя" };
  case "rejected": return { tone: "crit", text: `Отклонено${by}` };
  case "cancelled": return { tone: "", text: `Отозвана магазином${by}` };
  case "done": return { tone: "", text: r.kind === "markdown" ? `Завершено магазином${by}` : r.kind === "return" ? `Отправлено в 1С${by}` : `Списано магазином${by}` };
  default: return { tone: "", text: `${e.status}${by}` };
 }
}

// A document of 1C with its requests: the details and the requests that went to it.
export function DocDialog({ d, now, onClose, onOpen }: { d: Doc; now: Date; onClose: () => void; onOpen: (r: GoodsRequest) => void }) {
 const rows: [string, ReactNode][] = [
  ["Магазин", storeLabel(d)], ["Основание", d.kind === "return" ? "Согласованные заявки на возврат" : "Согласованные заявки на списание"], ["Сформирован", whenLabel(d.at, now)],
  ["Вид документа в учётной системе", documentKinds[d.kind]], ["Номер", docNumber(d)],
  [d.kind === "return" ? "Отправка в 1С" : "Реквизит", d.kind === "return" ? <>{d.status ? returnStatusNames[d.status] ?? d.status : "—"} · {queueNames[(d.queue || "") as StoreReturn["queue"]] ?? d.queue}</> : "введён магазином"],
 ];
 return <Dialog ariaLabel={documentKinds[d.kind]} onClose={onClose} className="mr-modal wide">
  <h3><KindBadge kind={d.kind} />{documentKinds[d.kind]}<span className="num dim">{d.number}</span><span className="sp" /><DocChip d={d} /><button type="button" className="eq-btn ghost" aria-label="Закрыть" onClick={onClose}>✕</button></h3>
  <div className="mr-kvg box">{rows.map(([k, v]) => <div key={k}><span>{k}</span><b>{v}</b></div>)}{d.returnID && <div className="w3"><span>Идентификатор в учётной системе</span><b className="num">{d.returnID}</b></div>}</div>
  <div className="eq-tw"><table className="eq-t mr-t"><thead><tr><th>Заявка</th><th>Товар</th><th>Партия</th><th className="r">Кол-во</th><th className="r">Сумма</th><th>Решение</th></tr></thead>
   <tbody>{d.requests.map(r => <tr key={r.id} className="row" tabIndex={0} onClick={() => onOpen(r)} onKeyDown={e => { if (e.key === "Enter") onOpen(r); }}>
    <td className="nm">№ <span className="num">{r.id}</span></td><td className="nm mr-wrap">{displayName(r.name)}<small>{r.reason}</small></td>
    <td className="num">{formatDate(r.produced, true)} – {formatDate(r.expires, true)}</td><td className="r num">{formatQuantity(r.quantity, r.is_weight)}</td><td className="r num">{sumLabel(r)}</td>
    <td className="nm"><small>{isAuto(r) ? "авто" : r.status_by}</small></td></tr>)}
    <tr><td colSpan={4}><b>Итого</b></td><td className="r num"><b>{formatMoney(sumOf(d.requests))}</b></td><td /></tr></tbody></table></div>
  <p className="mr-note">{d.kind === "return" ? "Возврат магазин отправил в 1С кнопкой «Вернуть товар»; номер документа приходит из 1С." : "Списание магазин провёл кнопкой «Списать товар» и указал реквизит документа."} Реквизиты сохранены в каждой заявке, заявки завершены.</p>
 </Dialog>;
}

// The marking codes of the units: the GTIN and the serial, the whole code on hover.
export function MarkList({ marks }: { marks: string[] }) {
 return <ul className="mr-marks">{marks.map(m => <li key={m} title={m}>{shortMark(m)}</li>)}</ul>;
}

// A return of 1C made without a request: the header, the sending to 1C and the lines with their marking codes.
export function ReturnDrawer({ r, now, onClose }: { r: StoreReturn; now: Date; onClose: () => void }) {
 const [full, setFull] = useState<StoreReturn | null>(null);
 const [error, setError] = useState("");
 useEffect(() => {
  let alive = true;
  loadStoreReturn(r.id).then(v => { if (alive) setFull(v); }).catch((e: Error) => { if (alive) setError(e.message); });
  return () => { alive = false; };
 }, [r.id]);
 const kv: [string, ReactNode, string?][] = [
  ["Магазин", storeLabel(r)], ["Создан", whenLabel(r.date, now)], ["Номер 1С", r.number || "ещё нет"],
  ["Продавец", r.seller || "—"], ["Сохранил", r.manager || "—"], ["Состав", `${r.lines} ${plural(r.lines, "строка", "строки", "строк")} · ${unitsLabel(r.units)}`],
  ["Отправка в 1С", queueNames[r.queue], r.queue === "failed" ? "crit" : ""], ["Попытки", r.queue ? `${r.attempts} из ${r.max_attempts}` : "—"], ["В очереди с", r.queued_at ? whenLabel(r.queued_at, now) : "—"],
 ];
 return <Drawer label={`Возврат ${r.number || r.id}`} busy={false} onClose={onClose} footer={<button type="button" className="eq-btn" onClick={onClose}>Закрыть</button>}
  title={<>{r.number ? `Возврат № ${r.number}` : "Возврат без номера 1С"}<small className="mr-sub">{storeLabel(r)} · без заявки</small></>}
  head={<div className="mr-dhead"><ReturnStatusChip status={r.status} /><QueueChip r={r} /></div>}>
  <div className="mr-body">
   <div className="mr-kvg">{kv.map(([k, v, cls]) => <div key={k}><span>{k}</span><b className={cls}>{v}</b></div>)}</div>
   {r.error && <div className={`mr-verd ${r.queue === "done" ? "n" : "c"}`}><b>{r.queue === "done" ? "Была ошибка отправки" : "Ошибка отправки в 1С"}</b><span>{r.error}</span></div>}
   <Sec title={`Товары${full?.items ? ` · ${full.items.length}` : ""}`}>
    {error ? <p role="alert" className="eq-error">{error}</p> : !full ? <p role="status" className="dim small">Загрузка…</p>
     : <table className="eq-t mr-t"><thead><tr><th>№</th><th>Товар</th><th className="r">Кол-во</th></tr></thead>
      <tbody>{full.items?.map(i => <tr key={`${i.line}-${i.product_id}`}><td className="num">{i.line}</td>
       <td className="nm mr-wrap"><b>{displayName(i.name) || i.product_id}</b><small>{i.code}</small>{i.marks.length > 0 && <MarkList marks={i.marks} />}</td>
       <td className="nm r"><b className="num">{i.amount.toLocaleString("ru-RU", { maximumFractionDigits: 3 })}</b>{i.marks.length > 0 && <small>марок {i.marks.length}</small>}</td></tr>)}</tbody></table>}
   </Sec>
  </div>
 </Drawer>;
}
