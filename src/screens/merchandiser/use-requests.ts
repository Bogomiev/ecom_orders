"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { loadGoodsRequests, loadRequestStores, loadStoreReturns, saveRequestSettings, searchGoodsRequests, setStoreMerchandiser } from "@/entities/goods-request/api";
import {
 defaultSettings, depths, inScope, isNumberQuery, withFound,
 type GoodsRequest, type RequestSettings, type RequestStore, type RequestStores, type StoreReturn, type StoreScope,
} from "@/entities/goods-request/model";
import { loadRequestRules } from "@/entities/request-rule/api";
import { emptyDiscounts, type RequestRules } from "@/entities/request-rule/model";
import { documentsOf } from "./request-ui";

// The data «Заявки» and «Документы» share: the requests, the returns of 1C made without a request, the stores with their
// managers, the personal settings (kept by RMS) and the rules of the automatic approval, refreshed every minute.

const REFRESH_MS = 60_000;
// The settings the browser kept before RMS did: given to RMS once.
const legacy = { favorites: "merchandiser-favorite-stores", scope: "merchandiser-store-scope", showDone: "merchandiser-show-done", depth: "merchandiser-done-depth" };
function legacySettings(): RequestSettings | null {
 try {
  const raw = { favorites: localStorage.getItem(legacy.favorites), scope: localStorage.getItem(legacy.scope), showDone: localStorage.getItem(legacy.showDone), depth: localStorage.getItem(legacy.depth) };
  if (Object.values(raw).every(v => v === null)) return null;
  const favorites: unknown = JSON.parse(raw.favorites ?? "[]");
  return {
   scope: raw.scope !== null && /^(my|fav|none|all|m\d+)$/.test(raw.scope) ? raw.scope as StoreScope : "",
   favorites: Array.isArray(favorites) ? favorites.filter((x): x is string => typeof x === "string") : [],
   show_done: raw.showDone === "1", depth: depths.includes(Number(raw.depth)) ? Number(raw.depth) : defaultSettings.depth,
  };
 } catch { return null; }
}
function forgetLegacy() { try { Object.values(legacy).forEach(k => localStorage.removeItem(k)); } catch { /* the browser keeps nothing */ } }

