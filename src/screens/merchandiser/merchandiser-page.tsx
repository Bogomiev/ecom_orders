"use client";

import { Fragment, useCallback, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { approveGoodsRequest, checkGoodsRequest, loadGoodsRequests, loadStoreReturn, loadStoreReturns, rejectGoodsRequest, revokeGoodsRequest } from "@/entities/goods-request/api";
import {
 ageLabel, approvalMessage, decisionError, defaultDiscount, discounts, isAuto, isLate, isUnchecked, kindNames, matchesFilter, matchesSearch, maxMessage,
 isActiveReturn, matchesReturnSearch, minutesSince, queueNames, queueTone, quickReasons, requestFilters, returnFailed, returnMatchesFilter, returnStatusNames, revokeWarning,
 requestKinds, requestSum, sortRequests, SLA_MINUTES, whenLabel,
 type GoodsRequest, type RequestFilter, type RequestKind, type StoreReturn,
} from "@/entities/goods-request/model";
import { daysBetween, discountedPrice, displayName, documentLabel, formatDate, kindStatusLabel, formatMoney, formatPrice, formatQuantity, localToday, plural, shortMark } from "@/entities/markdown/model";
import { PhotoStrip } from "@/widgets/markdown/ui/markdown-ui";
import { useSearchParams } from "next/navigation";
import { ManagerShell } from "../admin/manager-shell";
import { ShelfLifePage } from "./shelf-life-page";
import { Drawer } from "../equipment/drawer";
import { Help } from "../equipment/equipment-ui";
import "./merchandiser.css";

// «АРМ товароведа» (from the «Уценки, возвраты, списания» prototype): the block «Заявки» — the requests of the stores
// for a markdown, a return or a write-off. The office approves a request (a markdown — with a discount) or rejects it
// with a reason the store sees; the markdowns nobody decided in time are approved by RMS automatically and are checked
// here once. The returns of the stores to the suppliers are among the requests too: the store sends them itself, RMS
// keeps them and sends them to 1C — the office only sees them (read only). For the roles given the application and the
// admins (RMS checks it too).
export function MerchandiserPage() {
 const [pending, setPending] = useState<number>();
 const shelfLife = useSearchParams().get("section") === "shelf-life";
 return <ManagerShell active={shelfLife ? "shelfLife" : "requests"} title="АРМ товароведа" counts={pending === undefined ? {} : { requests: pending }}>{() => shelfLife ? <ShelfLifePage /> : <Requests onPending={setPending} />}</ManagerShell>;
}

const REFRESH_MS = 60_000;
function useToast() {
 const [toast, setToast] = useState("");
 useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 2600); return () => clearTimeout(t); }, [toast]);
 return [toast, setToast] as const;
}
const KindBadge = ({ kind }: { kind: RequestKind }) => <span className="mr-kind" style={{ "--c": kindNames[kind].color } as CSSProperties}><i />{kindNames[kind].one}</span>;
function StatusChip({ r }: { r: GoodsRequest }) {
 const chip = r.status === "pending" ? <span className="eq-chip w">На согласовании</span> : r.status === "approved" ? <span className="eq-chip g">Согласована</span>
  : r.status === "rejected" ? <span className="eq-chip c">Отклонена</span> : r.status === "cancelled" ? <span className="eq-chip" title="Магазин отменил отправку на согласование">Отозвана магазином</span> : <span className="eq-chip">{kindStatusLabel("done", r.kind)}</span>;
 return <span className="mr-st">{chip}{isAuto(r) && <span className="eq-chip a" title="Никто не решил вовремя — RMS согласовала автоматически">авто</span>}{r.status === "pending" && r.manual && <span className="eq-chip" title={r.kind === "markdown" ? "Согласование отменено — автосогласования не будет" : "Согласование отменено"}>отменено согласование</span>}</span>;
}
const discountLabel = (r: GoodsRequest) => r.kind === "markdown" && r.discount !== null ? `−${r.discount}%` : "";
// Under the status: who decided (or «авто» with the check), the discount.
function statusNote(r: GoodsRequest, now: Date) {
 if (r.status === "pending") return isLate(r, now) ? <small className="crit">ждёт {ageLabel(minutesSince(r.created_at, now))}</small> : null;
 const who = r.status === "approved" && !r.status_by ? r.checked_at ? `проверено · ${r.checked_by}` : "не проверено" : r.status_by;
 const doc = r.status === "done" && r.kind !== "markdown" && r.document ? `док. ${r.document}` : "";
 return <small className={r.status === "approved" && isUnchecked(r) ? "warn" : ""}>{[discountLabel(r), doc, who].filter(Boolean).join(" · ")}</small>;
}
function LeftDays({ r, today }: { r: GoodsRequest; today: string }) {
 const d = daysBetween(today, r.expires);
 return <small className={d <= 3 ? "crit" : d <= 7 ? "warn" : ""}>{d < 0 ? "срок истёк" : d === 0 ? "истекает сегодня" : `осталось ${d} ${plural(d, "день", "дня", "дней")}`}</small>;
}
const sumLabel = (r: GoodsRequest) => { const s = requestSum(r); return s === null ? "нет цены" : formatMoney(s); };

