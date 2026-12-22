"use client";

import { kindNames, type RequestKind, type StoreScope } from "@/entities/goods-request/model";
import type { RequestsData } from "./use-requests";
import { Icon } from "./request-ui";

// The filters of a whole page in the row of its title: the search, the kind and whose stores («Заявки», «Документы»).

export function SearchBox({ value, placeholder, hint, onChange }: { value: string; placeholder: string; hint: string; onChange: (v: string) => void }) {
 return <label className="mr-qin" title={hint}><Icon name="search" /><input type="search" className="eq-inp" placeholder={placeholder} aria-label={`Поиск: ${hint}`} autoComplete="off" value={value} onChange={e => onChange(e.target.value)} /></label>;
}

export function KindSeg({ value, kinds, label, count, onChange }: { value: RequestKind | "all"; kinds: readonly RequestKind[]; label: string; count: (k: RequestKind | "all") => number; onChange: (k: RequestKind | "all") => void }) {
 return <div className="eq-seg" role="radiogroup" aria-label={label}>{(["all", ...kinds] as const).map(k => <button key={k} type="button" role="radio" aria-checked={value === k} className={value === k ? "on" : ""} onClick={() => onChange(k)}>{k === "all" ? "Все" : kindNames[k].many} <span className="num dim">{count(k)}</span></button>)}</div>;
}

// Whose stores: the user's (assigned and favourite), the favourite ones, all, of a manager, not assigned. The number —
// what the page shows for them now.
export function StoreSelect({ data, count, onChange }: { data: RequestsData; count: (k: StoreScope) => number; onChange: () => void }) {
 const { scope, managers, me, stores } = data;
 const option = (k: StoreScope, label: string) => <option key={k} value={k}>{label} · {count(k)}</option>;
 const unassigned = scope === "none" || (stores?.stores ?? []).some(s => s.merchandiser_id === null);
 return <select className="eq-inp mr-stores" aria-label="Магазины" title="Чьи магазины показывать" value={scope} onChange={e => { data.change({ scope: e.target.value as StoreScope }); onChange(); }}>
  {option("my", "Мои магазины")}{option("fav", "★ Избранные")}{option("all", "Все магазины")}
  <optgroup label="По менеджеру">{managers.map(m => option(`m${m.id}`, `${m.name}${m.id === me ? " (вы)" : ""}`))}{unassigned && option("none", "Не закреплены")}</optgroup>
 </select>;
}
