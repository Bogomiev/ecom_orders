"use client";

import { Fragment, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { approveGoodsRequest, checkGoodsRequest, loadGoodsRequests, loadRequestStores, loadStoreReturns, rejectGoodsRequest, revokeGoodsRequest, setStoreMerchandiser } from "@/entities/goods-request/api";
import {
 ageLabel, approvalMessage, defaultDepth, defaultDiscount, depths, inScope, isActionable, isActiveReturn, isFinished, isLate, isUnchecked, kindNames, matchesDecision, matchesFilter,
 matchesReturnSearch, matchesSearch, maxMessage, minutesSince, parseMoment, requestDocument, requestFilters, requestKinds, returnMatchesFilter, returnWithinDepth, SLA_MINUTES, statusRank, whenLabel, withinDepth,
 type DecisionFilter, type GoodsRequest, type RequestFilter, type RequestKind, type RequestStores, type StoreReturn, type StoreScope,
} from "@/entities/goods-request/model";
import { daysBetween, displayName, formatDate, formatMoney, formatQuantity, localToday, plural } from "@/entities/markdown/model";
import { Dialog } from "@/shared/ui/dialog";
import { Drawer } from "../equipment/drawer";
import { Help } from "../equipment/equipment-ui";
import { DocDialog, RequestDrawer, ReturnDrawer } from "./request-drawer";
import { AutoChip, DocCard, DocChip, Icon, KindBadge, KindDot, ReturnCard, ReturnStatusChip, Sec, StatusChip, countLabel, discountLabel, docNumber, documentsOf, storeLabel, sumLabel, sumOf, type Doc } from "./request-ui";

// «АРМ товароведа» → «Заявки» (from the prototype «АРМ товароведа»): one list of the requests of the stores for a
// markdown, a return or a write-off, chosen by the filters — the status, the stores (mine, favourite, of a manager, not
// assigned, all), the kind, the search and the decision. The list is grouped by store, in a store by kind, the returns
// and the write-offs gone to a document of 1C under it. The requests pending or approved are selected for the actions
// on many: approve, reject, check, cancel the approval. The finished ones are shown when asked, for the days chosen.
// The returns of 1C made without a request are among the documents of the returns. The personal settings (the
// favourite stores, «Магазины», the finished ones and their days) are kept by the browser; the assignment of the stores
// to the managers is shared (RMS).

const REFRESH_MS = 60_000;
const keys = { favorites: "merchandiser-favorite-stores", scope: "merchandiser-store-scope", showDone: "merchandiser-show-done", depth: "merchandiser-done-depth" };
function stored(key: string) { if (typeof window === "undefined") return null; try { return localStorage.getItem(key); } catch { return null; } }
function keep(key: string, value: string) { try { localStorage.setItem(key, value); } catch { /* the browser keeps nothing */ } }
function storedFavorites(): string[] { try { const v: unknown = JSON.parse(stored(keys.favorites) ?? "[]"); return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []; } catch { return []; } }
const storedScope = (): StoreScope | null => { const v = stored(keys.scope); return v === "my" || v === "fav" || v === "none" || v === "all" || (v !== null && /^m\d+$/.test(v)) ? v as StoreScope : null; };
const storedDepth = () => { const v = Number(stored(keys.depth)); return depths.includes(v) ? v : defaultDepth; };
const dayWord = (n: number) => plural(n, "день", "дня", "дней");
const p2 = (n: number) => String(n).padStart(2, "0");
// In the table: today the time only, «вчера 15:09», earlier «16.12 15:49».
function shortWhen(value: string, now: Date) {
 const d = parseMoment(value);
 if (!d) return "";
 const t = `${p2(d.getHours())}:${p2(d.getMinutes())}`;
 const y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
 return d.toDateString() === now.toDateString() ? t : d.toDateString() === y.toDateString() ? `вчера ${t}` : `${p2(d.getDate())}.${p2(d.getMonth() + 1)} ${t}`;
}
const dateLabel = (value: string) => { const d = parseMoment(value); return d ? `${p2(d.getDate())}.${p2(d.getMonth() + 1)}.${d.getFullYear()}` : ""; };
const sameDay = (value: string, now: Date) => parseMoment(value)?.toDateString() === now.toDateString();

function useToast() {
 const [toast, setToast] = useState("");
 useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 2600); return () => clearTimeout(t); }, [toast]);
 return [toast, setToast] as const;
}

type Panel = "rules" | "stores" | "docs";
type Bulk = "approve" | "reject" | "check" | "revoke";