// A row of the list: a request of the store or a return (sorted by at).
type ListRow = { at: string; r?: GoodsRequest; v?: StoreReturn };
// A store of the list: the name first, the code after it.
const storeLabel = (v: { store_code: string; store_name: string }) => `${v.store_name} ${v.store_code}`.trim();

// The favourite stores and the grouping by store are kept by the browser.
const favoritesKey = "merchandiser-favorite-stores", groupKey = "merchandiser-group-stores";
function stored(key: string) { if (typeof window === "undefined") return null; try { return localStorage.getItem(key); } catch { return null; } }
function keep(key: string, value: string) { try { localStorage.setItem(key, value); } catch { /* the browser keeps nothing */ } }
function storedFavorites(): string[] { try { const v: unknown = JSON.parse(stored(favoritesKey) ?? "[]"); return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []; } catch { return []; } }

function Star({ on, name, onClick }: { on: boolean; name: string; onClick: () => void }) {
 return <button type="button" className={`mr-star${on ? " on" : ""}`} aria-pressed={on} title={on ? "Убрать из избранных" : "В избранные"} aria-label={`${on ? "Убрать из избранных" : "В избранные"}: ${name}`}
  onClick={e => { e.stopPropagation(); onClick(); }}>{on ? "★" : "☆"}</button>;
}

