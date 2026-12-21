"use client";

import type { CSSProperties, ReactNode } from "react";
import {
 documentKinds, isAuto, kindNames, queueNames, queueTone, requestDocument, requestSum, returnFailed, returnStatusNames,
 type GoodsRequest, type RequestDocument, type RequestKind, type StoreReturn,
} from "@/entities/goods-request/model";
import { formatMoney, plural } from "@/entities/markdown/model";

// The small parts of «АРМ товароведа» → «Заявки» shared by the list, the cards and the panels (after the prototype).

export const KindBadge = ({ kind }: { kind: RequestKind }) => <span className="mr-kind" style={{ "--c": kindNames[kind].color } as CSSProperties}><i />{kindNames[kind].one}</span>;
// The kind of a request in the list: a colored square only.
export const KindDot = ({ kind }: { kind: RequestKind }) => <span className="mr-kind" style={{ "--c": kindNames[kind].color } as CSSProperties} title={kindNames[kind].one}><i /></span>;

const icons = {
 bolt: <path d="M13 2L4 14h7l-1 8 9-12h-7z" />,
 cam: <><path d="M3 8a2 2 0 0 1 2-2h2l2-2h6l2 2h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><circle cx="12" cy="13" r="3.5" /></>,
 doc: <><path d="M6 3h8l4 4v14H6z" /><path d="M14 3v4h4M9 12h6M9 16h6" /></>,
 chev: <path d="M9 6l6 6-6 6" />,
 star: <path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" />,
 gear: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>,
 search: <><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></>,
 yes: <path d="M5 12l5 5 9-10" />,
 no: <path d="M7 7l10 10M17 7L7 17" />,
 undo: <><path d="M9 14L4 9l5-5" /><path d="M4 9h10a6 6 0 0 1 0 12h-3" /></>,
 fold: <path d="M8 4l4 4 4-4M8 20l4-4 4 4" />,
 unfold: <path d="M8 9l4-4 4 4M8 15l4 4 4-4" />,
};
export type IconName = keyof typeof icons;
export const Icon = ({ name, className }: { name: IconName; className?: string }) => <svg className={className} viewBox="0 0 24 24" aria-hidden="true">{icons[name]}</svg>;

// The status of a request with the mark «авто» when RMS approved it.
export function StatusChip({ r }: { r: GoodsRequest }) {
 const chip = r.status === "pending" ? <span className="eq-chip w">На согласовании</span> : r.status === "approved" ? <span className="eq-chip g">Согласована</span>
  : r.status === "rejected" ? <span className="eq-chip c">Отклонена</span> : r.status === "cancelled" ? <span className="eq-chip n" title="Магазин отменил отправку на согласование">Отозвана магазином</span> : <span className="eq-chip n">Завершена</span>;
 return <span className="mr-st">{chip}{isAuto(r) && <AutoChip />}{r.status === "pending" && r.manual && <span className="eq-chip n" title={r.kind === "markdown" ? "Согласование отменено — автосогласования не будет" : "Согласование отменено"}>отменено согласование</span>}</span>;
}
export const AutoChip = () => <span className="eq-chip mr-au" title="Никто не решил вовремя — RMS согласовала автоматически"><Icon name="bolt" />авто</span>;

export const discountLabel = (r: GoodsRequest) => r.kind === "markdown" && r.discount !== null ? `−${r.discount}%` : "";
export const sumLabel = (r: GoodsRequest) => { const s = requestSum(r); return s === null ? "нет цены" : formatMoney(s); };
export const sumOf = (rows: GoodsRequest[]) => rows.reduce((a, r) => a + (requestSum(r) ?? 0), 0);
export const countLabel = (n: number) => `${n} ${plural(n, "заявка", "заявки", "заявок")}`;
// A store of the lists: the name first, the code after it.
export const storeLabel = (v: { store_code: string; store_name: string }) => `${v.store_name} ${v.store_code}`.trim();
export const unitsLabel = (n: number) => `${n.toLocaleString("ru-RU", { maximumFractionDigits: 3 })} ед.`;

