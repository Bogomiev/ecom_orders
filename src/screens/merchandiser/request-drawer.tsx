"use client";

import { useEffect, useState, type ReactNode } from "react";
import { approveGoodsRequest, loadRequestHistory, loadStoreReturn, rejectGoodsRequest, revokeGoodsRequest } from "@/entities/goods-request/api";
import {
 approvalMessage, AUTO_DISCOUNT, checkLabel, decisionError, documentKinds, isAuto, isHeld, isLate, isRevoked, isUnchecked, maxMessage, quickReasons, queueNames, revokeWarning, timeLabel, whenLabel,
 type GoodsRequest, type RequestEvent, type StoreReturn,
} from "@/entities/goods-request/model";
import { daysBetween, discountedPrice, displayName, documentLabel, formatDate, formatMoney, formatPrice, formatQuantity, kindStatusLabel, plural, shortMark } from "@/entities/markdown/model";
import { loadVerdict } from "@/entities/request-rule/api";
import { blockedTexts, checkText, defaultDiscountOf, offeredDiscounts, ruleDecision, type DiscountVariants, type RequestRules, type RuleVerdict } from "@/entities/request-rule/model";
import { PhotoStrip } from "@/widgets/markdown/ui/markdown-ui";
import { Drawer } from "../equipment/drawer";
import { DocCard, DocChip, Icon, KindBadge, QueueChip, ReturnStatusChip, Sec, StatusChip, discountLabel, docNumber, storeLabel, sumLabel, sumOf, unitsLabel, type Doc } from "./request-ui";