function Requests({ onPending }: { onPending: (n: number) => void }) {
 const [list, setList] = useState<GoodsRequest[] | null>(null);
 const [error, setError] = useState("");
 const [filter, setFilter] = useState<RequestFilter>("pending");
 const [kind, setKind] = useState<RequestKind | "all">("all");
 const [store, setStore] = useState("");
 const [query, setQuery] = useState("");
 const [openID, setOpenID] = useState<number | null>(null);
 const [returns, setReturns] = useState<StoreReturn[] | null>(null);
 const [returnsError, setReturnsError] = useState("");
 const [openReturn, setOpenReturn] = useState<string | null>(null);
 const [busy, setBusy] = useState(0);
 const [toast, setToast] = useToast();
 const [now, setNow] = useState(() => new Date());
 const [version, setVersion] = useState(0);
 const [favorites, setFavorites] = useState<string[]>(storedFavorites);
 const [onlyFavorites, setOnlyFavorites] = useState(() => stored(favoritesKey + "-only") === "1");
 const [grouped, setGrouped] = useState(() => stored(groupKey) !== "0");
 const [folded, setFolded] = useState<Set<string>>(() => new Set());
 const reload = useCallback(() => setVersion(v => v + 1), []);
 const apply = useCallback((rows: GoodsRequest[]) => { setList(rows); onPending(rows.filter(r => r.status === "pending").length); }, [onPending]);
 useEffect(() => {
  let alive = true;
  loadGoodsRequests().then(rows => { if (alive) { apply(rows); setError(""); setNow(new Date()); } }).catch((e: Error) => { if (alive) setError(e.message); });
  // The returns apart: the requests are shown without them when they fail.
  loadStoreReturns().then(rows => { if (alive) { setReturns(rows); setReturnsError(""); } }).catch((e: Error) => { if (alive) setReturnsError(e.message); });
  return () => { alive = false; };
 }, [version, apply]);
 // New requests come in on their own; the waiting times move.
 useEffect(() => { const t = setInterval(reload, REFRESH_MS); return () => clearInterval(t); }, [reload]);
 const replace = (v: GoodsRequest) => apply((list ?? []).map(r => r.id === v.id ? v : r));

 const all = useMemo(() => list ?? [], [list]);
 const rets = useMemo(() => returns ?? [], [returns]);
 const today = localToday(now);
 const fav = useMemo(() => new Set(favorites), [favorites]);
 // The stores of the list: the favourite ones first, then by name.
 const stores = useMemo(() => [...new Map([...all, ...rets].map(r => [r.store_id, storeLabel(r)])).entries()]
  .sort((a, b) => Number(fav.has(b[0])) - Number(fav.has(a[0])) || a[1].localeCompare(b[1], "ru")), [all, rets, fav]);
 const toggleFavorite = (id: string) => setFavorites(list => { const next = list.includes(id) ? list.filter(v => v !== id) : [...list, id]; keep(favoritesKey, JSON.stringify(next)); return next; });
 const showFavorites = (v: boolean) => { setOnlyFavorites(v); keep(favoritesKey + "-only", v ? "1" : "0"); };
 const group = (v: boolean) => { setGrouped(v); keep(groupKey, v ? "1" : "0"); };
 const byFavorites = onlyFavorites && favorites.length > 0;
 const inStore = (id: string) => (!store || id === store) && (!byFavorites || fav.has(id));
 // The completed requests (approved and finished, the returns completed in 1C) pile up: they are listed by a search only.
 const searching = query.trim() !== "";
 // The filters but the status: the counts of the status chips; then the status. The returns go with the requests.
 const base = all.filter(r => (kind === "all" || r.kind === kind) && inStore(r.store_id) && matchesSearch(r, query));
 const retBase = rets.filter(v => (kind === "all" || kind === "return") && inStore(v.store_id) && matchesReturnSearch(v, query));
 const kindBase = all.filter(r => matchesFilter(r, filter) && inStore(r.store_id) && matchesSearch(r, query));
 const retKindBase = rets.filter(v => returnMatchesFilter(v, filter) && inStore(v.store_id) && matchesReturnSearch(v, query));
 const listedRequests = base.filter(r => matchesFilter(r, filter)), listedReturns = retBase.filter(v => returnMatchesFilter(v, filter));
 const hiddenDone = searching ? 0 : listedRequests.filter(r => r.status === "done").length + listedReturns.filter(v => v.status === "COMPLETED").length;
 // The order: the pending ones oldest first, the others newest first (a return by its date).
 const rows: ListRow[] = [...sortRequests(listedRequests.filter(r => searching || r.status !== "done"), filter).map(r => ({ at: filter === "pending" ? r.created_at : r.status_at, r })),
  ...listedReturns.filter(v => searching || v.status !== "COMPLETED").map(v => ({ at: v.date, v }))].sort((a, b) => filter === "pending" ? a.at.localeCompare(b.at) : b.at.localeCompare(a.at));
 // By store: the favourite stores first, then by name; in a store the order of the list.
 const groups = (() => {
  if (!grouped) return null;
  const m = new Map<string, { id: string; name: string; code: string; rows: ListRow[] }>();
  for (const row of rows) {
   const x = row.r ?? row.v!;
   let g = m.get(x.store_id);
   if (!g) { g = { id: x.store_id, name: x.store_name, code: x.store_code, rows: [] }; m.set(x.store_id, g); }
   g.rows.push(row);
  }
  return [...m.values()].sort((a, b) => Number(fav.has(b.id)) - Number(fav.has(a.id)) || a.name.localeCompare(b.name, "ru"));
 })();
 const activeReturns = rets.filter(isActiveReturn).length;
 const pending = all.filter(r => r.status === "pending"), late = pending.filter(r => isLate(r, now)), unchecked = all.filter(isUnchecked);
 const approved = all.filter(r => r.status === "approved");
 const open = openID === null ? null : all.find(r => r.id === openID) ?? null;
 const openRet = openReturn === null ? null : rets.find(v => v.id === openReturn) ?? null;
 const filtered = kind !== "all" || store !== "" || query !== "" || byFavorites;
 const columns = 7 - (grouped ? 1 : 0) + (filter !== "pending" ? 1 : 0);

 async function check(r: GoodsRequest) {
  setBusy(r.id);
  try { replace(await checkGoodsRequest(r.id)); setToast(`№ ${r.id} отмечена проверенной`); } catch (e) { setToast((e as Error).message); reload(); } finally { setBusy(0); }
 }
 const tile = (key: RequestFilter, cls: string, label: string, value: number, note: string) => <button type="button" className={`eq-tile click ${cls}${filter === key ? " on" : ""}`} aria-pressed={filter === key} onClick={() => setFilter(key)}>
  <span className="l">{label}</span><span className="v">{value}</span><span className="s">{note}</span></button>;
 const ctl = filter === "unchecked";
 return <div className="mr-page">
  <div className="eq-head"><div><h1>Заявки <Help>
   <p><b>Заявки магазинов на уценку, возврат и списание.</b> По умолчанию — «На согласовании», сверху самые старые.</p>
   <p>Норматив ответа — {SLA_MINUTES / 60} часа, просроченные отмечены красным. Щелчок по строке — карточка заявки: фото, комментарий магазина, решение.</p>
   <p>Уценку согласуют со скидкой — магазин увидит её и новую цену. Отказ — всегда с причиной, её увидит магазин.</p>
   <p>Уценку, которую никто не решил вовремя, RMS согласует автоматически: она попадает в «Автосогласованы · не проверены» — отметьте «Проверено».</p>
   <p>Согласование — и автоматическое, и ручное — можно отменить в карточке заявки, пока магазин её не завершил: заявка вернётся в «На согласовании» без скидки и будет ждать решения — уценка автоматически больше не согласуется.</p>
   <p>Магазин может отозвать заявку, пока по ней нет решения, — она уходит в «Отозваны магазином», решать её не нужно.</p>
   <p>Маркированный товар магазин сканирует по кодам маркировки — по одному на единицу; коды видны в карточке заявки.</p>
   <p>Возврат и списание согласуются так же, как уценка, только без скидки. Согласованные возвраты магазин отправляет в 1С кнопкой «Вернуть товар» — номер документа 1С появится в заявке; согласованные списания магазин списывает кнопкой «Списать товар» и указывает реквизит документа.</p>
   <p>Возвраты из 1С, оформленные без согласования, тоже видны здесь: незавершённые — в «На согласовании», завершённые — в «Завершены», отменённые — в «Отозваны магазином».</p>
   <p>Завершённые заявки (уценка проведена, возврат отправлен, товар списан) копятся быстро, поэтому в списке их нет — они находятся поиском: по товару, коду, магазину или номеру.</p>
   <p>Список сгруппирован по магазинам (отключается флажком «По магазинам»), группу можно свернуть. Звёздочка у магазина добавляет его в избранные: такие магазины идут первыми, а кнопка «★ Избранные» оставляет только их. Избранные и группировка запоминаются в этом браузере.</p>
   <p>Здесь видны активные заявки и решённые за последние 30 дней.</p>
  </Help></h1><p>Уценки, возвраты и списания магазинов на согласование</p></div>
   <span className="sp" /><button type="button" className="eq-btn" onClick={reload}>Обновить</button></div>
  {error && <p role="alert" className="eq-error">{error}</p>}
  {returnsError && <p role="alert" className="eq-error">Возвраты не загрузились: {returnsError}</p>}
  <div className="eq-tiles">
   {tile("pending", late.length ? "c" : "", "Ждут решения", pending.length, `${late.length ? `просрочено ${late.length} (больше ${SLA_MINUTES / 60} ч)` : `все в нормативе ${SLA_MINUTES / 60} ч`}${activeReturns ? ` · и возвратов в 1С: ${activeReturns}` : ""}`)}
   {tile("unchecked", unchecked.length ? "w" : "", "Автосогласовано, не проверено", unchecked.length, "уценки без решения вовремя")}
   {tile("approved", "", "Согласованы", approved.length, `уценок ${approved.filter(r => r.kind === "markdown").length} · возвратов и списаний ${approved.filter(r => r.kind !== "markdown").length}`)}
   {tile("rejected", "", "Отклонены", all.filter(r => r.status === "rejected").length, "за 30 дней")}
  </div>
  <div className="eq-card">
   <div className="mr-bar"><div className="mr-fchips">{requestFilters.map(([k, label]) => <button key={k} type="button" className={`mr-fc${filter === k ? " on" : ""}`} aria-pressed={filter === k} onClick={() => setFilter(k)}>{label}<span className="n">{base.filter(r => matchesFilter(r, k)).length + retBase.filter(v => returnMatchesFilter(v, k)).length}</span></button>)}</div></div>
   <div className="mr-bar">
    <div className="eq-seg" role="radiogroup" aria-label="Тип заявки">{(["all", ...requestKinds] as const).map(k => <button key={k} type="button" role="radio" aria-checked={kind === k} className={kind === k ? "on" : ""} onClick={() => setKind(k)}>{k === "all" ? "Все" : kindNames[k].many} <span className="num dim">{kindBase.filter(r => k === "all" || r.kind === k).length + (k === "all" || k === "return" ? retKindBase.length : 0)}</span></button>)}</div>
    <input type="search" className="eq-inp mr-q" placeholder="Товар, код, магазин, № заявки или 1С" aria-label="Поиск заявок" value={query} onChange={e => setQuery(e.target.value)} />
    {stores.length > 1 && <select className="eq-inp mr-store" aria-label="Магазин" value={store} onChange={e => setStore(e.target.value)}><option value="">{byFavorites ? "Все избранные" : "Все магазины"}</option>
     {stores.filter(([id]) => !byFavorites || fav.has(id)).map(([id, name]) => <option key={id} value={id}>{fav.has(id) ? `★ ${name}` : name}</option>)}</select>}
    <button type="button" className={`eq-btn mr-favs${byFavorites ? " on" : ""}`} aria-pressed={byFavorites} disabled={!favorites.length}
     title={favorites.length ? "Только избранные магазины" : "Отметьте магазины звёздочкой — в группе списка или кнопкой рядом с выбранным магазином"} onClick={() => showFavorites(!onlyFavorites)}>
     ★ Избранные <span className="num dim">{favorites.length}</span></button>
    {store && <Star on={fav.has(store)} name={stores.find(v => v[0] === store)?.[1] ?? ""} onClick={() => toggleFavorite(store)} />}
    {filtered && <button type="button" className="eq-btn ghost" onClick={() => { setKind("all"); setStore(""); setQuery(""); showFavorites(false); }}>Сбросить</button>}
    <span className="sp" />
    <label className="mr-grp"><input type="checkbox" checked={grouped} onChange={e => group(e.target.checked)} />По магазинам</label>
   </div>
   <div className="eq-tw"><table className="eq-t mr-t">
    <thead><tr><th>Заявка</th>{!grouped && <th>Магазин</th>}<th>Товар</th><th>Партия</th><th className="r">Сумма</th><th>Причина</th><th>{ctl ? "Согласовано" : "Поступила"}</th>{filter !== "pending" && !ctl && <th>Статус</th>}{ctl && <th />}</tr></thead>
    <tbody>{groups ? groups.map(g => { const shut = folded.has(g.id); return <Fragment key={g.id}>
     <tr className="mr-gh" onClick={() => setFolded(f => { const n = new Set(f); if (shut) n.delete(g.id); else n.add(g.id); return n; })}>
      <td colSpan={columns}><span className="mr-ghi"><button type="button" className="mr-fold" aria-expanded={!shut} aria-label={`${shut ? "Развернуть" : "Свернуть"}: ${g.name}`}>{shut ? "▸" : "▾"}</button>
       <Star on={fav.has(g.id)} name={g.name} onClick={() => toggleFavorite(g.id)} /><b>{g.name}</b><span className="dim">{g.code}</span><span className="mr-gn num">{g.rows.length}</span></span></td></tr>
     {!shut && g.rows.map(renderRow)}</Fragment>; }) : rows.map(renderRow)}</tbody>
   </table>
   {hiddenDone > 0 && rows.length > 0 && <p className="mr-hid">Завершённые заявки ({hiddenDone}) скрыты — найдите нужную поиском: товар, код, магазин или номер.</p>}
   {list === null && !error ? <p role="status" className="eq-empty">Загрузка…</p> : list !== null && !rows.length && <p className="eq-empty">{hiddenDone ? `Завершённые заявки (${hiddenDone}) показываются по поиску: введите товар, код, магазин или номер заявки`
    : filtered ? "Ничего не найдено — измените фильтры"
    : filter === "pending" ? "Все заявки разобраны. Новые заявки магазинов появятся здесь" : filter === "unchecked" ? "Всё проверено" : "Заявок нет"}</p>}</div>
  </div>
  {openRet && <ReturnDrawer key={openRet.id} r={openRet} now={now} onClose={() => setOpenReturn(null)} />}
  {open && <RequestDrawer key={open.id} r={open} now={now} today={today} onClose={() => setOpenID(null)} onChanged={v => { replace(v); setOpenID(null); }} onReopened={replace}
   onToast={setToast} onConflict={reload} onCheck={() => void check(open)} checking={busy === open.id} />}
  {toast && <div className="eq-toast" role="status">{toast}</div>}
 </div>;

 function renderRow({ r, v }: ListRow) {
  return v ? <ReturnRow key={`ret-${v.id}`} v={v} now={now} grouped={grouped} status={filter !== "pending" && !ctl} selected={openReturn === v.id} onOpen={() => setOpenReturn(v.id)} />
     : r && <tr key={r.id} className={`row${openID === r.id ? " selrow" : ""}`} tabIndex={0} onClick={() => setOpenID(r.id)} onKeyDown={e => { if (e.key === "Enter") setOpenID(r.id); }}>
     <td className="nm"><KindBadge kind={r.kind} /><small>№ <span className="num">{r.id}</span></small></td>
     {!grouped && <td className="nm"><b>{r.store_name}</b><small>{r.store_code}</small></td>}
     <td className="nm mr-wrap"><b>{displayName(r.name)}</b><small>{r.code}</small></td>
     <td className="nm"><span className="num">до {formatDate(r.expires, true)}</span><LeftDays r={r} today={today} /></td>
     <td className="nm r"><b className="num">{sumLabel(r)}</b><small className="num">{formatQuantity(r.quantity, r.is_weight)}</small></td>
     <td className="nm mr-wrap">{r.reason || <span className="dim">—</span>}<small>{r.photos.length ? `фото: ${r.photos.length}` : <span className="crit">без фото</span>}</small></td>
     <td className="nm">{ctl ? <><span className="num">{whenLabel(r.status_at, now)}</span><small>{discountLabel(r)}</small></>
      : <><span className="num">{whenLabel(r.created_at, now)}</span>{r.status === "pending" && <small className={isLate(r, now) ? "crit" : ""}>{isLate(r, now) ? "просрочено" : `ждёт ${ageLabel(minutesSince(r.created_at, now))}`}</small>}</>}</td>
     {filter !== "pending" && !ctl && <td className="nm"><StatusChip r={r} />{statusNote(r, now)}</td>}
     {ctl && <td className="r"><button type="button" className="eq-btn" disabled={busy === r.id} onClick={e => { e.stopPropagation(); void check(r); }}>Проверено</button></td>}
    </tr>;
 }
}