export function Requests({ onPending }: { onPending: (n: number) => void }) {
 const [list, setList] = useState<GoodsRequest[] | null>(null);
 const [error, setError] = useState("");
 const [returns, setReturns] = useState<StoreReturn[] | null>(null);
 const [returnsError, setReturnsError] = useState("");
 const [stores, setStores] = useState<RequestStores | null>(null);
 const [storesError, setStoresError] = useState("");
 const [filter, setFilter] = useState<RequestFilter>("pending");
 const [kind, setKind] = useState<RequestKind | "all">("all");
 const [query, setQuery] = useState("");
 const [decision, setDecision] = useState<DecisionFilter>("");
 const [scopeChoice, setScopeChoice] = useState<StoreScope | null>(storedScope);
 const [favorites, setFavorites] = useState<string[]>(storedFavorites);
 const [showDone, setShowDone] = useState(() => stored(keys.showDone) === "1");
 const [depth, setDepth] = useState(storedDepth);
 const [folded, setFolded] = useState<Set<string>>(() => new Set());
 const [selected, setSelected] = useState<Set<number>>(() => new Set());
 const [openID, setOpenID] = useState<number | null>(null);
 const [openReturn, setOpenReturn] = useState<string | null>(null);
 const [openDoc, setOpenDoc] = useState<string | null>(null);
 const [panel, setPanel] = useState<Panel | null>(null);
 const [rejecting, setRejecting] = useState(false);
 const [revokeAsk, setRevokeAsk] = useState(false);
 const [bulkBusy, setBulkBusy] = useState(false);
 const [busy, setBusy] = useState(0);
 const [toast, setToast] = useToast();
 const [now, setNow] = useState(() => new Date());
 const [version, setVersion] = useState(0);
 const reload = useCallback(() => setVersion(v => v + 1), []);
 const apply = useCallback((rows: GoodsRequest[]) => { setList(rows); onPending(rows.filter(r => r.status === "pending").length); }, [onPending]);
 // The finished ones of up to 90 days are asked when such a depth is chosen.
 const days = Math.max(30, depth);
 useEffect(() => {
  let alive = true;
  loadGoodsRequests(days).then(rows => { if (alive) { apply(rows); setError(""); setNow(new Date()); } }).catch((e: Error) => { if (alive) setError(e.message); });
  // The returns apart: the requests are shown without them when they fail.
  loadStoreReturns(days).then(rows => { if (alive) { setReturns(rows); setReturnsError(""); } }).catch((e: Error) => { if (alive) setReturnsError(e.message); });
  return () => { alive = false; };
 }, [version, apply, days]);
 useEffect(() => {
  let alive = true;
  loadRequestStores().then(v => { if (alive) { setStores(v); setStoresError(""); } }).catch((e: Error) => { if (alive) setStoresError(e.message); });
  return () => { alive = false; };
 }, []);
 // New requests come in on their own; the waiting times move.
 useEffect(() => { const t = setInterval(reload, REFRESH_MS); return () => clearInterval(t); }, [reload]);
 const replace = (v: GoodsRequest) => apply((list ?? []).map(r => r.id === v.id ? v : r));

 const all = useMemo(() => list ?? [], [list]);
 const rets = useMemo(() => returns ?? [], [returns]);
 const today = localToday(now);
 const fav = useMemo(() => new Set(favorites), [favorites]);
 const assigned = useMemo(() => new Map((stores?.stores ?? []).map(s => [s.id, s.merchandiser_id])), [stores]);
 const me = stores?.me ?? 0;
 const managers = stores?.managers ?? [];
 const managerName = (id: number | null | undefined) => id == null ? "" : managers.find(m => m.id === id)?.name ?? "";
 const hasMine = favorites.length > 0 || [...assigned.values()].some(v => v === me && me > 0);
 // «Мои» by default; a user with no stores of their own sees all of them until they choose.
 const scope: StoreScope = scopeChoice ?? (hasMine ? "my" : "all");
 const ctx = { assigned, me, favorites: fav };
 const docs = useMemo(() => documentsOf(all), [all]);

 const searching = query.trim() !== "";
 const depthIn = (r: GoodsRequest) => searching || withinDepth(r, depth, now);
 const depthOk = (r: GoodsRequest) => depthIn(r) && (!isFinished(r) || showDone || searching);
 const retDepthIn = (v: StoreReturn) => searching || returnWithinDepth(v, depth, now);
 const retDepthOk = (v: StoreReturn) => retDepthIn(v) && (isActiveReturn(v) || showDone || searching);
 const scoped = (store: string, k: StoreScope = scope) => inScope(store, k, ctx);
 const applyF = (r: GoodsRequest) => scoped(r.store_id) && (kind === "all" || r.kind === kind) && matchesSearch(r, query);
 const applyRet = (v: StoreReturn) => !decision && scoped(v.store_id) && (kind === "all" || kind === "return") && matchesReturnSearch(v, query);
 const pre = all.filter(r => applyF(r) && matchesDecision(r, decision) && depthOk(r));
 const inDepth = all.filter(r => applyF(r) && matchesDecision(r, decision) && depthIn(r));
 const hidden = filter === "done" || filter === "all" ? all.filter(r => applyF(r) && matchesDecision(r, decision) && !depthIn(r)).length + rets.filter(v => applyRet(v) && !retDepthIn(v)).length : 0;
 // The order: the pending ones oldest first, those approved automatically newest decision first, the others newest first.
 const rows = pre.filter(r => matchesFilter(r, filter)).sort(filter === "pending" ? (a, b) => a.created_at.localeCompare(b.created_at) || a.id - b.id
  : filter === "unchecked" ? (a, b) => b.status_at.localeCompare(a.status_at) || b.id - a.id : (a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id);
 const retRows = rets.filter(v => applyRet(v) && retDepthOk(v) && returnMatchesFilter(v, filter));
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
 const inScopeAll = all.filter(r => scoped(r.store_id));
 const pending = inScopeAll.filter(r => r.status === "pending"), late = pending.filter(r => isLate(r, now)), unchecked = inScopeAll.filter(isUnchecked);
 const approved = inScopeAll.filter(r => r.status === "approved"), ready = approved.filter(r => r.kind !== "markdown");
 const docsToday = [...docs.values()].filter(d => scoped(d.store_id) && sameDay(d.at, now)).length + rets.filter(v => scoped(v.store_id) && sameDay(v.date, now)).length;
 const open = openID === null ? null : all.find(r => r.id === openID) ?? null;
 const openRet = openReturn === null ? null : rets.find(v => v.id === openReturn) ?? null;
 const doc = openDoc === null ? null : docs.get(openDoc) ?? null;
 const filtered = kind !== "all" || query !== "" || decision !== "";
 const columns = 7;

 const choose = (next: Set<number>) => { setSelected(next); setRevokeAsk(false); };
 const setStatus = (k: RequestFilter) => { setFilter(k); if (k === "done" && !showDone) { setShowDone(true); keep(keys.showDone, "1"); } choose(new Set()); };
 const setScope = (k: StoreScope) => { setScopeChoice(k); keep(keys.scope, k); choose(new Set()); };
 const toggleFavorite = (id: string, name: string) => setFavorites(v => {
  const next = v.includes(id) ? v.filter(x => x !== id) : [...v, id]; keep(keys.favorites, JSON.stringify(next));
  setToast(next.includes(id) ? `${name} — в избранных` : `${name} убран из избранных`); return next;
 });
 const chooseDepth = (d: number) => { setDepth(d); keep(keys.depth, String(d)); setToast(`Завершённые: последние ${d} ${dayWord(d)}`); };
 const fold = (id: string) => setFolded(f => { const n = new Set(f); if (n.has(id)) n.delete(id); else n.add(id); return n; });
 const allFolded = groups.length > 0 && groups.every(g => folded.has(g.id));
 const toggleRows = (ids: number[], on: boolean) => { const n = new Set(selected); ids.forEach(id => on ? n.add(id) : n.delete(id)); choose(n); };

 async function check(r: GoodsRequest) {
  setBusy(r.id);
  try { replace(await checkGoodsRequest(r.id)); setToast(`№ ${r.id} отмечена проверенной`); } catch (e) { setToast((e as Error).message); reload(); } finally { setBusy(0); }
 }
 // The actions on many: one by one; what failed (decided by someone else meanwhile) is told and the list is reloaded.
 async function bulk(action: Bulk, message = "") {
  const targets = action === "approve" || action === "reject" ? chosen.filter(r => r.status === "pending") : action === "check" ? chosen.filter(isUnchecked) : chosen.filter(r => r.status === "approved");
  setBulkBusy(true);
  let done = 0, failed = "";
  for (const r of targets) {
   try {
    if (action === "approve") await approveGoodsRequest(r.id, r.kind === "markdown" ? defaultDiscount : null, approvalMessage(r.kind, ""));
    else if (action === "reject") await rejectGoodsRequest(r.id, message);
    else if (action === "check") await checkGoodsRequest(r.id);
    else await revokeGoodsRequest(r.id);
    done++;
   } catch (e) { failed ||= `№ ${r.id}: ${(e as Error).message}`; }
  }
  setBulkBusy(false); setRejecting(false); choose(new Set()); reload();
  const what = { approve: "Согласовано", reject: "Отклонено", check: "Отмечено проверенными", revoke: "Возвращено на согласование" }[action];
  setToast(failed ? `${what}: ${done} из ${targets.length}. ${failed}` : `${what}: ${countLabel(done)}`);
 }

 const tile = (k: RequestFilter | null, cls: string, label: string, value: number, note: string, onClick?: () => void) =>
  <button type="button" className={`eq-tile click ${cls}${k && filter === k ? " on" : ""}`} aria-pressed={k ? filter === k : undefined} onClick={onClick ?? (() => k && setStatus(k))}>
   <span className="l">{label}</span><span className="v">{value}</span><span className="s">{note}</span></button>;
 const scopeCount = (k: StoreScope) => all.filter(r => scoped(r.store_id, k) && matchesFilter(r, filter) && matchesDecision(r, decision) && depthOk(r)).length;
 const scopeChip = (k: StoreScope, label: ReactNode, title: string, cls = "") => <button key={k} type="button" className={`mr-fc${scope === k ? " on" : ""}${cls}`} aria-pressed={scope === k} title={title} onClick={() => setScope(k)}>{label}<span className="n">{scopeCount(k)}</span></button>;
 const unassigned = (stores?.stores ?? []).some(s => s.merchandiser_id === null);
 const typeBase = inScopeAll.filter(r => matchesFilter(r, filter) && matchesDecision(r, decision));
 return <div className="mr-page">
  <div className="eq-head"><div><h1>Заявки <Help>
   <p><b>Заявки магазинов на уценку, возврат и списание.</b> Одна форма на всё: нужный список выбирается фильтрами. По умолчанию — «На согласовании», сверху самые старые.</p>
   <ul>
    <li>Норматив ответа — {SLA_MINUTES / 60} часа, просроченные отмечены красным.</li>
    <li>Щелчок по строке — карточка: фото, комментарий магазина, решение, документ 1С и история.</li>
    <li>«Автосогласованы · не проверены» — уценки, которые никто не решил вовремя: RMS согласовала их сама. Отметьте «Проверено» или отмените — заявка вернётся на согласование.</li>
    <li>Заявки сгруппированы по магазинам, внутри — по типу (группу можно свернуть). Возвраты и списания, попавшие в документ 1С, собраны под этим документом — щелчок по нему открывает документ. Возвраты, оформленные в 1С без заявки, — там же, среди документов возвратов.</li>
    <li>Строка «Магазины» — чьи заявки показывать: мои (закреплённые за вами и избранные), только избранные, конкретного менеджера, незакреплённые или все. Чтобы добавить магазин в избранные, нажмите звёздочку ☆ рядом с его названием в таблице (или в «Настройки → Магазины и менеджеры»); закрепление за менеджером — там же, в настройках. Справа от статусов — «Показывать завершённые» (по умолчанию выключено) и за сколько дней (по умолчанию {defaultDepth}).</li>
    <li>Галочками выбираются заявки на согласовании и согласованные — под таблицей появляется панель действий (она прилипает к низу экрана): согласовать (уценка — со скидкой −{defaultDiscount}%), отклонить с одной причиной, отметить автосогласование проверенным, вернуть на согласование. Галочка в строке магазина выбирает все его заявки.</li>
    <li>Фильтр «Решение» — вручную или автоматически. Поиск — по товару, коду, магазину, номеру заявки и номеру документа 1С; он находит и завершённые.</li>
   </ul>
   <p className="mr-lg"><span className="eq-chip w">На согласовании</span> ждёт решения · <span className="eq-chip g">Согласована</span> уценка — магазин применяет скидку; возврат и списание ждут документа · <span className="eq-chip c">Отклонена</span> с причиной для магазина · <span className="eq-chip n">Завершена</span> уценку завершил магазин; по возврату или списанию сформирован документ · <AutoChip /> согласовано автоматически</p>
  </Help></h1><p>Уценки, возвраты и списания магазинов на согласование</p></div>
   <span className="sp" /><button type="button" className="eq-btn mr-ib" onClick={() => setPanel("rules")}><Icon name="gear" />Настройки</button></div>
  {error && <p role="alert" className="eq-error">{error}</p>}
  {returnsError && <p role="alert" className="eq-error">Возвраты не загрузились: {returnsError}</p>}
  {storesError && <p role="alert" className="eq-error">Закрепление магазинов не загрузилось: {storesError}</p>}
  <div className="eq-tiles">
   {tile("pending", late.length ? "c" : "", "Ждут решения", pending.length, late.length ? `просрочено ${late.length} (больше ${SLA_MINUTES / 60} ч)` : `все в нормативе ${SLA_MINUTES / 60} ч`)}
   {tile("unchecked", unchecked.length ? "w" : "", "Автосогласовано, не проверено", unchecked.length, "уценки без решения вовремя")}
   {tile("approved", "", "Согласованы", approved.length, `ждут документа: ${ready.length} на ${formatMoney(sumOf(ready))}`)}
   {tile(null, "", "Документы учётной системы", docsToday, "сформировано сегодня →", () => setPanel("docs"))}
  </div>
  <div className="eq-card">
   <div className="mr-bar"><div className="mr-fchips">{requestFilters.map(([k, label]) => <button key={k} type="button" className={`mr-fc${filter === k ? " on" : ""}`} aria-pressed={filter === k} onClick={() => setStatus(k)}>{label}<span className="n">{(k === "done" ? inDepth : pre).filter(r => matchesFilter(r, k)).length}</span></button>)}</div>
    <span className="sp" /><label className="mr-dts"><input type="checkbox" checked={showDone} onChange={e => { setShowDone(e.target.checked); keep(keys.showDone, e.target.checked ? "1" : "0"); if (!e.target.checked && filter === "done") setFilter("all"); choose(new Set()); }} />Показывать завершённые</label>
    <label className="mr-dts" title="Более старые завершённые находятся поиском">за <select className="eq-inp mr-sel" aria-label="Показывать завершённые за" disabled={!showDone} value={depth} onChange={e => chooseDepth(Number(e.target.value))}>{depths.map(d => <option key={d} value={d}>{d} {dayWord(d)}</option>)}</select></label></div>
   <div className="mr-bar mr-mgrb"><span className="mr-lab2">Магазины</span><div className="mr-fchips">
    {scopeChip("my", "Мои", "Закреплённые за вами и избранные")}{scopeChip("fav", "★ Избранные", "Только избранные магазины. Добавить магазин — звёздочка ☆ рядом с его названием в таблице или «Настройки → Магазины и менеджеры»")}<span className="mr-dv" />
    {managers.map(m => scopeChip(`m${m.id}`, `${m.name}${m.id === me ? " (вы)" : ""}`, `Магазины, закреплённые за ${m.name}`))}
    {unassigned && scopeChip("none", "Не закреплены", "Магазины без менеджера", scopeCount("none") ? " wn" : "")}<span className="mr-dv" />{scopeChip("all", "Все", "Все магазины")}</div></div>
   <div className="mr-bar">
    <div className="eq-seg" role="radiogroup" aria-label="Тип заявки">{(["all", ...requestKinds] as const).map(k => <button key={k} type="button" role="radio" aria-checked={kind === k} className={kind === k ? "on" : ""} onClick={() => setKind(k)}>{k === "all" ? "Все" : kindNames[k].many} <span className="num dim">{typeBase.filter(r => k === "all" || r.kind === k).length}</span></button>)}</div>
    <label className="mr-qin"><Icon name="search" /><input type="search" className="eq-inp" placeholder="Товар, магазин, № заявки или документа" aria-label="Поиск заявок" value={query} onChange={e => setQuery(e.target.value)} /></label>
    <select className="eq-inp mr-sel" aria-label="Решение" value={decision} onChange={e => setDecision(e.target.value as DecisionFilter)}><option value="">Любое решение</option><option value="manual">Вручную</option><option value="auto">Автоматически</option></select>
    {filtered && <button type="button" className="eq-btn ghost" onClick={() => { setKind("all"); setQuery(""); setDecision(""); }}>Сбросить</button>}
   </div>
   <div className="eq-tw"><table className="eq-t mr-t">
    <thead><tr><th className="ck"><input type="checkbox" aria-label="Выбрать все" checked={visible.some(isActionable) && visible.filter(isActionable).every(r => selected.has(r.id))}
     disabled={!visible.some(isActionable)} onChange={e => toggleRows(visible.filter(isActionable).map(r => r.id), e.target.checked)} /></th>
     <th><button type="button" className="mr-gall" title={allFolded ? "Развернуть все магазины" : "Свернуть до уровня магазинов"} aria-label={allFolded ? "Развернуть все магазины" : "Свернуть до уровня магазинов"}
      onClick={() => setFolded(allFolded ? new Set() : new Set(groups.map(g => g.id)))}><Icon name={allFolded ? "unfold" : "fold"} /></button>Заявка</th>
     <th>Товар</th><th title="Срок годности партии и сколько осталось">Годен до</th><th className="r">Сумма /<br />количество</th><th>Причина</th><th>Статус</th></tr></thead>
    <tbody>{groups.map(g => <Fragment key={g.id}>{storeGroup(g)}</Fragment>)}</tbody>
   </table>
   {list === null && !error ? <p role="status" className="eq-empty">Загрузка…</p> : list !== null && !groups.length && <div className="mr-empty"><b>{filtered || scope !== "all" && scopeCount("all") ? "Ничего не найдено" : filter === "pending" ? "Все заявки разобраны" : filter === "unchecked" ? "Всё проверено" : "Ничего не найдено"}</b>
    {filter === "pending" && !filtered ? "Новые заявки магазинов появятся здесь" : filter === "unchecked" && !filtered ? "Новые автоматические решения появятся здесь" : scope !== "all" && scopeCount("all") ? "Есть заявки других магазинов — выберите «Все» в строке «Магазины»" : "Измените фильтры"}</div>}
   {hidden > 0 && <p className="mr-hid">Завершённые старше {depth} {dayWord(depth)} скрыты: {hidden}. Глубина просмотра — в <button type="button" className="mr-link" onClick={() => setPanel("rules")}>настройках</button>. Поиск по номеру заявки или документа находит и старые заявки.</p>}
   </div>
   {chosen.length > 0 && <SelBar rows={chosen} busy={bulkBusy} revokeAsk={revokeAsk} onClear={() => choose(new Set())} onAskRevoke={setRevokeAsk} onBulk={a => a === "reject" ? setRejecting(true) : void bulk(a)} />}
  </div>
  {panel === "docs" ? <DocsPanel requests={inScopeAll} docs={[...docs.values()].filter(d => scoped(d.store_id))} returns={rets.filter(v => scoped(v.store_id))} now={now} onClose={() => setPanel(null)}
   onRequest={r => { setPanel(null); setOpenID(r.id); }} onDoc={d => setOpenDoc(d.key)} onReturn={v => { setPanel(null); setOpenReturn(v.id); }} />
   : panel && <SettingsPanel tab={panel} onTab={setPanel} depth={depth} onDepth={chooseDepth} stores={stores} requests={all} favorites={fav} onFavorite={toggleFavorite} onClose={() => setPanel(null)}
    onAssign={async (store, manager) => {
     try { await setStoreMerchandiser(store.id, manager); setStores(v => v && { ...v, stores: v.stores.map(s => s.id === store.id ? { ...s, merchandiser_id: manager } : s) }); setToast(manager ? `${store.name} закреплён за ${managerName(manager)}` : `${store.name}: менеджер не закреплён`); }
     catch (e) { setToast((e as Error).message); }
    }} />}
  {openRet && <ReturnDrawer key={openRet.id} r={openRet} now={now} onClose={() => setOpenReturn(null)} />}
  {open && <RequestDrawer key={open.id} r={open} doc={(() => { const d = requestDocument(open); return d ? docs.get(d.key) ?? null : null; })()} now={now} today={today} onClose={() => setOpenID(null)}
   onChanged={v => { replace(v); setOpenID(null); }} onReopened={replace} onToast={setToast} onConflict={reload} onCheck={() => void check(open)} checking={busy === open.id} onOpenDoc={d => setOpenDoc(d.key)} />}
  {doc && <DocDialog d={doc} now={now} onClose={() => setOpenDoc(null)} onOpen={r => { setOpenDoc(null); setOpenID(r.id); }} />}
  {rejecting && <RejectDialog count={chosen.filter(r => r.status === "pending").length} busy={bulkBusy} onClose={() => setRejecting(false)} onReject={m => void bulk("reject", m)} />}
  {toast && <div className="eq-toast" role="status">{toast}</div>}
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
     <button type="button" className={`mr-starb sm${fav.has(g.id) ? " on" : ""}`} aria-pressed={fav.has(g.id)} aria-label={`${fav.has(g.id) ? "Убрать из избранных" : "Добавить в избранные"}: ${g.name}`} title={fav.has(g.id) ? "Убрать из избранных" : "Добавить в избранные"} onClick={() => toggleFavorite(g.id, g.name)}><Icon name="star" /></button>
     <span className="mr-gm">{m === null ? "не закреплён" : m === me ? "мой" : managerName(m)}</span>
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
    <tr className="mr-grd" tabIndex={0} title="Открыть документ" onClick={() => setOpenDoc(key)} onKeyDown={e => { if (e.key === "Enter") setOpenDoc(key); }}>
     <td colSpan={columns}><Icon name="doc" /><span>{d.kind === "return" ? "Возврат товаров поставщику" : "Акт списания товаров"}</span><b className="num">{docNumber(d)}</b><span className="dim">от {dateLabel(d.at)}</span>
      <span className="dim">· {countLabel(here.length)} здесь, всего в документе {d.requests.length}</span><DocChip d={d} /></td></tr>
    {here.map(r => <Fragment key={r.id}>{row(r, 2)}</Fragment>)}</Fragment>; })}
   {own.map(v => <tr key={v.id} className={`mr-grd${openReturn === v.id ? " cur" : ""}`} tabIndex={0} title="Открыть возврат" onClick={() => setOpenReturn(v.id)} onKeyDown={e => { if (e.key === "Enter") setOpenReturn(v.id); }}>
    <td colSpan={columns}><Icon name="doc" /><span>Возврат товаров поставщику</span><b className="num">{v.number || "без номера 1С"}</b><span className="dim">от {dateLabel(v.date)} · без заявки · {v.lines} {plural(v.lines, "строка", "строки", "строк")}{v.product ? ` · ${displayName(v.product)}` : ""}</span>
     <ReturnStatusChip status={v.status} />{(v.queue === "failed" || (v.queue !== "done" && v.error)) && <span className="eq-chip c" title={v.error}>ошибка отправки в 1С</span>}</td></tr>)}
  </>;
 }
 function row(r: GoodsRequest, level: 1 | 2) {
  const left = daysBetween(today, r.expires), act = isActionable(r);
  return <tr className={`row mr-rw l${level}${openID === r.id ? " selrow" : ""}`} tabIndex={0} onClick={() => setOpenID(r.id)} onKeyDown={e => { if (e.key === "Enter") setOpenID(r.id); }}>
   <td className="ck" onClick={e => e.stopPropagation()}>{act && <input type="checkbox" aria-label={`Выбрать заявку ${r.id}`} checked={selected.has(r.id)} onChange={e => toggleRows([r.id], e.target.checked)} />}</td>
   <td className="nm mr-id"><KindDot kind={r.kind} />№ <span className="num">{r.id}</span></td>
   <td className="nm mr-wrap">{displayName(r.name)}<small className="num">{r.code}</small></td>
   <td className="nm"><span className="num">{formatDate(r.expires, true)}</span><small className={left <= 3 ? "crit" : left <= 7 ? "warn" : ""}>{left < 0 ? "срок истёк" : left === 0 ? "сегодня" : `${left} дн.`}</small></td>
   <td className="nm r"><span className="num">{sumLabel(r)}</span><small className="num">{formatQuantity(r.quantity, r.is_weight)}</small></td>
   <td className="nm mr-why">{r.reason || <span className="dim">—</span>}<small>{r.photos.length ? <span className="mr-phc" title={`Фото: ${r.photos.length}`}><Icon name="cam" />{r.photos.length}</span> : <span className="mr-phc none" title="Без фото"><Icon name="cam" />нет</span>}</small></td>
   <td className="nm mr-stc"><StatusChip r={r} />{r.status === "pending" ? <><small>поступила <span className="num" title={whenLabel(r.created_at, now)}>{shortWhen(r.created_at, now)}</span></small>
    <small className={isLate(r, now) ? "crit" : ""}>{isLate(r, now) ? "просрочено, " : ""}ждёт {ageLabel(minutesSince(r.created_at, now))}</small></> : statusNote(r)}
    {isUnchecked(r) && filter === "unchecked" && <button type="button" className="eq-btn sm mr-chk" disabled={busy === r.id} onClick={e => { e.stopPropagation(); void check(r); }}>Проверено</button>}</td>
  </tr>;
 }
 function statusNote(r: GoodsRequest) {
  const who = r.status === "approved" && !r.status_by ? r.checked_at ? "проверено" : "не проверено" : r.status_by;
  if (r.status === "approved") return <small className={isUnchecked(r) ? "warn" : ""}>{[discountLabel(r), who, r.kind !== "markdown" ? "ждёт документа" : ""].filter(Boolean).join(" · ")}</small>;
  if (r.status === "rejected") return <small>{r.status_by}</small>;
  if (r.status === "cancelled") return <small>{whenLabel(r.status_at, now)}</small>;
  const d = requestDocument(r);
  return <small>{d ? d.number ? `док. ${d.number}` : "отправлено в 1С, номера ещё нет" : r.kind === "markdown" ? [discountLabel(r), "магазином"].filter(Boolean).join(" · ") : r.document ? `док. ${r.document}` : ""}</small>;
 }
}