// The card of a request (from the prototype): what the store filled in (the batch, the photos, the marking codes, the
// comment), the automatic approval it waits for, the decision, the document of 1C it went to and the history; the footer
// decides it, checks an automatic approval or cancels an approval (the request is pending again). acting — an action
// that leaves the card open (the check, stopping the automatic approval) is being done.
export function RequestDrawer({ r, doc, rules, discounts, now, today, onClose, onChanged, onReopened, onToast, onConflict, onCheck, onHold, acting, onOpenDoc }: {
 r: GoodsRequest; doc: Doc | null; rules: RequestRules | null; discounts: DiscountVariants; now: Date; today: string; onClose: () => void; onChanged: (v: GoodsRequest) => void; onReopened: (v: GoodsRequest) => void; onToast: (text: string) => void;
 onConflict: () => void; onCheck: () => void; onHold: () => void; acting: boolean; onOpenDoc: (d: Doc) => void;
}) {
 const [picked, setDiscount] = useState(r.discount);
 const discount = picked ?? defaultDiscountOf(discounts);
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
  {isRevoked(r) && <div className="mr-verd n"><b>Согласование отменено</b><span>Автоматически заявка больше не согласуется — решите её вручную.</span><small>{r.status_by} · {whenLabel(r.status_at, now)}</small></div>}
  {r.kind === "markdown" && <div className="mr-row"><span className="mr-lab">Скидка</span>
   <div className="eq-seg mr-dseg" role="radiogroup" aria-label="Скидка">{offeredDiscounts(discounts, r.discount).map(({ percent: d, name }) => <button key={d} type="button" role="radio" aria-checked={discount === d} className={discount === d ? "on" : ""} onClick={() => setDiscount(d)}><b>−{d}%</b><small>{name}</small></button>)}</div>
   <span className="mr-npr">{price > 0 && <s className="num">{formatPrice(r.price, r.is_weight)}</s>}<b className="num">{newPrice(discount)}</b></span></div>}
  <div className="mr-row"><span className="mr-lab">Быстрая причина отказа</span><div className="mr-fchips">{quickReasons[r.kind].map(q => <button key={q} type="button" className="mr-fc sm" onClick={() => { setMessage(q); setError(""); }}>{q}</button>)}</div></div>
  <textarea className={`eq-inp mr-ta${error && !message.trim() ? " err" : ""}`} rows={3} maxLength={maxMessage} aria-label="Сообщение магазину" value={message} onChange={e => { setMessage(e.target.value); setError(""); }}
   placeholder={`Сообщение магазину. При согласовании можно оставить пустым — магазин увидит ${r.kind === "markdown" ? "скидку и новую цену" : "стандартный текст"}. При отказе — обязательно причина.`} />
 </div>;
 else if (r.status === "rejected") decision = <div className="mr-verd c"><b>Отклонено</b><span>{r.decision}</span><small>{r.status_by} · {whenLabel(r.status_at, now)}</small></div>;
 else if (r.status === "approved" && !r.status_by) decision = <div className="mr-verd a"><b>Согласовано автоматически{r.rule && ` по правилу ${r.rule}`}</b><span>{what}</span>
  <small>{whenLabel(r.status_at, now)} · {r.checked_at ? `проверено: ${r.checked_by}, ${whenLabel(r.checked_at, now)}` : isUnchecked(r) ? <b className="warn">ещё не проверено сотрудником</b> : checkLabel(r)}</small></div>;
 else if (r.status === "approved") decision = <div className="mr-verd g"><b>Согласовано</b><span>{what}</span>{r.decision && <span>{r.decision}</span>}<small>{r.status_by} · {whenLabel(r.status_at, now)}</small></div>;
 else if (r.status === "cancelled") decision = <div className="mr-verd n"><b>Отозвана магазином</b><span>Магазин отменил отправку на согласование — решение не нужно.</span><small>{r.status_by} · {whenLabel(r.status_at, now)}</small></div>;
 else if (r.kind !== "markdown") decision = <div className="mr-verd n"><b>{kindStatusLabel("done", r.kind)}</b><span>{documentLabel(r)}</span><small>{r.status_by} · {whenLabel(r.status_at, now)}</small></div>;
 else decision = <div className="mr-verd n"><b>Завершена</b><span>{r.discount !== null ? `Была согласована ${discountLabel(r)}${isAuto(r) ? " автоматически" : ""}` : "Завершена магазином до решения"}</span><small>{r.status_by} · {whenLabel(r.status_at, now)}</small></div>;
 const err = error && <span className="mr-err" role="alert">{error}</span>;
 const footer = r.status === "pending" ? <>{err}<span className="sp" />
  <button type="button" className="eq-btn danger" disabled={busy} onClick={() => void decide(false)}><Icon name="no" className="mr-bi" />Отклонить</button>
  <button type="button" className="eq-btn pri" disabled={busy} onClick={() => void decide(true)}><Icon name="yes" className="mr-bi" />Согласовать</button></>
  : revoking ? <div className="eq-confirm" role="alert"><span>{revokeWarning(r)}</span><button type="button" className="eq-btn danger" disabled={busy} onClick={() => void revoke()}>{r.status_by ? "Вернуть на согласование" : "Отменить автосогласование"}</button><button type="button" className="eq-btn" disabled={busy} onClick={() => setRevoking(false)}>Не отменять</button></div>
  : r.status === "approved" ? <>{err}<button type="button" className="eq-btn danger" disabled={busy || acting} onClick={() => setRevoking(true)}><Icon name="undo" className="mr-bi" />{r.status_by ? "Вернуть на согласование" : "Отменить автосогласование"}</button><span className="sp" />
   {isUnchecked(r) ? <button type="button" className="eq-btn pri" disabled={acting || busy} onClick={onCheck}><Icon name="yes" className="mr-bi" />Проверено</button> : <button type="button" className="eq-btn" onClick={onClose}>Закрыть</button>}</>
  : <><span className="sp" /><button type="button" className="eq-btn" onClick={onClose}>Закрыть</button></>;
 const planned = r.rule ? rules?.rules.find(x => x.code === r.rule) : undefined;
 const kv: [string, ReactNode, string?][] = [
  ["Магазин", storeLabel(r)], ["Сотрудник", r.created_by], ["Поступила", whenLabel(r.created_at, now)],
  ["Осталось", left < 0 ? "срок истёк" : left === 0 ? "истекает сегодня" : `${left} ${plural(left, "день", "дня", "дней")}`, left <= 3 ? "crit" : ""],
  ["Цена", formatPrice(r.price, r.is_weight)], ["Сумма", sumLabel(r)],
 ];
 const filled: [string, ReactNode, string?][] = [
  ["Произведён", formatDate(r.produced)], ["Срок годности", r.shelf_life || "—"], ["Годен до", formatDate(r.expires), left <= 3 ? "crit" : ""],
  ["Количество", formatQuantity(r.quantity, r.is_weight)],
 ];
 return <Drawer label={`Заявка № ${r.id}`} busy={busy} onClose={onClose} footer={footer}
  title={<>{displayName(r.name)}<small className="mr-sub num">{r.code} · партия от {formatDate(r.produced)}</small></>}
  head={<div className="mr-dhead"><KindBadge kind={r.kind} /><span className="dim">№ <span className="num">{r.id}</span></span><StatusChip r={r} />{isLate(r, now) && <span className="eq-chip c">просрочено</span>}</div>}>
  <div className="mr-body">
   <Details rows={kv} />
   <Sec title="Заполнил магазин"><div className="mr-fill">
    <Details rows={filled} />
    {r.reason && <div className="mr-fl"><span>Причина</span><b>{r.reason}</b></div>}
    <div className="mr-fl"><span>Комментарий</span>{r.comment ? <div className="mr-cmt">{r.comment}</div> : <b>—</b>}</div>
    <div className="mr-fl"><span>Фото · {r.photos.length}</span>{r.photos.length ? <PhotoStrip photos={r.photos} title={displayName(r.name)} /> : <b className="crit">Магазин не приложил фото</b>}</div>
    {r.marks && r.marks.length > 0 && <div className="mr-fl"><span>Коды маркировки · {r.marks.length}</span><MarkList marks={r.marks} /></div>}
   </div></Sec>
   {r.status === "pending" && <Sec title="Автосогласование">{r.auto_at ? <div className="mr-verd a"><b>Согласуется автоматически в {timeLabel(r.auto_at)}{r.rule && ` по правилу ${r.rule}`}</b><span>{planned ? ruleDecision(planned) : r.kind === "markdown" ? `Уценка −${AUTO_DISCOUNT}%` : "Согласование"}. До этого времени можно согласовать или отклонить заявку самому.</span>
    <button type="button" className="eq-btn sm" disabled={acting || busy} onClick={onHold}>Не согласовывать автоматически</button></div>
    : (!rules?.on || isHeld(r) || isRevoked(r)) && <span className="mr-note">{isHeld(r) ? "Автосогласование остановлено — решает товаровед." : isRevoked(r) ? "Согласование отменяли — автоматически заявка больше не согласуется." : r.kind !== "markdown" ? "Возвраты и списания автоматически не согласуются — решает товаровед." : "Автоматически заявка не согласуется — решает товаровед."}</span>}
    {rules?.on && !isHeld(r) && !isRevoked(r) && <Verdict r={r} rules={rules} />}</Sec>}
   <Sec title="Решение">{decision}</Sec>
   {r.status === "approved" && <div className="mr-verd n small">{r.kind === "markdown" ? "Магазин применяет скидку и завершает уценку сам, когда партия продана или снята с продажи."
    : r.kind === "return" ? "Ждёт документа «Возврат товаров поставщику»: магазин отправляет возврат в 1С кнопкой «Вернуть товар». Заявка завершится, когда документ будет сформирован."
    : "Ждёт документа «Акт списания товаров»: магазин списывает товар кнопкой «Списать товар» и указывает реквизит документа."}</div>}
   {doc && <Sec title="Документ в учётной системе"><DocCard d={doc} when={v => whenLabel(v, now)} onOpen={() => onOpenDoc(doc)} /></Sec>}
   <Sec title="История"><History r={r} now={now} /></Sec>
  </div>
 </Drawer>;
}