function RequestDrawer({ r, now, today, onClose, onChanged, onReopened, onToast, onConflict, onCheck, checking }: {
 r: GoodsRequest; now: Date; today: string; onClose: () => void; onChanged: (v: GoodsRequest) => void; onReopened: (v: GoodsRequest) => void; onToast: (text: string) => void; onConflict: () => void; onCheck: () => void; checking: boolean;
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
  try { const v = await revokeGoodsRequest(r.id); setRevoking(false); setMessage(""); onToast(`№ ${r.id}: согласование отменено`); onReopened(v); }
  catch (e) { setError((e as Error).message); setRevoking(false); if (/уже решили/.test((e as Error).message)) onConflict(); } finally { setBusy(false); }
 }
 const what = r.kind === "markdown" ? `Уценка ${discountLabel(r)}${price > 0 && r.discount !== null ? ` · новая цена ${newPrice(r.discount)}` : ""}` : r.kind === "return" ? "Возврат поставщику" : "Списание";
 let decision: ReactNode;
 if (r.status === "pending") decision = <div className="mr-dec">
  {r.manual && <div className="mr-verd n"><b>Согласование отменено</b><span>{r.kind === "markdown" ? "Автоматически уценка больше не согласуется — решите её вручную." : "Решите заявку заново."}</span><small>{r.status_by} · {whenLabel(r.status_at, now)}</small></div>}
  {r.kind === "markdown" && <div className="mr-row"><span className="mr-lab">Скидка</span>
   <div className="eq-seg" role="radiogroup" aria-label="Скидка">{discounts.map(d => <button key={d} type="button" role="radio" aria-checked={discount === d} className={discount === d ? "on" : ""} onClick={() => setDiscount(d)}>−{d}%</button>)}</div>
   <span className="mr-npr">{price > 0 && <s className="num">{formatPrice(r.price, r.is_weight)}</s>}<b className="num">{newPrice(discount)}</b></span></div>}
  <div className="mr-row"><span className="mr-lab">Быстрая причина отказа</span><div className="mr-fchips">{quickReasons[r.kind].map(q => <button key={q} type="button" className="mr-fc" onClick={() => setMessage(q)}>{q}</button>)}</div></div>
  <textarea className="eq-inp mr-ta" rows={3} maxLength={maxMessage} aria-label="Сообщение магазину" value={message} onChange={e => setMessage(e.target.value)}
   placeholder={`Сообщение магазину. При согласовании можно оставить пустым — магазин увидит ${r.kind === "markdown" ? "скидку и новую цену" : "стандартный текст"}. При отказе — обязательно причина.`} />
 </div>;
 else if (r.status === "rejected") decision = <div className="mr-verd c"><b>Отклонено</b><span>{r.decision}</span><small>{r.status_by} · {whenLabel(r.status_at, now)}</small></div>;
 else if (r.status === "approved" && !r.status_by) decision = <div className="mr-verd a"><b>Согласовано автоматически</b><span>{what}</span>
  <small>{whenLabel(r.status_at, now)} · {r.checked_at ? `проверено: ${r.checked_by}, ${whenLabel(r.checked_at, now)}` : <b className="warn">ещё не проверено сотрудником</b>}</small></div>;
 else if (r.status === "approved") decision = <div className="mr-verd g"><b>Согласовано</b><span>{what}</span>{r.decision && <span>{r.decision}</span>}<small>{r.status_by} · {whenLabel(r.status_at, now)}</small></div>;
 else if (r.status === "cancelled") decision = <div className="mr-verd n"><b>Отозвана магазином</b><span>Магазин отменил отправку на согласование — решение не нужно.</span><small>{r.status_by} · {whenLabel(r.status_at, now)}</small></div>;
 else if (r.kind !== "markdown") decision = <div className="mr-verd n"><b>{kindStatusLabel("done", r.kind)}</b><span>{documentLabel(r)}</span><small>{r.status_by} · {whenLabel(r.status_at, now)}</small></div>;
 else decision = <div className="mr-verd n"><b>Завершена</b><span>{r.discount !== null ? `Была согласована ${discountLabel(r)}` : "Завершена магазином до решения"}</span><small>{r.status_by} · {whenLabel(r.status_at, now)}</small></div>;
 const footer = r.status === "pending" ? <>{error && <span className="mr-err" role="alert">{error}</span>}<span className="sp" />
  <button type="button" className="eq-btn danger" disabled={busy} onClick={() => void decide(false)}>Отклонить</button>
  <button type="button" className="eq-btn pri" disabled={busy} onClick={() => void decide(true)}>Согласовать</button></>
  : revoking ? <div className="eq-confirm" role="alert"><span>{revokeWarning(r)}</span><button type="button" className="eq-btn danger" disabled={busy} onClick={() => void revoke()}>Отменить согласование</button><button type="button" className="eq-btn" disabled={busy} onClick={() => setRevoking(false)}>Не отменять</button></div>
  : r.status === "approved" ? <>{error && <span className="mr-err" role="alert">{error}</span>}<button type="button" className="eq-btn danger" disabled={busy || checking} onClick={() => setRevoking(true)}>{r.status_by ? "Отменить согласование" : "Отменить автосогласование"}</button><span className="sp" /><button type="button" className="eq-btn" onClick={onClose}>Закрыть</button>{isUnchecked(r) && <button type="button" className="eq-btn pri" disabled={checking || busy} onClick={onCheck}>Проверено</button>}</>
  : <button type="button" className="eq-btn" onClick={onClose}>Закрыть</button>;
 const kv: [string, ReactNode, string?][] = [
  ["Магазин", storeLabel(r)], ["Сотрудник", r.created_by], ["Поступила", whenLabel(r.created_at, now)],
  ["Произведён", formatDate(r.produced)], ["Годен до", formatDate(r.expires), left <= 3 ? "crit" : ""],
  ["Осталось", left < 0 ? "срок истёк" : left === 0 ? "истекает сегодня" : `${left} ${plural(left, "день", "дня", "дней")}`, left <= 3 ? "crit" : ""],
  ["Количество", formatQuantity(r.quantity, r.is_weight)], ["Цена", formatPrice(r.price, r.is_weight)], ["Сумма", sumLabel(r)],
 ];
 return <Drawer label={`Заявка № ${r.id}`} busy={busy} onClose={onClose} footer={footer}
  title={<>{displayName(r.name)}<small className="mr-sub">{r.code} · партия от {formatDate(r.produced)}</small></>}
  head={<div className="mr-dhead"><KindBadge kind={r.kind} /><span className="dim">№ <span className="num">{r.id}</span></span><StatusChip r={r} />{isLate(r, now) && <span className="eq-chip c">просрочено</span>}</div>}>
  <div className="mr-body">
   <div className="mr-kvg">{kv.map(([k, v, cls]) => <div key={k}><span>{k}</span><b className={cls}>{v}</b></div>)}<div className="w3"><span>Причина</span><b>{r.reason || "—"}</b></div></div>
   <section className="eq-sec"><h3 className="eq-sec-t">Фото · {r.photos.length}</h3>{r.photos.length ? <PhotoStrip photos={r.photos} title={displayName(r.name)} /> : <span className="crit small">Магазин не приложил фото</span>}</section>
   {r.marks && r.marks.length > 0 && <section className="eq-sec"><h3 className="eq-sec-t">Коды маркировки · {r.marks.length}</h3><MarkList marks={r.marks} /></section>}
   {r.comment && <section className="eq-sec"><h3 className="eq-sec-t">Комментарий магазина</h3><div className="mr-cmt">{r.comment}</div></section>}
   <section className="eq-sec"><h3 className="eq-sec-t">Решение</h3>{decision}</section>
   {r.status === "approved" && <div className="mr-verd n small">{r.kind === "markdown" ? "Магазин применяет скидку и завершает уценку сам, когда партия продана или снята с продажи." : "Магазин отрабатывает товар по сообщению; документ в учётной системе пока оформляется вручную."}</div>}
  </div>
 </Drawer>;
}