export function ReturnStatusChip({ status }: { status: string }) {
 const cls = status === "COMPLETED" ? "g" : status === "CANCELLED" ? "n" : status === "NEW" ? "w" : "a";
 return <span className={`eq-chip ${cls}`}>{returnStatusNames[status] ?? status}</span>;
}
export function QueueChip({ r }: { r: Pick<StoreReturn, "queue" | "error" | "attempts" | "max_attempts"> }) {
 return <span className="mr-st"><span className={`eq-chip ${queueTone(r)}`}>{queueNames[r.queue]}</span>{r.queue && r.queue !== "done" && r.attempts > 0 && <span className="eq-chip" title="Попыток отправки сделано / всего">{r.attempts}/{r.max_attempts}</span>}</span>;
}

// A document of 1C with the requests that went to it: a return to a supplier (the return request sent to 1C) or an
// act of the write-off (the document entered by the store). at — when it was formed (the first request sent).
export type Doc = RequestDocument & { store_id: string; store_code: string; store_name: string; at: string; status: string; queue: string; requests: GoodsRequest[] };
export function documentsOf(requests: GoodsRequest[]): Map<string, Doc> {
 const out = new Map<string, Doc>();
 for (const r of requests) {
  const d = requestDocument(r);
  if (!d) continue;
  const doc = out.get(d.key);
  if (doc) { doc.requests.push(r); if (r.status_at < doc.at) doc.at = r.status_at; continue; }
  out.set(d.key, { ...d, store_id: r.store_id, store_code: r.store_code, store_name: r.store_name, at: r.status_at, status: r.return_status ?? "", queue: r.return_queue ?? "", requests: [r] });
 }
 return out;
}
export const docNumber = (d: Pick<Doc, "kind" | "number">) => d.number || (d.kind === "return" ? "номер 1С ещё не присвоен" : "без номера");
// The state of a document: a write-off is formed; a return goes as 1C answers.
export function DocChip({ d }: { d: Pick<Doc, "kind" | "status" | "queue"> }) {
 if (d.kind === "writeoff") return <span className="eq-chip g">Сформирован</span>;
 if (d.queue === "failed") return <span className="eq-chip c">ошибка отправки в 1С</span>;
 return d.status ? <ReturnStatusChip status={d.status} /> : <span className="eq-chip w">{queueNames[(d.queue || "") as StoreReturn["queue"]] ?? "ждёт отправки"}</span>;
}
// A card of a document: the kind, the number, the date, the state; it opens the document.
export function DocCard({ d, when, onOpen }: { d: Doc; when: (v: string) => string; onOpen: () => void }) {
 return <button type="button" className="mr-docc" onClick={onOpen}>
  <span className="r1"><Icon name="doc" /><b>{documentKinds[d.kind]}</b><span className="num">{docNumber(d)}</span><span className="sp" /><DocChip d={d} /></span>
  <small>{storeLabel(d)} · {countLabel(d.requests.length)} · сформирован {when(d.at)}</small>
 </button>;
}
// A return of 1C made without a request (sent from 1C or the old window of the store) as a card of a document.
export function ReturnCard({ v, when, onOpen }: { v: StoreReturn; when: (v: string) => string; onOpen: () => void }) {
 return <button type="button" className="mr-docc" onClick={onOpen}>
  <span className="r1"><Icon name="doc" /><b>{documentKinds.return}</b><span className="num">{v.number || "без номера 1С"}</span><span className="sp" /><ReturnStatusChip status={v.status} /></span>
  <small>{storeLabel(v)} · без заявки · {v.lines} {plural(v.lines, "строка", "строки", "строк")} · {when(v.date)}</small>
  {returnFailed(v) && <small className="crit">1С: {v.error || "ошибка отправки"}</small>}
 </button>;
}

// A titled section of a card or a panel.
export const Sec = ({ title, children }: { title: ReactNode; children: ReactNode }) => <section className="eq-sec"><h3 className="eq-sec-t">{title}</h3>{children}</section>;
