"use client";

import { Fragment, useState } from "react";
import {
 ageLabel, depths, documentKinds, matchesReturnSearch, matchesSearch, minutesSince, shortWhen,
 type GoodsRequest, type RequestKind, type StoreReturn, type StoreScope,
} from "@/entities/goods-request/model";
import { displayName, formatMoney, formatQuantity, plural } from "@/entities/markdown/model";
import { Help } from "../equipment/equipment-ui";
import { KindSeg, SearchBox, StoreSelect } from "./request-head";
import { RequestPanels, type Opened } from "./request-panels";
import { useFound, type RequestsData } from "./use-requests";
import { DocChip, DocLink, KindDot, ReturnStatusChip, countLabel, dayWord, docNumber, storeLabel, sumLabel, sumOf, type Doc } from "./request-ui";

// «АРМ товароведа» → «Документы» (from the prototype): the documents of 1C for the returns and the write-offs, only to
// look at — those formed (for the days chosen; the older ones are found by the search) and the approved requests that
// wait for their document, grouped as they will go to it. The markdowns have no documents. «Магазины» is the filter of
// «Заявки» too, the kind and the search are of this page.
const documentRows = ["return", "writeoff"] as const;
type Row = { key: string; kind: RequestKind; store: string; at: string; doc?: Doc; ret?: StoreReturn };