// The marking codes of the units: the GTIN and the serial, the whole code on hover.
function MarkList({ marks }: { marks: string[] }) {
 return <ul className="mr-marks">{marks.map(m => <li key={m} title={m}>{shortMark(m)}</li>)}</ul>;
}

// A return in the list of the requests: the 1C number, the store, the product of the first line and how many more,
// the quantity with the marks, who sent it, the date and the sending to 1C (in place of the status on «На
// согласовании»).
function ReturnRow({ v, now, grouped, status, selected, onOpen }: { v: StoreReturn; now: Date; grouped: boolean; status: boolean; selected: boolean; onOpen: () => void }) {
 const more = v.lines - 1;
 return <tr className={`row${selected ? " selrow" : ""}`} tabIndex={0} onClick={onOpen} onKeyDown={e => { if (e.key === "Enter") onOpen(); }}>
  <td className="nm"><KindBadge kind="return" /><small>{v.number ? <>№ 1С <span className="num">{v.number}</span></> : "без номера 1С"}</small></td>
  {!grouped && <td className="nm"><b>{v.store_name}</b><small>{v.store_code}</small></td>}
  <td className="nm mr-wrap"><b>{displayName(v.product) || "—"}</b><small>{more > 0 ? `и ещё ${more} ${plural(more, "строка", "строки", "строк")}` : "1 строка"}</small></td>
  <td className="nm"><span className="dim">—</span></td>
  <td className="nm r"><b className="num">{unitsLabel(v.units)}</b>{v.marks > 0 && <small className="num">марок {v.marks}</small>}</td>
  <td className="nm mr-wrap">Возврат поставщику<small>{v.seller || v.manager || ""}</small></td>
  <td className="nm"><span className="num">{whenLabel(v.date, now)}</span>{!status && <small className={returnFailed(v) ? "crit" : ""}>{returnFailed(v) ? `1С: ${v.error || "ошибка отправки"}` : `1С: ${queueNames[v.queue]}`}</small>}</td>
  {status && <td className="nm"><span className="mr-st"><ReturnStatusChip status={v.status} /><QueueChip r={v} /></span>{returnFailed(v) && v.error && <small className="crit">{v.error}</small>}</td>}
 </tr>;
}
const unitsLabel = (n: number) => `${n.toLocaleString("ru-RU", { maximumFractionDigits: 3 })} ед.`;
function ReturnStatusChip({ status }: { status: string }) {
 const cls = status === "COMPLETED" ? "g" : status === "CANCELLED" ? "" : status === "NEW" ? "w" : "a";
 return <span className={`eq-chip ${cls}`}>{returnStatusNames[status] ?? status}</span>;
}
function QueueChip({ r }: { r: StoreReturn }) {
 return <span className="mr-st"><span className={`eq-chip ${queueTone(r)}`}>{queueNames[r.queue]}</span>{r.queue && r.queue !== "done" && r.attempts > 0 && <span className="eq-chip" title="Попыток отправки сделано / всего">{r.attempts}/{r.max_attempts}</span>}</span>;
}

