"use client";

import { useEffect, useState } from "react";
import { loadFavoriteStores } from "@/entities/store-monitor/api";
import { isFavorite, UNSET } from "@/entities/store-monitor/model";

// Which stores the sections of «АРМ ТУ» show: all or «Мои» (the favourite ones, chosen in the monitoring), of a territorial
// manager, of an owner, found by the search. The choice is the one of the monitoring.
type ScopeStore = { id: string; name: string; code?: string; address: string; tu: string; owner: string };
const keys = { scope: "territory-scope", tu: "territory-tu", owner: "territory-owner" };
const stored = (key: string) => { if (typeof window === "undefined") return ""; try { return localStorage.getItem(key) ?? ""; } catch { return ""; } };
const remember = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* the browser keeps nothing */ } };
const names = (stores: ScopeStore[], key: "tu" | "owner") => {
 const n = new Map<string, number>();
 for (const s of stores) n.set(s[key] || UNSET, (n.get(s[key] || UNSET) ?? 0) + 1);
 return [...n].sort((a, b) => a[0] === UNSET ? 1 : b[0] === UNSET ? -1 : a[0].localeCompare(b[0], "ru"));
};

export function useStoreScope<T extends ScopeStore>(stores: T[]) {
 const [favorites, setFavorites] = useState<string[]>([]), [query, setQuery] = useState("");
 const [scope, setScope] = useState(() => stored(keys.scope) === "mine" ? "mine" : "all"), [tuPick, setTu] = useState(() => stored(keys.tu)), [ownerPick, setOwner] = useState(() => stored(keys.owner));
 useEffect(() => { let active = true; loadFavoriteStores().then(v => { if (active) setFavorites(v.stores); }, () => {}); return () => { active = false; }; }, []);
 const mine = stores.filter(s => isFavorite(favorites, s.id)), base = scope === "mine" ? mine : stores, tus = names(base, "tu"), owners = names(base, "owner");
 // A choice of the monitoring no store here answers to is not applied.
 const tu = tus.some(([v]) => v === tuPick) ? tuPick : "", owner = owners.some(([v]) => v === ownerPick) ? ownerPick : "", q = query.trim().toLocaleLowerCase("ru");
 const shown = (q ? stores : base).filter(s => (!tu || (s.tu || UNSET) === tu) && (!owner || (s.owner || UNSET) === owner) && (!q || `${s.name} ${s.code ?? ""} ${s.address} ${s.owner}`.toLocaleLowerCase("ru").includes(q)));
 const pick = (key: "scope" | "tu" | "owner", set: (v: string) => void) => (v: string) => { set(v); remember(keys[key], v); };
 const chooseScope = pick("scope", setScope), chooseTu = pick("tu", setTu), chooseOwner = pick("owner", setOwner);
 const bar = <div className="ar-scope">
  <div className="eq-seg" role="radiogroup" aria-label="Какие магазины показывать">{([["all", "Все магазины", stores.length], ["mine", "Мои", mine.length]] as const).map(([k, l, n]) => <button key={k} type="button" role="radio" aria-checked={scope === k} className={scope === k ? "on" : ""} title={k === "mine" ? "Мои магазины выбирают в мониторинге" : undefined} onClick={() => chooseScope(k)}>{l}<span className="num">{n || ""}</span></button>)}</div>
  {tus.length > 1 && <select className="eq-inp" aria-label="Территориальный управляющий" value={tu} onChange={e => chooseTu(e.target.value)}><option value="">Все ТУ</option>{tus.map(([v, n]) => <option key={v} value={v}>{v === UNSET ? "ТУ не указан" : v} ({n})</option>)}</select>}
  {owners.length > 1 && <select className="eq-inp" aria-label="Собственник" value={owner} onChange={e => chooseOwner(e.target.value)}><option value="">Все собственники</option>{owners.map(([v, n]) => <option key={v} value={v}>{v === UNSET ? "Собственник не указан" : v} ({n})</option>)}</select>}
  <input type="search" className="eq-inp eq-search" placeholder="Найти магазин" aria-label="Найти магазин" value={query} onChange={e => setQuery(e.target.value)} /></div>;
 return { shown, bar, empty: scope === "mine" && !mine.length && !q ? "Мои магазины не выбраны: отметьте их звёздочкой в мониторинге." : "Магазинов не нашлось." };
}
