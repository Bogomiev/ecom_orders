"use client";

import { useEffect, useState } from "react";
import { loadStoreSupplies } from "@/entities/supply/api";
import { canFill, deadlineOf, kindNames, mustAct, numberOf, positions, S, stateText, type SupplyRequest, type SupplyView } from "@/entities/supply/model";
import { SupplyGlyph, SupplyIconView, SupplyStatus } from "@/entities/supply/ui";
import { useSelectedStore } from "@/entities/store";
import { Dialog } from "@/shared/ui/dialog";
import { SupplyWindow } from "./supply-window";
import "./supplies-store.css";

const REFRESH_MS = 5 * 60_000;

// «Хозснабжение» in «Сервис-деск» of the store: the current request for stationery and household goods, the most urgent one
// first. There is no tile without such requests (RMS keeps a received one here for two days more). A click opens the
// request, or the choice of one when there are several.
export function SupplyTile() {
 const store = useSelectedStore()?.id ?? "";
 const [loaded, setLoaded] = useState<{ store: string; view: SupplyView } | null>(null);
 const [open, setOpen] = useState<"list" | number | null>(null);
 // The request was chosen in the list: closing it goes back there.
 const [listed, setListed] = useState(false);
 const [version, setVersion] = useState(0);
 const reload = () => setVersion(v => v + 1);
 useEffect(() => {
  if (!store) return;
  let alive = true;
  // The tile is not shown when the requests are not known: the panel of the store works without it.
  loadStoreSupplies(store).then(view => { if (alive) setLoaded({ store, view }); }).catch(() => {});
  return () => { alive = false; };
 }, [store, version]);
 const view = loaded?.store === store ? loaded.view : null, current = typeof open === "number" ? view?.requests.find(r => r.id === open) : undefined;
 // Not while a request is open: what the store is filling must not move under its hands.
 const closed = !current && open !== "list";
 useEffect(() => {
  if (!closed) return;
  const refresh = () => { if (document.visibilityState === "visible") setVersion(v => v + 1); };
  const t = setInterval(refresh, REFRESH_MS);
  document.addEventListener("visibilitychange", refresh);
  return () => { clearInterval(t); document.removeEventListener("visibilitychange", refresh); };
 }, [closed]);
 if (!view?.requests.length) return null;
 const { requests, today } = view, first = requests[0];
 const lost = (r: SupplyRequest) => r.status === S.new && !canFill(r, today) ? "sw-bad" : "";
 // A change of the request in its window; the last known «Как в прошлый раз» stays.
 const update = (v: SupplyRequest) => setLoaded(l => l && { ...l, view: { ...l.view, requests: l.view.requests.map(r => r.id === v.id ? { ...v, previous: v.previous ?? r.previous } : r) } });
 return <>
  <button type="button" aria-haspopup="dialog" className={`sup sw-tile${requests.some(r => mustAct(r, today)) ? " act" : ""}`} onClick={() => { setListed(requests.length > 1); setOpen(requests.length > 1 ? "list" : first.id); }}>
   <span className="ico"><SupplyIconView icon="spray" /></span>
   <span className="txt"><b>Хозснабжение</b><small className={lost(first)}>{stateText(first, today)}{requests.length > 1 && ` · ещё ${requests.length - 1}`}</small></span><SupplyGlyph name="chevron" />
  </button>
  {open === "list" && <Dialog ariaLabel="Хозснабжение" className="sup sw small" onClose={() => { setOpen(null); reload(); }}>
   <header className="sw-head"><span className="ico"><SupplyIconView icon="spray" /></span><div><h2>Хозснабжение</h2><small>Выберите заявку</small></div><button type="button" className="sw-x" aria-label="Закрыть" onClick={() => { setOpen(null); reload(); }}><SupplyGlyph name="close" /></button></header>
   <div className="sw-list">{requests.map(r => <button key={r.id} type="button" onClick={() => setOpen(r.id)}><b>{numberOf(r)}{r.kind && ` · ${kindNames[r.kind]}`}</b><SupplyStatus request={r} />
    <small className={lost(r)}>{stateText(r, today)}</small><small className="r">{r.positions > 0 && positions(r.positions)}</small></button>)}</div>
  </Dialog>}
  {current && <SupplyWindow key={`${current.id}-${deadlineOf(current)}`} request={current} catalog={view} today={today} store={store} onChange={update} onReload={reload} onClose={() => { setOpen(listed && requests.length > 1 ? "list" : null); reload(); }} />}
 </>;
}