// A return: the header, the sending to 1C and the lines with their marking codes (loaded when opened).
function ReturnDrawer({ r, now, onClose }: { r: StoreReturn; now: Date; onClose: () => void }) {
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
  title={<>{r.number ? `Возврат № ${r.number}` : "Возврат без номера 1С"}<small className="mr-sub">{storeLabel(r)}</small></>}
  head={<div className="mr-dhead"><ReturnStatusChip status={r.status} /><QueueChip r={r} /></div>}>
  <div className="mr-body">
   <div className="mr-kvg">{kv.map(([k, v, cls]) => <div key={k}><span>{k}</span><b className={cls}>{v}</b></div>)}</div>
   {r.error && <div className={`mr-verd ${r.queue === "done" ? "n" : "c"}`}><b>{r.queue === "done" ? "Была ошибка отправки" : "Ошибка отправки в 1С"}</b><span>{r.error}</span></div>}
   <section className="eq-sec"><h3 className="eq-sec-t">Товары{full?.items ? ` · ${full.items.length}` : ""}</h3>
    {error ? <p role="alert" className="eq-error">{error}</p> : !full ? <p role="status" className="dim small">Загрузка…</p>
     : <table className="eq-t mr-t"><thead><tr><th>№</th><th>Товар</th><th className="r">Кол-во</th></tr></thead>
      <tbody>{full.items?.map(i => <tr key={`${i.line}-${i.product_id}`}><td className="num">{i.line}</td>
       <td className="nm mr-wrap"><b>{displayName(i.name) || i.product_id}</b><small>{i.code}</small>{i.marks.length > 0 && <MarkList marks={i.marks} />}</td>
       <td className="nm r"><b className="num">{i.amount.toLocaleString("ru-RU", { maximumFractionDigits: 3 })}</b>{i.marks.length > 0 && <small>марок {i.marks.length}</small>}</td></tr>)}</tbody></table>}
   </section>
  </div>
 </Drawer>;
}
