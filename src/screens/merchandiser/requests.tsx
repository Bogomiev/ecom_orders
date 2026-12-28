"use client";

import { Fragment, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { approveGoodsRequest, checkGoodsRequest, rejectGoodsRequest, revokeGoodsRequest } from "@/entities/goods-request/api";
import {
 ageLabel, approvalMessage, checkLabel, defaultDepth, depths, documentKinds, filterNames, isActionable, isActiveReturn, isFinished, isLate, isUnchecked, matchesFilter,
 matchesReturnSearch, matchesSearch, maxMessage, minutesSince, parseMoment, requestDocument, requestKinds, returnMatchesFilter, returnWithinDepth, shortWhen, SLA_MINUTES, statusRank, timeLabel, whenLabel, withinDepth,
 type GoodsRequest, type RequestFilter, type RequestKind, type StoreReturn, type StoreScope,
} from "@/entities/goods-request/model";
import { daysBetween, displayName, formatDate, formatMoney, formatQuantity, localToday, plural } from "@/entities/markdown/model";
import { defaultDiscountOf } from "@/entities/request-rule/model";
import { Dialog } from "@/shared/ui/dialog";
import { Help } from "../equipment/equipment-ui";
import { KindSeg, SearchBox, StoreSelect } from "./request-head";
import { RequestPanels, type Opened } from "./request-panels";
import { SettingsPanel, type SettingsTab } from "./request-settings";
import { useFound, type RequestsData } from "./use-requests";
import { AutoChip, DocChip, DocLink, Icon, KindBadge, KindDot, ReturnStatusChip, StatusChip, countLabel, dayWord, discountLabel, docNumber, sumLabel, sumOf } from "./request-ui";

// «АРМ товароведа» → «Заявки» (from the prototype «АРМ товароведа»): the filters of the page in the row of the title — the
// search, the kind, whose stores; the tiles count by them and choose the status (once more — all the statuses). The list
// is grouped by the stores, inside — by the kind, the returns and the write-offs gone to a document of 1C under it. The
// requests pending or approved are selected for the actions on many: approve, reject, check, cancel the approval. The
// finished ones are shown for the days chosen, the older ones are found by their number. The returns of 1C made without a
// request are among the documents of the returns. ?rule=У-1 (from «Правила и сроки») — what the rule approved.

const dateLabel = (value: string) => parseMoment(value) ? formatDate(value.slice(0, 10)) : "";
type Bulk = "approve" | "reject" | "check" | "revoke";
const tiles: RequestFilter[] = ["pending", "unchecked", "approved", "rejected", "done"];

export function Requests({ data }: { data: RequestsData }) {
 const rule = useSearchParams().get("rule") ?? "";
 return <RequestList key={rule} data={data} rule={rule} />;
}
// The days the approvals of a rule are counted for.
const RULE_DAYS = 7;

function RequestList({ data, rule }: { data: RequestsData; rule: string }) {
 const router = useRouter();
 const { now, scope, scoped, favorites: fav, assigned, me, settings, reload, say } = data;
 const { show_done: showDone } = settings, depth = rule ? Math.max(settings.depth, RULE_DAYS) : settings.depth, defaultDiscount = defaultDiscountOf(data.discounts), byRules = data.rules?.on === true;
 const [filter, setFilter] = useState<RequestFilter>(rule ? "all" : "pending");
 const [kind, setKind] = useState<RequestKind | "all">("all");
 const [query, setQuery] = useState("");
 const [folded, setFolded] = useState<Set<string>>(() => new Set());
 const [selected, setSelected] = useState<Set<number>>(() => new Set());
 const [opened, setOpened] = useState<Opened>(null);
 const [panel, setPanel] = useState<SettingsTab | null>(null);
 const [rejecting, setRejecting] = useState(false);
 const [revokeAsk, setRevokeAsk] = useState(false);
 const [bulkBusy, setBulkBusy] = useState(false);
 const { requests: all, returns: rets, docs } = useFound(data, query);
 const today = localToday(now);

 const searching = query.trim() !== "";
 // Finished: within the days (any found by the search); among «Все статусы» — when asked to show them.
 const depthIn = (r: GoodsRequest) => searching || withinDepth(r, depth, now), retDepthIn = (v: StoreReturn) => searching || returnWithinDepth(v, depth, now);
 const withDone = showDone || searching || filter === "done" || rule !== "";
 const found = all.filter(r => matchesSearch(r, query) && (!rule || r.rule === rule && r.status !== "pending")), foundRets = rule ? [] : rets.filter(v => matchesReturnSearch(v, query));
 const ofKind = (k: RequestKind | "all", r: { kind: RequestKind }) => k === "all" || r.kind === k;
 // What the list holds for a kind and stores in the status chosen.
 const listed = (k: RequestKind | "all", s: StoreScope) => found.filter(r => scoped(r.store_id, s) && ofKind(k, r) && matchesFilter(r, filter) && depthIn(r) && (!isFinished(r) || withDone));
 const listedRets = (k: RequestKind | "all", s: StoreScope) => k === "markdown" || k === "writeoff" ? [] : foundRets.filter(v => scoped(v.store_id, s) && returnMatchesFilter(v, filter) && retDepthIn(v) && (isActiveReturn(v) || withDone));
 // The returns made without a request are counted among the finished ones and in «Все статусы»: nothing is decided on them.
 const count = (k: RequestKind | "all", s: StoreScope) => listed(k, s).length + (filter === "done" || filter === "all" ? listedRets(k, s).length : 0);
 // The order: the pending ones oldest first, those approved automatically newest decision first, the others newest first.
 const rows = listed(kind, scope).sort(filter === "pending" ? (a, b) => a.created_at.localeCompare(b.created_at) || a.id - b.id
  : filter === "unchecked" ? (a, b) => b.status_at.localeCompare(a.status_at) || b.id - a.id : (a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id);
 const retRows = listedRets(kind, scope);
 // The groups: the stores in the order of their first request (or return) in the list.
 const groups = (() => {
  const m = new Map<string, { id: string; name: string; code: string; reqs: GoodsRequest[]; rets: StoreReturn[] }>();
  const at = (x: { r?: GoodsRequest; v?: StoreReturn }) => x.r ? (filter === "unchecked" ? x.r.status_at : x.r.created_at) : x.v!.date;
  const items: { r?: GoodsRequest; v?: StoreReturn }[] = [...rows.map(r => ({ r })), ...retRows.map(v => ({ v }))].sort((a, b) => filter === "pending" ? at(a).localeCompare(at(b)) : at(b).localeCompare(at(a)));
  // The requests keep the order of the list (the sort above keeps it among those of one store).
  for (const x of items) {
   const s = x.r ?? x.v!;
   let g = m.get(s.store_id);
   if (!g) { g = { id: s.store_id, name: s.store_name, code: s.store_code, reqs: [], rets: [] }; m.set(s.store_id, g); }
   if (x.r) g.reqs.push(x.r); else g.rets.push(x.v!);
  }
  return [...m.values()];
 })();
 const visible = groups.filter(g => !folded.has(g.id)).flatMap(g => g.reqs);
 const chosen = rows.filter(r => selected.has(r.id) && isActionable(r));
 const columns = 7;

 // The tiles: the requests of every status by the filters of the page.
 const inPage = found.filter(r => scoped(r.store_id) && ofKind(kind, r)), retsIn = kind === "all" || kind === "return" ? foundRets.filter(v => scoped(v.store_id)) : [];
 const by = (f: RequestFilter) => inPage.filter(r => matchesFilter(r, f) && depthIn(r));
 const pending = by("pending"), late = pending.filter(r => isLate(r, now)), planned = pending.filter(r => r.auto_at), rejected = by("rejected"), done = by("done");
 const approved = by("approved"), ready = approved.filter(r => r.kind !== "markdown"), doneRets = retsIn.filter(v => returnMatchesFilter(v, "done") && retDepthIn(v));
 const byStore = done.filter(r => !requestDocument(r)).length, byDocument = done.length - byStore + doneRets.length, doneAll = done.length + doneRets.length;
 const hidden = filter === "done" || filter === "all" ? inPage.filter(r => !depthIn(r)).length + retsIn.filter(v => !retDepthIn(v)).length : 0;
 const sums: Record<string, { value: number; note: string[]; cls?: string }> = {
  pending: { value: pending.length, cls: late.length ? "c" : "", note: [late.length ? `просрочено ${late.length} (больше ${SLA_MINUTES / 60} ч)` : `все в нормативе ${SLA_MINUTES / 60} ч`, planned.length ? `согласуются сами: ${planned.length}` : ""] },
  unchecked: { value: by("unchecked").length, cls: by("unchecked").length ? "w" : "", note: [by("unchecked").length ? "ждут отметки «Проверено»" : "проверять нечего"] },
  approved: { value: approved.length, note: [`ждут документа: ${ready.length} на ${formatMoney(sumOf(ready))}`] },
  rejected: { value: rejected.length, note: [rejected.length ? `на ${formatMoney(sumOf(rejected))}` : "отказов нет"] },
  done: { value: doneAll, note: [[searching ? "" : `за ${depth} ${dayWord(depth)}`, doneAll ? `документом ${byDocument}, магазином ${byStore}` : ""].filter(Boolean).join(": ")] },
 };
 const elsewhere = inPage.some(depthIn) || retsIn.some(retDepthIn);

 const choose = (next: Set<number>) => { setSelected(next); setRevokeAsk(false); };
 const setStatus = (k: RequestFilter) => { setFilter(k); choose(new Set()); };
 const openRequest = (id: number) => setOpened({ kind: "request", id }), openDocument = (key: string) => setOpened({ kind: "document", key }), openReturn = (id: string) => setOpened({ kind: "return", id });
 const fold = (id: string) => setFolded(f => { const n = new Set(f); if (n.has(id)) n.delete(id); else n.add(id); return n; });
 const allFolded = groups.length > 0 && groups.every(g => folded.has(g.id));
 const toggleRows = (ids: number[], on: boolean) => { const n = new Set(selected); ids.forEach(id => on ? n.add(id) : n.delete(id)); choose(n); };

 // The actions on many: one by one; what failed (decided by someone else meanwhile) is told and the list is reloaded.
 async function bulk(action: Bulk, message = "") {
  const targets = action === "approve" || action === "reject" ? chosen.filter(r => r.status === "pending") : action === "check" ? chosen.filter(isUnchecked) : chosen.filter(r => r.status === "approved");
  setBulkBusy(true);
  let ok = 0, failed = "";
  for (const r of targets) {
   try {
    if (action === "approve") await approveGoodsRequest(r.id, r.kind === "markdown" ? defaultDiscount : null, approvalMessage(r.kind, ""));
    else if (action === "reject") await rejectGoodsRequest(r.id, message);
    else if (action === "check") await checkGoodsRequest(r.id);
    else await revokeGoodsRequest(r.id);
    ok++;
   } catch (e) { failed ||= `№ ${r.id}: ${(e as Error).message}`; }
  }
  setBulkBusy(false); setRejecting(false); choose(new Set()); reload();
  const what = { approve: "Согласовано", reject: "Отклонено", check: "Отмечено проверенными", revoke: "Возвращено на согласование" }[action];
  say(failed ? `${what}: ${ok} из ${targets.length}. ${failed}` : `${what}: ${countLabel(ok)}`);
 }

 const tileNames: Partial<Record<RequestFilter, string>> = { pending: "Ждут решения" };
 const empty = searching ? [`Ничего не найдено${filter === "all" ? "" : ` в статусе «${filterNames[filter]}»`}`, elsewhere ? "Есть в других статусах — смотрите числа на плитках" : count(kind, "all") ? "Есть в других магазинах — выберите «Все магазины»" : "Измените фильтры"]
  : filter === "pending" ? ["Все заявки разобраны", "Новые заявки магазинов появятся здесь"] : filter === "unchecked" ? ["Всё проверено", "Новые автоматические решения появятся здесь"] : rule ? [`За последние ${RULE_DAYS} дней заявок по правилу ${rule} нет`, count(kind, "all") ? "Есть в других магазинах — выберите «Все магазины»" : "Отменённые автосогласования здесь не показываются"] : ["Ничего не найдено", "Измените фильтры"];
 return <div className="mr-page">
  <div className="eq-head mr-head"><h1>Заявки <Help>
   <p><b>Заявки магазинов на уценку, возврат и списание.</b> Нужный статус выбирается плиткой, повторное нажатие на неё — все статусы. По умолчанию — «Ждут решения», сверху самые старые.</p>
   <ul>
    <li>Норматив ответа — {SLA_MINUTES / 60} часа, просроченные отмечены красным.</li>
    <li>Щелчок по строке — заявка: что заполнил магазин (партия, фото, комментарий, коды маркировки), решение, документ 1С и история. Щелчок по номеру документа <Icon name="doc" className="mr-sti" /> — панель документа: отправка в 1С и позиции.</li>
    {byRules ? <li>Заявки, у которых подошли причина и условия, RMS согласует сама по правилам из раздела «Правила и сроки» — в строке видно, во сколько и по какому правилу. Решить можно раньше, а в карточке — остановить автосогласование. Если правило просит проверку, заявка попадёт ещё и в «Автосогласовано, не проверено»: решение уже действует, отметьте «Проверено» или отмените его.</li>
     : <li>Уценку, которую никто не решил за 20 минут, RMS согласует сама — в строке видно, во сколько. Решить можно раньше, а в карточке — остановить автосогласование. Проверять такие заявки не требуется: они сразу в «Согласованы» с отметкой «авто».</li>}
    <li>В строке заголовка — поиск, тип заявки и список магазинов: мои (закреплённые и избранные), только избранные, все, конкретного менеджера или незакреплённые. Число — заявки в выбранном статусе. Эти фильтры действуют на всю страницу, и на плитки тоже. Чтобы добавить магазин в избранные, нажмите звёздочку ☆ рядом с его названием в таблице.</li>
    <li>Заявки сгруппированы по магазинам, внутри — по типу (группу можно свернуть). Возвраты и списания, попавшие в документ 1С, собраны под этим документом. Возвраты, оформленные в 1С без заявки, — среди документов возвратов.</li>
    <li>«Завершено» — заявки за последние дни (по умолчанию {defaultDepth}): возвраты и списания завершает документ, уценку — магазин. Во «Всех статусах» завершённые включаются галочкой. По номеру заявки или документа находятся завершённые любой давности.</li>
    <li>Галочками выбираются заявки на согласовании и согласованные — внизу экрана появляется панель действий: согласовать (уценка — со скидкой −{defaultDiscount}%), отклонить с одной причиной, вернуть на согласование. Галочка в строке магазина выбирает все его заявки.</li>
   </ul>
   <p className="mr-lg"><span className="eq-chip w">На согласовании</span> ждёт решения · <span className="eq-chip g">Согласована</span> уценка — магазин применяет скидку; возврат и списание ждут документа · <span className="eq-chip c">Отклонена</span> с причиной для магазина · <span className="eq-chip n">Завершена</span> уценку завершил магазин; по возврату или списанию сформирован документ · <AutoChip /> согласовано автоматически</p>
  </Help></h1>
   <div className="mr-hctl"><SearchBox value={query} placeholder="Товар, магазин, №" hint="товар, магазин, № заявки или документа" onChange={setQuery} />
    <KindSeg value={kind} kinds={requestKinds} label="Тип заявки" count={k => count(k, scope)} onChange={k => { setKind(k); choose(new Set()); }} />
    <StoreSelect data={data} count={k => count(kind, k)} onChange={() => choose(new Set())} />
    <button type="button" className="eq-btn mr-ib" title="Настройки" aria-label="Настройки" onClick={() => setPanel("rules")}><Icon name="gear" /><span className="bt">Настройки</span></button></div></div>
  {data.error && <p role="alert" className="eq-error">{data.error}</p>}
  {data.returnsError && <p role="alert" className="eq-error">Возвраты не загрузились: {data.returnsError}</p>}
  {data.storesError && <p role="alert" className="eq-error">Закрепление магазинов не загрузилось: {data.storesError}</p>}
  <div className="eq-tiles mr-tiles">{tiles.map(k => { const t = sums[k], on = filter === k; return <button key={k} type="button" className={`eq-tile click ${t.cls ?? ""}${on ? " on" : ""}`} aria-pressed={on} title={on ? "Нажмите ещё раз — все статусы" : "Показать в таблице"} onClick={() => setStatus(on ? "all" : k)}>
   <span className="l">{tileNames[k] ?? filterNames[k]}</span><span className="v">{t.value}</span><span className="s">{t.note.filter(Boolean).map(n => <span key={n}>{n}</span>)}</span></button>; })}</div>
  <div className="eq-card">
   <div className="mr-bar"><span className="mr-stn"><b>{filterNames[filter]}</b> <span className="num dim">{count(kind, scope)}</span>{filter === "pending" && retRows.length > 0 && <span className="dim"> · возвратов в 1С без заявки: {retRows.length}</span>}</span>
    {filter !== "all" && <button type="button" className="eq-btn sm" onClick={() => setStatus("all")}>Все статусы</button>}
    {rule && <button type="button" className="mr-fc on sm" title="Показать все заявки" onClick={() => router.replace("/merchandiser")}>Согласованы по правилу {rule} ✕</button>}
    {filter === "all" && !rule && <label className="mr-dts"><input type="checkbox" checked={showDone} onChange={e => { data.change({ show_done: e.target.checked }); choose(new Set()); }} />Показывать завершённые</label>}
    {(filter === "all" || filter === "done") && !rule && <label className="mr-dts" title="Более старые завершённые находятся поиском">за <select className="eq-inp mr-sel" aria-label="Показывать завершённые за" disabled={filter === "all" && !showDone} value={depth} onChange={e => data.change({ depth: Number(e.target.value) })}>{depths.map(d => <option key={d} value={d}>{d} {dayWord(d)}</option>)}</select></label>}</div>
   {!data.ready ? !data.error && <p role="status" className="eq-empty">Загрузка…</p> : <div className="eq-tw">{groups.length ? <table className="eq-t mr-t">
    <thead><tr><th className="ck"><input type="checkbox" aria-label="Выбрать все" checked={visible.some(isActionable) && visible.filter(isActionable).every(r => selected.has(r.id))}
     disabled={!visible.some(isActionable)} onChange={e => toggleRows(visible.filter(isActionable).map(r => r.id), e.target.checked)} /></th>
     <th><button type="button" className="mr-gall" title={allFolded ? "Развернуть все магазины" : "Свернуть до уровня магазинов"} aria-label={allFolded ? "Развернуть все магазины" : "Свернуть до уровня магазинов"}
      onClick={() => setFolded(allFolded ? new Set() : new Set(groups.map(g => g.id)))}><Icon name={allFolded ? "unfold" : "fold"} /></button>Заявка</th>
     <th>Товар</th><th title="Срок годности партии и сколько осталось">Годен до</th><th className="r">Сумма /<br />количество</th><th>Причина</th><th>Статус</th></tr></thead>
    <tbody>{groups.map(g => <Fragment key={g.id}>{storeGroup(g)}</Fragment>)}</tbody>
   </table> : <div className="mr-empty"><b>{empty[0]}</b>{empty[1]}</div>}
   {hidden > 0 && <p className="mr-hid">Завершённые старше {depth} {dayWord(depth)} скрыты: {hidden}. Глубина просмотра — в <button type="button" className="mr-link" onClick={() => setPanel("rules")}>настройках</button>. Поиск по номеру заявки или документа находит и старые заявки.</p>}
   </div>}
   {chosen.length > 0 && <SelBar rows={chosen} discount={defaultDiscount} busy={bulkBusy} revokeAsk={revokeAsk} onClear={() => choose(new Set())} onAskRevoke={setRevokeAsk} onBulk={a => a === "reject" ? setRejecting(true) : void bulk(a)} />}
  </div>
  {panel && <SettingsPanel tab={panel} data={data} requests={all} onTab={setPanel} onClose={() => setPanel(null)} />}
  <RequestPanels data={data} requests={all} returns={rets} docs={docs} opened={opened} onOpen={setOpened} />
  {rejecting && <RejectDialog count={chosen.filter(r => r.status === "pending").length} busy={bulkBusy} onClose={() => setRejecting(false)} onReject={m => void bulk("reject", m)} />}
 </div>;

 // A store: its row (the manager, the count and the sum, those waiting), then the kinds — returns, markdowns,
 // write-offs; in a kind the statuses in order, the returns and the write-offs gone to a document under it.
 function storeGroup(g: (typeof groups)[number]) {
  const shut = folded.has(g.id), act = g.reqs.filter(isActionable), wait = g.reqs.filter(r => r.status === "pending").length, m = assigned.get(g.id) ?? null;
  const count = g.reqs.length + g.rets.length;
  return <>
   <tr className={`mr-grs${shut ? " col" : ""}`}>
    <td className="ck">{act.length > 0 && <input type="checkbox" aria-label={`Выбрать заявки магазина ${g.name}`} checked={act.every(r => selected.has(r.id))} onChange={e => toggleRows(act.map(r => r.id), e.target.checked)} />}</td>
    <td colSpan={columns - 1}><button type="button" className="mr-gtg" aria-expanded={!shut} onClick={() => fold(g.id)}><Icon name="chev" /><b>{g.name}</b><span className="dim">{g.code}</span></button>
     <button type="button" className={`mr-starb sm${fav.has(g.id) ? " on" : ""}`} aria-pressed={fav.has(g.id)} aria-label={`${fav.has(g.id) ? "Убрать из избранных" : "Добавить в избранные"}: ${g.name}`} title={fav.has(g.id) ? "Убрать из избранных" : "Добавить в избранные"} onClick={() => data.toggleFavorite(g.id, g.name)}><Icon name="star" /></button>
     <span className="mr-gm">{m === null ? "не закреплён" : m === me ? "мой" : data.managerName(m)}</span>
     <span className="mr-gm">{count} {plural(count, "заявка", "заявки", "заявок")} · {formatMoney(sumOf(g.reqs))}</span>{wait > 0 && <span className="eq-chip w">ждут {wait}</span>}</td></tr>
   {!shut && (["return", "markdown", "writeoff"] as const).map(k => <Fragment key={k}>{kindGroup(k, g.reqs.filter(r => r.kind === k), k === "return" ? g.rets : [])}</Fragment>)}
  </>;
 }
 function kindGroup(k: RequestKind, reqs: GoodsRequest[], own: StoreReturn[]) {
  if (!reqs.length && !own.length) return null;
  const sorted = reqs.slice().sort((a, b) => statusRank(a) - statusRank(b));
  const wait = sorted.filter(r => r.status === "pending").length;
  const loose = sorted.filter(r => !requestDocument(r)), keyed = [...new Set(sorted.map(r => requestDocument(r)?.key).filter((x): x is string => Boolean(x)))];
  return <>
   <tr className="mr-grt"><td colSpan={columns}><KindBadge kind={k} /><span className="mr-gm">{sorted.length + own.length} · {formatMoney(sumOf(sorted))}</span>{wait > 0 && <span className="mr-gm warn">ждут {wait}</span>}</td></tr>
   {k !== "markdown" && loose.length > 0 && (keyed.length > 0 || own.length > 0) && <tr className="mr-grd nodoc"><td colSpan={columns}><span className="dim">без документа — {loose.length}</span></td></tr>}
   {loose.map(r => <Fragment key={r.id}>{row(r, 1)}</Fragment>)}
   {keyed.map(key => { const d = docs.get(key)!, here = sorted.filter(r => requestDocument(r)?.key === key); return <Fragment key={key}>
    <tr className={`mr-grd${opened?.kind === "document" && opened.key === key ? " cur" : ""}`} tabIndex={0} title="Открыть документ" onClick={() => openDocument(key)} onKeyDown={e => { if (e.key === "Enter") openDocument(key); }}>
     <td colSpan={columns}><Icon name="doc" /><span>{documentKinds[d.kind]}</span><b className="num mr-dn">{docNumber(d)}</b><span className="dim">от {dateLabel(d.at)}</span>
      <span className="dim">· {countLabel(here.length)} здесь, всего в документе {d.requests.length}</span><DocChip d={d} /></td></tr>
    {here.map(r => <Fragment key={r.id}>{row(r, 2)}</Fragment>)}</Fragment>; })}
   {own.map(v => <tr key={v.id} className={`mr-grd${opened?.kind === "return" && opened.id === v.id ? " cur" : ""}`} tabIndex={0} title="Открыть возврат" onClick={() => openReturn(v.id)} onKeyDown={e => { if (e.key === "Enter") openReturn(v.id); }}>
    <td colSpan={columns}><Icon name="doc" /><span>{documentKinds.return}</span><b className="num mr-dn">{v.number || "без номера 1С"}</b><span className="dim">от {dateLabel(v.date)} · без заявки · {v.lines} {plural(v.lines, "строка", "строки", "строк")}{v.product ? ` · ${displayName(v.product)}` : ""}</span>
     <ReturnStatusChip status={v.status} />{(v.queue === "failed" || (v.queue !== "done" && v.error)) && <span className="eq-chip c" title={v.error}>ошибка отправки в 1С</span>}</td></tr>)}
  </>;
 }
 function row(r: GoodsRequest, level: 1 | 2) {
  const left = daysBetween(today, r.expires), act = isActionable(r);
  return <tr className={`row mr-rw l${level}${opened?.kind === "request" && opened.id === r.id ? " selrow" : ""}`} tabIndex={0} onClick={() => openRequest(r.id)} onKeyDown={e => { if (e.key === "Enter") openRequest(r.id); }}>
   <td className="ck" onClick={e => e.stopPropagation()}>{act && <input type="checkbox" aria-label={`Выбрать заявку ${r.id}`} checked={selected.has(r.id)} onChange={e => toggleRows([r.id], e.target.checked)} />}</td>
   <td className="nm mr-id"><KindDot kind={r.kind} />№ <span className="num">{r.id}</span></td>
   <td className="nm mr-wrap">{displayName(r.name)}<small className="num">{r.code}</small></td>
   <td className="nm"><span className="num">{formatDate(r.expires, true)}</span><small className={left <= 3 ? "crit" : left <= 7 ? "warn" : ""}>{left < 0 ? "срок истёк" : left === 0 ? "сегодня" : `${left} дн.`}</small></td>
   <td className="nm r"><span className="num">{sumLabel(r)}</span><small className="num">{formatQuantity(r.quantity, r.is_weight)}</small></td>
   <td className="nm mr-why">{r.reason || <span className="dim">—</span>}<small>{r.photos.length ? <span className="mr-phc" title={`Фото: ${r.photos.length}`}><Icon name="cam" />{r.photos.length}</span> : <span className="mr-phc none" title="Без фото"><Icon name="cam" />нет</span>}</small></td>
   <td className="nm mr-stc"><StatusChip r={r} />{r.status === "pending" ? <><small>поступила <span className="num" title={whenLabel(r.created_at, now)}>{shortWhen(r.created_at, now)}</span></small>
    {r.auto_at && !isLate(r, now) ? <small className="mr-aw" title="Согласуется автоматически, если товаровед не решит раньше"><Icon name="bolt" />авто {r.rule ? `${r.rule} ` : ""}в <span className="num">{timeLabel(r.auto_at)}</span></small>
     : <small className={isLate(r, now) ? "crit" : ""}>{isLate(r, now) ? "просрочено, " : ""}ждёт {ageLabel(minutesSince(r.created_at, now))}</small>}</> : statusNote(r)}</td>
  </tr>;
 }
 function statusNote(r: GoodsRequest) {
  const who = r.status === "approved" && !r.status_by ? checkLabel(r) : r.status_by;
  if (r.status === "approved") return <small className={isUnchecked(r) ? "warn" : ""}>{[discountLabel(r), who, r.kind !== "markdown" ? "ждёт документа" : ""].filter(Boolean).join(" · ")}</small>;
  if (r.status === "rejected") return <small>{r.status_by}</small>;
  if (r.status === "cancelled") return <small>{whenLabel(r.status_at, now)}</small>;
  const d = requestDocument(r);
  if (d) return <DocLink number={d.number ? `док. ${d.number}` : "отправлено в 1С, номера ещё нет"} onOpen={() => openDocument(d.key)} />;
  return <small>{r.kind === "markdown" ? [discountLabel(r), "магазином"].filter(Boolean).join(" · ") : r.document ? `док. ${r.document}` : ""}</small>;
 }
}

// The actions on the requests chosen: only those that fit, with the number of the requests they touch.
function SelBar({ rows, discount, busy, revokeAsk, onClear, onAskRevoke, onBulk }: { rows: GoodsRequest[]; discount: number; busy: boolean; revokeAsk: boolean; onClear: () => void; onAskRevoke: (v: boolean) => void; onBulk: (a: Bulk) => void }) {
 const pending = rows.filter(r => r.status === "pending"), unchecked = rows.filter(isUnchecked), approved = rows.filter(r => r.status === "approved");
 const allAuto = approved.length > 0 && approved.every(r => !r.status_by);
 const n = (x: number) => <span className="num mr-sn">{x}</span>;
 return <div className="mr-selbar" role="toolbar" aria-label="Действия с выбранными">
  {revokeAsk ? <><span>{allAuto ? "Отменить автосогласование" : "Вернуть на согласование"} {countLabel(approved.length)}? Магазины увидят, что заявки снова ждут решения{approved.some(r => r.kind === "markdown") ? ", скидка снимется" : ""}.</span><span className="sp" />
   <button type="button" className="eq-btn" disabled={busy} onClick={() => onAskRevoke(false)}>Не отменять</button><button type="button" className="eq-btn bad" disabled={busy} onClick={() => onBulk("revoke")}><Icon name="undo" className="mr-bi" />{allAuto ? "Отменить" : "Вернуть"} {n(approved.length)}</button></>
  : <><span>Выбрано <b className="num">{rows.length}</b> · на {formatMoney(sumOf(rows))}{pending.some(r => r.kind === "markdown") ? ` · уценка −${discount}%` : ""}</span><span className="sp" />
   <button type="button" className="eq-btn" disabled={busy} onClick={onClear}>Снять выбор</button>
   {approved.length > 0 && <button type="button" className="eq-btn bad" disabled={busy} onClick={() => onAskRevoke(true)}><Icon name="undo" className="mr-bi" />{allAuto ? "Отменить автосогласование" : "Вернуть на согласование"} {n(approved.length)}</button>}
   {unchecked.length > 0 && <button type="button" className="eq-btn pri" disabled={busy} onClick={() => onBulk("check")}><Icon name="yes" className="mr-bi" />Проверено {n(unchecked.length)}</button>}
   {pending.length > 0 && <><button type="button" className="eq-btn bad" disabled={busy} onClick={() => onBulk("reject")}><Icon name="no" className="mr-bi" />Отклонить… {n(pending.length)}</button>
    <button type="button" className="eq-btn pri" disabled={busy} onClick={() => onBulk("approve")}><Icon name="yes" className="mr-bi" />Согласовать {n(pending.length)}</button></>}</>}
 </div>;
}

// Rejecting many: one reason for all of them, required — every store of the requests sees it.
function RejectDialog({ count, busy, onClose, onReject }: { count: number; busy: boolean; onClose: () => void; onReject: (message: string) => void }) {
 const [message, setMessage] = useState("");
 const [error, setError] = useState(false);
 return <Dialog ariaLabel="Отклонить заявки" onClose={() => { if (!busy) onClose(); }} className="mr-modal">
  <h3>Отклонить {count} {plural(count, "заявку", "заявки", "заявок")}<span className="sp" /><button type="button" className="eq-btn ghost" aria-label="Закрыть" disabled={busy} onClick={onClose}>✕</button></h3>
  <div className="mr-fchips">{["Нет фото с датой производства", "Срок ещё не подошёл", "Нет основания", "Уточните количество"].map(q => <button key={q} type="button" className="mr-fc sm" onClick={() => { setMessage(q); setError(false); }}>{q}</button>)}</div>
  <textarea className={`eq-inp mr-ta${error ? " err" : ""}`} rows={3} maxLength={maxMessage} autoFocus aria-label="Причина отказа" placeholder="Причина — её увидят все магазины из выбранных заявок" value={message} onChange={e => { setMessage(e.target.value); setError(false); }} />
  {error && <span className="mr-err" role="alert">Напишите причину отказа — её увидит магазин</span>}
  <div className="mr-mf"><button type="button" className="eq-btn" disabled={busy} onClick={onClose}>Отмена</button><button type="button" className="eq-btn danger" disabled={busy} onClick={() => message.trim() ? onReject(message.trim()) : setError(true)}><Icon name="no" className="mr-bi" />Отклонить</button></div>
 </Dialog>;
}
