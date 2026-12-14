"use client";

import { useState } from "react";
import { sendMarkdowns } from "@/entities/markdown/api";
import { displayName, formatDate, formatQuantity, kindTexts, shortCode, type Markdown } from "@/entities/markdown/model";
import { getStoredCurrentSeller } from "@/entities/seller";

const maxDocument = 100;

// «Вернуть товар» / «Списать товар»: the store picks its approved batches (all of them at first) and sends them. The
// returns go to 1C as one return request of the current seller — the number of its document comes from 1C; the
// write-offs are written off with the document the store enters (it may be entered later in the card of a batch).
export function MarkdownSend({ storeId, kind, list, onCancel, onSent }: {
 storeId: string; kind: "return" | "writeoff"; list: Markdown[]; onCancel: () => void; onSent: (count: number) => void;
}) {
 const approved = list.filter(v => v.status === "approved");
 const [picked, setPicked] = useState<number[]>(() => approved.map(v => v.id));
 const [document, setDocument] = useState("");
 const [busy, setBusy] = useState(false);
 const [error, setError] = useState("");
 const seller = kind === "return" ? getStoredCurrentSeller() : null;
 const ids = approved.filter(v => picked.includes(v.id)).map(v => v.id);
 const all = ids.length === approved.length && approved.length > 0;
 const why = !ids.length ? "Отметьте хотя бы одну партию." : kind === "return" && !seller ? "Выберите продавца и отсканируйте штрихкод на бейдже." : "";
 const toggle = (id: number) => setPicked(v => v.includes(id) ? v.filter(x => x !== id) : [...v, id]);

 async function send() {
  if (why || busy) return;
  setBusy(true); setError("");
  try {
   await sendMarkdowns(kind === "return" ? { store_id: storeId, kind, ids, seller: seller!.userId } : { store_id: storeId, kind, ids, document: document.trim() });
   onSent(ids.length);
  } catch (e) {
   setError((e as Error).message.startsWith("Запись используется") ? "Статус части партий уже изменился — закройте окно и обновите список." : (e as Error).message);
   setBusy(false);
  }
 }

 return <div className="md-form">
  <div className="md-body">
   {!approved.length ? <div className="md-empty">Согласованных партий нет — отправлять нечего.</div>
    : <div className="md-table md-send-table">
     <label className="md-row md-th"><span className="md-pick"><input type="checkbox" checked={all} aria-label="Отметить все" onChange={() => setPicked(all ? [] : approved.map(v => v.id))} /></span><span>Товар</span><span className="r">Кол-во</span><span>Произведён</span><span>Годен до</span></label>
     {approved.map(v => <label key={v.id} className={`md-row md-line${picked.includes(v.id) ? "" : " is-off"}`}>
      <span className="md-pick"><input type="checkbox" checked={picked.includes(v.id)} onChange={() => toggle(v.id)} /></span>
      <div className="md-nm"><b>{displayName(v.name)}</b><small>{shortCode(v)}{v.marks?.length ? ` · марок ${v.marks.length}` : ""}</small></div>
      <div className="r num md-q">{formatQuantity(v.quantity, v.is_weight)}</div>
      <div className="num">{formatDate(v.produced)}</div>
      <div className="num">{formatDate(v.expires)}</div>
     </label>)}
    </div>}
   {kind === "return" ? <div className="md-note"><span>Партии уйдут в 1С одним документом возврата{seller ? <> от продавца <b>{seller.name}</b></> : ""}. Номер документа придёт из 1С — он появится у каждой партии.</span></div>
    : <label className="md-field md-comment"><span>Реквизит документа списания — по желанию, можно указать позже</span>
     <input value={document} maxLength={maxDocument} placeholder="Например: акт списания № 17 от 14.12" onChange={e => setDocument(e.target.value)} /></label>}
   {error && <p role="alert" className="md-error">{error}</p>}
  </div>
  <footer className="md-foot">
   <span className="md-sum">{ids.length ? `Отмечено партий: ${ids.length} из ${approved.length}` : "Ничего не отмечено"}</span>
   <button type="button" className="md-btn" disabled={busy} onClick={onCancel}>Отмена</button>
   <span className="md-send" title={why || undefined}><button type="button" className="md-btn pri" disabled={Boolean(why) || busy} onClick={() => void send()}>{busy ? "Отправка…" : kind === "return" ? "Отправить в 1С" : kindTexts[kind].send}</button></span>
  </footer>
  {why && approved.length > 0 && <div className="md-why">{why}</div>}
 </div>;
}