// How the rules look at a pending request: the rule of its product with the conditions met and not, or why no rule works.
function Verdict({ r, rules }: { r: GoodsRequest; rules: RequestRules }) {
 const [v, setV] = useState<RuleVerdict | null>(null);
 useEffect(() => {
  let alive = true;
  loadVerdict(r.id).then(x => { if (alive) setV(x); }).catch(() => {});
  return () => { alive = false; };
 }, [r.id, r.status_at]);
 if (!v) return r.auto_at ? null : <span className="mr-note">Заявку решает товаровед.</span>;
 const failed = v.checks.some(c => !c.ok), rule = v.rule;
 return <div className="mr-dec box mr-rule">
  {v.blocked ? <span>{blockedTexts[v.blocked]}</span> : failed && rule && <span>Условия правила {rule.code} не выполнены — решает товаровед.</span>}
  {rule && v.checks.length > 0 && <><span className="dim">Правило {rule.code}:</span><ul>{v.checks.map(c => <li key={c.kind} className={c.ok ? "good" : "crit"}><Icon name={c.ok ? "yes" : "no"} /><span>{checkText(c, rule, rules.reasons)}</span></li>)}</ul></>}
 </div>;
}

// The history of a request: the changes RMS keeps (loaded when the card opens) and the check of an automatic approval.
function History({ r, now }: { r: GoodsRequest; now: Date }) {
 const [events, setEvents] = useState<RequestEvent[] | null>(null);
 const [error, setError] = useState("");
 const stamp = `${r.status}|${r.status_at}|${r.checked_at}|${r.manual}`;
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
  case "held": return { tone: "", text: `Автосогласование остановлено, решение за товароведом${by}` };
  case "approved": return e.by ? { tone: "good", text: `Согласовано${by}` } : { tone: "accent", text: e.rule ? `Автосогласовано по правилу ${e.rule}` : "Автосогласовано: никто не решил вовремя" };
  case "rejected": return { tone: "crit", text: `Отклонено${by}` };
  case "cancelled": return { tone: "", text: `Отозвана магазином${by}` };
  case "done": return { tone: "", text: r.kind === "markdown" ? `Завершено магазином${by}` : r.kind === "return" ? `Отправлено в 1С${by}` : `Списано магазином${by}` };
  default: return { tone: "", text: `${e.status}${by}` };
 }
}