// The actions on the requests chosen: only those that fit, with the number of the requests they touch.
function SelBar({ rows, busy, revokeAsk, onClear, onAskRevoke, onBulk }: { rows: GoodsRequest[]; busy: boolean; revokeAsk: boolean; onClear: () => void; onAskRevoke: (v: boolean) => void; onBulk: (a: Bulk) => void }) {
 const pending = rows.filter(r => r.status === "pending"), unchecked = rows.filter(isUnchecked), approved = rows.filter(r => r.status === "approved");
 const allAuto = approved.length > 0 && approved.every(r => !r.status_by);
 const n = (x: number) => <span className="num mr-sn">{x}</span>;
 return <div className="mr-selbar" role="toolbar" aria-label="Действия с выбранными">
  {revokeAsk ? <><span>{allAuto ? "Отменить автосогласование" : "Вернуть на согласование"} {countLabel(approved.length)}? Магазины увидят, что заявки снова ждут решения{approved.some(r => r.kind === "markdown") ? ", скидка снимется" : ""}.</span><span className="sp" />
   <button type="button" className="eq-btn" disabled={busy} onClick={() => onAskRevoke(false)}>Не отменять</button><button type="button" className="eq-btn bad" disabled={busy} onClick={() => onBulk("revoke")}><Icon name="undo" className="mr-bi" />{allAuto ? "Отменить" : "Вернуть"} {n(approved.length)}</button></>
  : <><span>Выбрано <b className="num">{rows.length}</b> · на {formatMoney(sumOf(rows))}{pending.some(r => r.kind === "markdown") ? ` · уценка −${defaultDiscount}%` : ""}</span><span className="sp" />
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

// «Настройки»: «Общие» — the days of the finished ones and the automatic approval; «Магазины и менеджеры» — the
// assignment of the stores (shared) and the favourite ones (personal).
function SettingsPanel({ tab, onTab, depth, onDepth, stores, requests, favorites, onFavorite, onAssign, onClose }: {
 tab: "rules" | "stores"; onTab: (t: Panel) => void; depth: number; onDepth: (d: number) => void; stores: RequestStores | null; requests: GoodsRequest[]; favorites: ReadonlySet<string>;
 onFavorite: (id: string, name: string) => void; onAssign: (store: RequestStores["stores"][number], manager: number | null) => Promise<void>; onClose: () => void;
}) {
 const [who, setWho] = useState<string>("all");
 const [q, setQ] = useState("");
 const [saving, setSaving] = useState("");
 const list = stores?.stores ?? [], managers = stores?.managers ?? [], me = stores?.me ?? 0;
 const of = (k: string) => list.filter(s => k === "all" || (k === "fav" ? favorites.has(s.id) : k === "none" ? s.merchandiser_id === null : s.merchandiser_id === Number(k.slice(1))));
 const chip = (k: string, label: string, cls = "") => <button key={k} type="button" className={`mr-fc${who === k ? " on" : ""}${cls}`} aria-pressed={who === k} onClick={() => setWho(k)}>{label}<span className="n">{of(k).length}</span></button>;
 const needle = q.trim().toLowerCase();
 const shown = of(who).filter(s => !needle || `${s.name} ${s.code}`.toLowerCase().includes(needle));
 const waiting = (id: string) => requests.filter(r => r.store_id === id && r.status === "pending").length;
 const mine = list.filter(s => s.merchandiser_id === me && me > 0).length;
 return <Drawer label="Настройки" onClose={onClose} footer={<button type="button" className="eq-btn" onClick={onClose}>Закрыть</button>}
  title={<>Настройки <Help>{tab === "rules" ? <><p><b>Глубина просмотра</b> — за сколько дней показывать завершённые заявки. Остальные статусы показываются всегда.</p><p><b>Автосогласование</b> — уценку, которую никто не решил вовремя, RMS согласует сама; такие заявки попадают в «Автосогласованы · не проверены».</p></>
   : <><p>Каждый магазин закрепляется за менеджером отдела — он разбирает заявки этого магазина. Закрепление общее для всех пользователей АРМ.</p><ul><li><b>Менеджер</b> — выберите в списке; магазин без менеджера подсвечен.</li><li><b>Звезда</b> — ваши избранные: магазины, которые вы смотрите вместе со своими, например на время отпуска коллеги. Список избранных личный, другим не виден.</li><li>В заявках «Мои» — закреплённые за вами и избранные, «Все» — заявки всех магазинов.</li></ul></>}</Help></>}
  head={<div className="eq-seg" role="tablist" aria-label="Раздел настроек"><button type="button" role="tab" aria-selected={tab === "rules"} className={tab === "rules" ? "on" : ""} onClick={() => onTab("rules")}>Общие</button><button type="button" role="tab" aria-selected={tab === "stores"} className={tab === "stores" ? "on" : ""} onClick={() => onTab("stores")}>Магазины и менеджеры</button></div>}>
  {tab === "rules" ? <div className="mr-body">
   <Sec title="Просмотр"><div className="mr-dec box"><div className="mr-row"><span className="mr-lab">Завершённые заявки показывать за последние</span>
    <div className="eq-seg" role="radiogroup" aria-label="Глубина просмотра завершённых">{depths.map(d => <button key={d} type="button" role="radio" aria-checked={depth === d} className={depth === d ? "on" : ""} onClick={() => onDepth(d)}>{d} {dayWord(d)}</button>)}</div></div>
    <span className="mr-note">Более старые завершённые заявки не показываются в списке, но находятся поиском по номеру заявки или документа.</span></div></Sec>
   <Sec title="Автосогласование"><div className="mr-dec box"><span>Уценку, которую никто не решил вовремя, RMS согласует автоматически: она попадает в «Автосогласованы · не проверены» — отметьте «Проверено» или отмените автосогласование. Возвраты и списания автоматически не согласуются.</span>
    <div className="mr-row"><span>Сроки годности товаров и правила групп — в разделе «Сроки годности».</span><span className="sp" /><a className="eq-btn pri" href="?section=shelf-life">Открыть «Сроки годности»</a></div></div></Sec>
  </div> : <div className="mr-body">
   <Sec title="Закрепление магазинов">
    <div className="mr-fchips">{chip("all", "Все")}{managers.map(m => chip(`m${m.id}`, `${m.name}${m.id === me ? " (вы)" : ""}`))}{chip("none", "Не закреплены", of("none").length ? " wn" : "")}{chip("fav", "★ Избранные")}</div>
    <input type="search" className="eq-inp" placeholder="Найти магазин: название или код" aria-label="Найти магазин" value={q} onChange={e => setQ(e.target.value)} />
    {!stores ? <p role="status" className="dim small">Загрузка…</p> : <div className="eq-tw mr-stt"><table className="eq-t mr-t"><thead><tr><th className="ck" title="Избранные"><Icon name="star" className="mr-sti" /></th><th>Магазин</th><th>Менеджер</th><th className="r">Ждут решения</th></tr></thead>
     <tbody>{shown.length ? shown.map(s => { const f = favorites.has(s.id), w = waiting(s.id); return <tr key={s.id} className={s.merchandiser_id === me ? "mine" : ""}>
      <td className="ck"><button type="button" className={`mr-starb${f ? " on" : ""}`} aria-pressed={f} aria-label={`${f ? "Убрать из избранных" : "Добавить в избранные"}: ${s.name}`} title={f ? "В избранном" : "Добавить в избранные"} onClick={() => onFavorite(s.id, s.name)}><Icon name="star" /></button></td>
      <td className="nm"><b>{s.name}</b><small>{s.code}{s.merchandiser_id === me && me > 0 ? " · мой" : ""}</small></td>
      <td><select className={`eq-inp mr-sel${s.merchandiser_id === null ? " warnb" : ""}`} aria-label={`Менеджер магазина ${s.name}`} disabled={saving === s.id} value={s.merchandiser_id ?? ""}
       onChange={async e => { setSaving(s.id); await onAssign(s, e.target.value ? Number(e.target.value) : null); setSaving(""); }}>
       <option value="">— не закреплён</option>{managers.map(m => <option key={m.id} value={m.id}>{m.name}{m.id === me ? " (вы)" : ""}</option>)}</select></td>
      <td className="r num">{w || <span className="dim">—</span>}</td></tr>; }) : <tr><td colSpan={4} className="dim">Магазинов нет</td></tr>}</tbody></table></div>}
    <span className="mr-note">За вами — {mine} {plural(mine, "магазин", "магазина", "магазинов")}, в избранном — {favorites.size}. В заявках «Мои» — закреплённые за вами и избранные. Менеджеры — пользователи, которым выдан «АРМ товароведа».</span>
   </Sec>
  </div>}
 </Drawer>;
}

// «Документы учётной системы»: the approved returns and write-offs waiting for their document and the documents formed.
function DocsPanel({ requests, docs, returns, now, onClose, onRequest, onDoc, onReturn }: {
 requests: GoodsRequest[]; docs: Doc[]; returns: StoreReturn[]; now: Date; onClose: () => void; onRequest: (r: GoodsRequest) => void; onDoc: (d: Doc) => void; onReturn: (v: StoreReturn) => void;
}) {
 const ready = requests.filter(r => r.status === "approved" && r.kind !== "markdown").sort((a, b) => a.status_at.localeCompare(b.status_at));
 const cards: { at: string; d?: Doc; v?: StoreReturn }[] = [...docs.map(d => ({ at: d.at, d })), ...returns.map(v => ({ at: v.date, v }))].sort((a, b) => b.at.localeCompare(a.at));
 const when = (v: string) => whenLabel(v, now);
 return <Drawer label="Документы учётной системы" onClose={onClose} footer={<button type="button" className="eq-btn" onClick={onClose}>Закрыть</button>}
  title={<>Документы учётной системы <Help><p>Документы на возврат и списание оформляются в 1С по согласованным здесь заявкам: возврат магазин отправляет в 1С кнопкой «Вернуть товар», списание проводит кнопкой «Списать товар» и указывает реквизит документа. Когда документ оформлен, его номер приходит в заявки и они становятся «Завершена». Здесь документы только просматриваются.</p></Help></>}>
  <div className="mr-body">
   <Sec title={`Ждут документа · ${countLabel(ready.length)}`}>{ready.length ? <div className="eq-tw"><table className="eq-t mr-t"><thead><tr><th>Заявка</th><th>Магазин</th><th>Товар</th><th className="r">Сумма</th><th>Согласовано</th></tr></thead>
    <tbody>{ready.map(r => <tr key={r.id} className="row" tabIndex={0} onClick={() => onRequest(r)} onKeyDown={e => { if (e.key === "Enter") onRequest(r); }}>
     <td className="nm"><KindBadge kind={r.kind} /><small>№ <span className="num">{r.id}</span></small></td><td className="nm mr-wrap">{storeLabel(r)}</td><td className="nm mr-wrap">{displayName(r.name)}</td>
     <td className="r num">{sumLabel(r)}</td><td className="nm"><span className="num">{when(r.status_at)}</span><small>{r.status_by || "авто"}</small></td></tr>)}</tbody></table></div>
    : <span className="mr-note">Все согласованные возвраты и списания уже в документах.</span>}</Sec>
   <Sec title="Сформированные документы">{cards.length ? <div className="mr-docs">{cards.map(c => { const { d, v } = c; return d ? <DocCard key={d.key} d={d} when={when} onOpen={() => onDoc(d)} /> : v && <ReturnCard key={v.id} v={v} when={when} onOpen={() => onReturn(v)} />; })}</div>
    : <span className="mr-note">Документов пока нет.</span>}</Sec>
  </div>
 </Drawer>;
}