export function Documents({ data }: { data: RequestsData }) {
 const { now, scoped, documentDays: days } = data;
 const [tab, setTab] = useState<"docs" | "ready">("docs");
 const [kind, setKind] = useState<RequestKind | "all">("all");
 const [query, setQuery] = useState("");
 const [opened, setOpened] = useState<Opened>(null);
 const { requests, returns, docs } = useFound(data, query);
 const searching = query.trim() !== "";
 const recent = (at: string) => searching || minutesSince(at, now) <= days * 1440;
 // A document is found by its number and by what its requests are found by.
 const rows: Row[] = [
  ...[...docs.values()].filter(d => recent(d.at) && d.requests.some(r => matchesSearch(r, query))).map(d => ({ key: d.key, kind: d.kind, store: d.store_id, at: d.at, doc: d })),
  ...returns.filter(v => recent(v.date) && matchesReturnSearch(v, query)).map(v => ({ key: v.id, kind: "return" as const, store: v.store_id, at: v.date, ret: v })),
 ];
 const ready: (Row & { r: GoodsRequest })[] = requests.filter(r => r.status === "approved" && r.kind !== "markdown" && matchesSearch(r, query)).map(r => ({ key: String(r.id), kind: r.kind, store: r.store_id, at: r.status_at, r }));
 const ofKind = (v: Row, k: RequestKind | "all" = kind) => k === "all" || v.kind === k;
 const source: Row[] = tab === "docs" ? rows : ready;
 const formed = rows.filter(v => ofKind(v) && scoped(v.store)).sort((a, b) => b.at.localeCompare(a.at));
 const waiting = ready.filter(v => ofKind(v) && scoped(v.store)).sort((a, b) => a.at.localeCompare(b.at));
 // As they go to a document: the returns and the write-offs of a store.
 const groups = (() => {
  const m = new Map<string, GoodsRequest[]>();
  for (const { r } of waiting) { const k = `${r.kind}|${r.store_id}`; const g = m.get(k); if (g) g.push(r); else m.set(k, [r]); }
  return [...m.values()].sort((a, b) => a[0].store_name.localeCompare(b[0].store_name) || a[0].kind.localeCompare(b[0].kind));
 })();
 const open = (v: Row) => setOpened(v.doc ? { kind: "document", key: v.doc.key } : { kind: "return", id: v.ret!.id });
 const tile = (k: typeof tab, label: string, value: number, note: string) => <button type="button" className={`eq-tile click${tab === k ? " on" : ""}`} aria-pressed={tab === k} onClick={() => setTab(k)}><span className="l">{label}</span><span className="v">{value}</span><span className="s">{note}</span></button>;
 const total = formed.reduce((a, v) => a + sumOf(v.doc?.requests ?? []), 0);
 return <div className="mr-page">
  <div className="eq-head mr-head"><h1>Документы <Help>
   <p><b>Документы 1С по возвратам и списаниям.</b> Возврат магазин отправляет в 1С кнопкой «Вернуть товар», списание проводит кнопкой «Списать товар» и указывает реквизит. Здесь документы только просматриваются.</p>
   <ul>
    <li><b>Сформированы</b> — документы за выбранный период, новые сверху. Щелчок по строке — реквизиты и состав. Здесь же возвраты, оформленные в 1С без заявки.</li>
    <li><b>Заявки ждут документа</b> — согласованные возвраты и списания, по которым документа ещё нет.</li>
    <li>Когда документ оформлен, его заявки становятся «Завершена». Уценка документа не требует — её завершает магазин.</li>
    <li>Поиск — по номеру документа (с дефисом и без), номеру заявки, магазину и товару. По номеру находятся и старые документы.</li>
   </ul></Help></h1>
   <div className="mr-hctl"><SearchBox value={query} placeholder="№ документа, магазин, товар" hint="№ документа или заявки, магазин, товар" onChange={setQuery} />
    <KindSeg value={kind} kinds={documentRows} label="Тип документа" count={k => source.filter(v => scoped(v.store) && ofKind(v, k)).length} onChange={setKind} />
    <StoreSelect data={data} count={(k: StoreScope) => source.filter(v => ofKind(v) && scoped(v.store, k)).length} onChange={() => {}} /></div></div>
  {data.error && <p role="alert" className="eq-error">{data.error}</p>}
  {data.returnsError && <p role="alert" className="eq-error">Возвраты не загрузились: {data.returnsError}</p>}
  <div className="eq-tiles">
   {tile("docs", "Сформированы", formed.length, `${searching ? "" : `за ${days} ${dayWord(days)} · `}на ${formatMoney(total)}`)}
   {tile("ready", "Заявки ждут документа", waiting.length, waiting.length ? `на ${formatMoney(sumOf(waiting.map(v => v.r)))} · дольше всех ${ageLabel(minutesSince(waiting[0].at, now))}` : "всё в документах")}
  </div>
  <div className="eq-card">
   <div className="mr-bar"><span className="mr-stn"><b>{tab === "docs" ? "Сформированы" : "Ждут документа"}</b> <span className="num dim">{tab === "docs" ? formed.length : waiting.length}</span></span>
    {tab === "docs" && <label className="mr-dts" title="Более старые документы находятся поиском">за <select className="eq-inp mr-sel" aria-label="Документы за" value={days} onChange={e => data.setDocumentDays(Number(e.target.value))}>{depths.map(d => <option key={d} value={d}>{d} {dayWord(d)}</option>)}</select></label>}</div>
   {!data.ready ? !data.error && <p role="status" className="eq-empty">Загрузка…</p> : <div className="eq-tw">{tab === "docs" ? formed.length ? <table className="eq-t mr-t">
    <thead><tr><th>Документ</th><th>Магазин</th><th>Состояние</th><th className="r">Состав</th><th className="r">Сумма</th><th>Сформирован</th></tr></thead>
    <tbody>{formed.map(v => <tr key={v.key} className={`row${opened && (opened.kind === "document" ? opened.key : opened.id) === v.key ? " selrow" : ""}`} tabIndex={0} onClick={() => open(v)} onKeyDown={e => { if (e.key === "Enter") open(v); }}>
     <td className="nm"><KindDot kind={v.kind} /> <DocLink number={v.doc ? docNumber(v.doc) : v.ret!.number || "номер 1С ещё не присвоен"} onOpen={() => open(v)} /><small>{documentKinds[v.kind as "return" | "writeoff"]}</small></td>
     <td className="nm mr-wrap">{storeLabel(v.doc ?? v.ret!)}</td><td>{v.doc ? <DocChip d={v.doc} /> : <ReturnStatusChip status={v.ret!.status} />}</td>
     <td className="nm r">{v.doc ? countLabel(v.doc.requests.length) : <>{v.ret!.lines} {plural(v.ret!.lines, "строка", "строки", "строк")}<small>без заявки</small></>}</td>
     <td className="r num">{v.doc ? formatMoney(sumOf(v.doc.requests)) : <span className="dim">—</span>}</td><td className="num">{shortWhen(v.at, now)}</td></tr>)}</tbody></table>
    : <div className="mr-empty"><b>Документов нет</b>{searching ? "Измените запрос" : "За выбранный период документы не приходили"}</div>
   : groups.length ? <table className="eq-t mr-t"><thead><tr><th>Заявка</th><th>Товар</th><th className="r">Сумма /<br />количество</th><th>Согласована</th></tr></thead>
    <tbody>{groups.map(g => <Fragment key={`${g[0].kind}|${g[0].store_id}`}>
     <tr className="mr-grs"><td colSpan={4}><KindDot kind={g[0].kind} /> <b>{storeLabel(g[0])}</b> <span className="mr-gm">{documentKinds[g[0].kind as "return" | "writeoff"]} · {countLabel(g.length)} · {formatMoney(sumOf(g))}</span></td></tr>
     {g.map(r => { const show = () => setOpened({ kind: "request", id: r.id }); return <tr key={r.id} className="row" tabIndex={0} onClick={show} onKeyDown={e => { if (e.key === "Enter") show(); }}>
      <td className="nm mr-id">№ <span className="num">{r.id}</span></td><td className="nm mr-wrap">{displayName(r.name)}<small className="num">{r.code}</small></td>
      <td className="nm r"><span className="num">{sumLabel(r)}</span><small className="num">{formatQuantity(r.quantity, r.is_weight)}</small></td>
      <td className="nm"><span className="num">{shortWhen(r.status_at, now)}</span><small>{r.status_by || "авто"} · ждёт {ageLabel(minutesSince(r.status_at, now))}</small></td></tr>; })}</Fragment>)}</tbody></table>
    : <div className="mr-empty"><b>{searching ? "Ничего не найдено" : "Нет заявок без документа"}</b>{searching ? "Измените запрос" : "Все согласованные возвраты и списания уже в документах"}</div>}</div>}
  </div>
  <RequestPanels data={data} requests={requests} returns={returns} docs={docs} opened={opened} onOpen={setOpened} />
 </div>;
}