const Details = ({ rows }: { rows: [string, ReactNode, string?][] }) => <div className="mr-kvg">{rows.map(([k, v, cls]) => <div key={k}><span>{k}</span><b className={cls}>{v}</b></div>)}</div>;

// The positions of a document of 1C: the requests that went to it — a click opens what the store filled in.
function Positions({ d, onOpen }: { d: Doc; onOpen: (r: GoodsRequest) => void }) {
 return <Sec title={`Позиции · ${d.requests.length}`}><div className="eq-tw"><table className="eq-t mr-t"><thead><tr><th>Заявка</th><th>Товар</th><th>Партия</th><th className="r">Кол-во</th><th className="r">Сумма</th></tr></thead>
  <tbody>{d.requests.map(r => <tr key={r.id} className="row" tabIndex={0} title="Открыть заявку магазина" onClick={() => onOpen(r)} onKeyDown={e => { if (e.key === "Enter") onOpen(r); }}>
   <td className="nm">№ <span className="num">{r.id}</span></td><td className="nm mr-wrap"><b>{displayName(r.name)}</b><small>{r.code}{r.marks?.length ? ` · марок ${r.marks.length}` : ""}</small></td>
   <td className="num">{formatDate(r.produced, true)} – {formatDate(r.expires, true)}</td><td className="r num">{formatQuantity(r.quantity, r.is_weight)}</td><td className="r num">{sumLabel(r)}</td></tr>)}
   <tr><td colSpan={4}><b>Итого</b></td><td className="r num"><b>{formatMoney(sumOf(d.requests))}</b></td></tr></tbody></table></div></Sec>;
}

// A write-off document: its details and positions (a return is the card of the returns, ReturnDrawer).
export function WriteoffDrawer({ d, now, onClose, onOpen }: { d: Doc; now: Date; onClose: () => void; onOpen: (r: GoodsRequest) => void }) {
 return <Drawer label={`${documentKinds[d.kind]} ${d.number}`} onClose={onClose} footer={<button type="button" className="eq-btn" onClick={onClose}>Закрыть</button>}
  title={<>{documentKinds[d.kind]} {docNumber(d)}<small className="mr-sub">{storeLabel(d)}</small></>}
  head={<div className="mr-dhead"><KindBadge kind={d.kind} /><DocChip d={d} /></div>}>
  <div className="mr-body">
   <Details rows={[["Магазин", storeLabel(d)], ["Сформирован", whenLabel(d.at, now)], ["Реквизит", docNumber(d)]]} />
   <Positions d={d} onOpen={onOpen} />
   <p className="mr-note">Списание магазин провёл кнопкой «Списать товар» и указал реквизит документа.</p>
  </div>
 </Drawer>;
}