export type RequestsData = ReturnType<typeof useRequestsData>;
export function useRequestsData() {
 const [list, setList] = useState<GoodsRequest[] | null>(null);
 const [error, setError] = useState("");
 const [returns, setReturns] = useState<StoreReturn[] | null>(null);
 const [returnsError, setReturnsError] = useState("");
 const [stores, setStores] = useState<RequestStores | null>(null);
 const [storesError, setStoresError] = useState("");
 const [settings, setSettings] = useState<RequestSettings>(defaultSettings);
 const [documentDays, setDocumentDays] = useState(30);
 const [rules, setRules] = useState<RequestRules | null>(null);
 const [toast, setToast] = useState("");
 const [now, setNow] = useState(() => new Date());
 const [version, setVersion] = useState(0);
 const reload = useCallback(() => setVersion(v => v + 1), []);
 useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 2600); return () => clearTimeout(t); }, [toast]);
 // The finished ones of up to 90 days are asked when such a depth is chosen.
 const days = Math.max(30, settings.depth, documentDays);
 useEffect(() => {
  let alive = true;
  loadGoodsRequests(days).then(rows => { if (alive) { setList(rows); setError(""); setNow(new Date()); } }).catch((e: Error) => { if (alive) setError(e.message); });
  // The returns apart: the requests are shown without them when they fail.
  loadStoreReturns(days).then(rows => { if (alive) { setReturns(rows); setReturnsError(""); } }).catch((e: Error) => { if (alive) setReturnsError(e.message); });
  // Without the rules the requests are decided as usual, with the variants of the discount by default.
  loadRequestRules().then(v => { if (alive) setRules(v); }).catch(() => {});
  return () => { alive = false; };
 }, [version, days]);
 // New requests come in on their own; the waiting times move.
 useEffect(() => { const t = setInterval(reload, REFRESH_MS); return () => clearInterval(t); }, [reload]);

 // The settings are saved whole, one after another: the last change stays.
 const saving = useRef<Promise<unknown>>(Promise.resolve());
 const save = useCallback((v: RequestSettings, done?: () => void) => {
  saving.current = saving.current.then(() => saveRequestSettings(v)).then(done).catch((e: Error) => setToast(`Настройки не сохранились: ${e.message}`));
 }, []);
 useEffect(() => {
  let alive = true;
  loadRequestStores().then(v => {
   if (!alive) return;
   const old = v.settings ? null : legacySettings();
   setSettings(v.settings ?? old ?? defaultSettings); setStores(v); setStoresError("");
   if (v.settings) forgetLegacy(); else if (old) save(old, forgetLegacy);
  }).catch((e: Error) => { if (alive) setStoresError(e.message); });
  return () => { alive = false; };
 }, [save]);
 // Until the kept settings are known a change stays on the screen: saved, it would replace them with the default ones.
 const change = (patch: Partial<RequestSettings>) => { const next = { ...settings, ...patch }; setSettings(next); if (stores) save(next); };

 const assigned = useMemo(() => new Map((stores?.stores ?? []).map(s => [s.id, s.merchandiser_id])), [stores]);
 const favorites = useMemo(() => new Set(settings.favorites), [settings.favorites]);
 const me = stores?.me ?? 0;
 const managers = stores?.managers ?? [];
 const managerName = (id: number | null | undefined) => id == null ? "" : managers.find(m => m.id === id)?.name ?? "";
 // «Мои» by default; a user with no stores of their own sees all of them until they choose. A manager no longer in the
 // department is not kept chosen.
 const hasMine = favorites.size > 0 || [...assigned.values()].some(v => v === me && me > 0);
 const chosen = settings.scope && !(/^m\d/.test(settings.scope) && !managers.some(m => `m${m.id}` === settings.scope)) ? settings.scope : "";
 const scope: StoreScope = chosen || (hasMine ? "my" : "all");
 const scoped = (store: string, k: StoreScope = scope) => inScope(store, k, { assigned, me, favorites });
 return {
  // Nothing is shown until the stores are known: the list depends on whose stores are asked.
  ready: list !== null && (stores !== null || storesError !== ""), list, error, returns, returnsError, stores, storesError, now, reload, toast, say: setToast,
  replace: (v: GoodsRequest) => setList(rows => rows && rows.map(r => r.id === v.id ? v : r)),
  rules, discounts: rules?.discounts ?? emptyDiscounts, settings, change, scope, scoped, favorites, assigned, me, managers, managerName, documentDays, setDocumentDays,
  toggleFavorite: (id: string, name: string) => {
   const on = !favorites.has(id);
   change({ favorites: on ? [...settings.favorites, id] : settings.favorites.filter(x => x !== id) });
   setToast(on ? `${name} — в избранных` : `${name} убран из избранных`);
  },
  assign: async (store: RequestStore, manager: number | null) => {
   try {
    await setStoreMerchandiser(store.id, manager);
    setStores(v => v && { ...v, stores: v.stores.map(s => s.id === store.id ? { ...s, merchandiser_id: manager } : s) });
    setToast(manager ? `${store.name} закреплён за ${managerName(manager)}` : `${store.name}: менеджер не закреплён`);
   } catch (e) { setToast((e as Error).message); }
  },
 };
}

// The requests, the returns and the documents with those a search by a number finds, however old they are.
export function useFound(data: RequestsData, query: string) {
 const q = query.trim();
 const [found, setFound] = useState<{ q: string; requests: GoodsRequest[]; returns: StoreReturn[] } | null>(null);
 useEffect(() => {
  if (!isNumberQuery(q)) return;
  let alive = true;
  // A failed search leaves what the lists have.
  const t = setTimeout(() => { searchGoodsRequests(q).then(v => { if (alive) setFound({ q, ...v }); }).catch(() => {}); }, 400);
  return () => { alive = false; clearTimeout(t); };
 }, [q]);
 const hit = found && found.q === q ? found : null;
 const { list, returns } = data;
 const requests = useMemo(() => withFound(list ?? [], hit?.requests ?? []), [list, hit]);
 const rets = useMemo(() => withFound(returns ?? [], hit?.returns ?? []), [returns, hit]);
 const docs = useMemo(() => documentsOf(requests), [requests]);
 return { requests, returns: rets, docs };
}