// The marking codes of the units: the GTIN and the serial, the whole code on hover.
export function MarkList({ marks }: { marks: string[] }) {
 return <ul className="mr-marks">{marks.map(m => <li key={m} title={m}>{shortMark(m)}</li>)}</ul>;
}

// A return of 1C: the header, the sending to 1C and the goods. One made from the requests of the store (doc) shows them
// as its positions; one made without a request — its lines with the marking codes. head — the header when the list has it.
export function ReturnDrawer({ id, head, doc, now, onClose, onOpen }: { id: string; head: StoreReturn | null; doc: Doc | null; now: Date; onClose: () => void; onOpen: (r: GoodsRequest) => void }) {
 const [full, setFull] = useState<StoreReturn | null>(null);
 const [error, setError] = useState("");
 useEffect(() => {
  let alive = true;
  loadStoreReturn(id).then(v => { if (alive) setFull(v); }).catch((e: Error) => { if (alive) setError(e.message); });
  return () => { alive = false; };
 }, [id]);
 const r = full ?? head, number = r?.number || doc?.number || "", store = r ?? doc;
 const kv: [string, ReactNode, string?][] = r ? [
  ["Магазин", storeLabel(r)], ["Создан", whenLabel(r.date, now)], ["Номер 1С", r.number || "ещё нет"],
  ["Продавец", r.seller || "—"], ["Сохранил", r.manager || "—"], ["Состав", `${r.lines} ${plural(r.lines, "строка", "строки", "строк")} · ${unitsLabel(r.units)}`],
  ["Отправка в 1С", queueNames[r.queue], r.queue === "failed" ? "crit" : ""], ["Попытки", r.queue ? `${r.attempts} из ${r.max_attempts}` : "—"], ["В очереди с", r.queued_at ? whenLabel(r.queued_at, now) : "—"],
 ] : [];
 return <Drawer label={`Возврат ${number || id}`} busy={false} onClose={onClose} footer={<button type="button" className="eq-btn" onClick={onClose}>Закрыть</button>}
  title={<>{number ? `Возврат № ${number}` : "Возврат без номера 1С"}<small className="mr-sub">{store ? `${storeLabel(store)} · ` : ""}{doc ? `по заявкам магазина: ${doc.requests.length}` : "без заявки"}</small></>}
  head={<div className="mr-dhead">{r ? <><ReturnStatusChip status={r.status} /><QueueChip r={r} /></> : doc && <DocChip d={doc} />}</div>}>
  <div className="mr-body">
   {r && <Details rows={kv} />}
   {r?.error && <div className={`mr-verd ${r.queue === "done" ? "n" : "c"}`}><b>{r.queue === "done" ? "Была ошибка отправки" : "Ошибка отправки в 1С"}</b><span>{r.error}</span></div>}
   {error && <p role="alert" className="eq-error">{error}</p>}
   {!full && !error && (!r || !doc) && <p role="status" className="dim small">Загрузка…</p>}
   {doc ? <Positions d={doc} onOpen={onOpen} /> : full && <Sec title={`Товары${full.items ? ` · ${full.items.length}` : ""}`}>
    <table className="eq-t mr-t"><thead><tr><th>№</th><th>Товар</th><th className="r">Кол-во</th></tr></thead>
     <tbody>{full.items?.map(i => <tr key={`${i.line}-${i.product_id}`}><td className="num">{i.line}</td>
      <td className="nm mr-wrap"><b>{displayName(i.name) || i.product_id}</b><small>{i.code}</small>{i.marks.length > 0 && <MarkList marks={i.marks} />}</td>
      <td className="nm r"><b className="num">{i.amount.toLocaleString("ru-RU", { maximumFractionDigits: 3 })}</b>{i.marks.length > 0 && <small>марок {i.marks.length}</small>}</td></tr>)}</tbody></table>
   </Sec>}
  </div>
 </Drawer>;
}
