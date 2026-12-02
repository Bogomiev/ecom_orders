"use client";

import { useMemo, useState } from "react";
import { generatePlan } from "@/entities/sales-plan/api";
import { amountOf, millions, monthLower, monthNames, monthShort, planIndex, plural, thousands, type PlanStore, type PlanYear } from "@/entities/sales-plan/model";
import { coef, generatedAmount, generatedLabel } from "@/entities/sales-plan/split";
import { Modal } from "./ui";

type Base = { year: number; month: number };
const quick = [1, 1.03, 1.05, 1.1];
const pct = (d: number) => `${d >= 0 ? "+" : "−"}${Math.abs(d).toLocaleString("ru-RU", { maximumFractionDigits: 1 })}%`;

// «Сформировать»: the plan of the month (current or to come) as a coefficient of the plan of another month; the
// coefficient may differ for a store. All the stores replace the plan of the month, chosen stores — their own plans.
// The split by day of the base month (evenly or by the days of the week) may carry over.
export function GenerateDialog({ year, month, years, stores, selected, onClose, onDone }: {
 year: number; month: number; years: PlanYear[]; stores: PlanStore[]; selected: Set<string>; onClose: () => void; onDone: (text: string) => void;
}) {
 // The months with a plan to form from: the loaded years, the latest first.
 const bases = useMemo(() => years.flatMap(y => y.months.flatMap((u, i) => u && !(y.year === year && i + 1 === month) ? [{ year: y.year, month: i + 1 }] : []))
  .sort((a, b) => b.year * 12 + b.month - (a.year * 12 + a.month)), [years, year, month]);
 const has = (b: Base) => bases.some(x => x.year === b.year && x.month === b.month);
 const previous = month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 };
 const [base, setBase] = useState<Base | null>(() => has(previous) ? previous : has({ year: year - 1, month }) ? { year: year - 1, month } : bases[0] ?? null);
 const [k, setK] = useState(1.05);
 const [kText, setKText] = useState(coef(1.05));
 const [overrides, setOverrides] = useState<Record<string, number>>({});
 const chosen = stores.filter(s => selected.has(s.id));
 const [scope, setScope] = useState<"sel" | "all">(chosen.length ? "sel" : "all");
 const [copyDays, setCopyDays] = useState(true);
 const [busy, setBusy] = useState(false);
 const [error, setError] = useState("");
 const target = years.find(y => y.year === year) ?? null;
 const baseYear = base ? years.find(y => y.year === base.year) ?? null : null;
 const baseIndex = useMemo(() => planIndex(baseYear), [baseYear]);
 const targetIndex = useMemo(() => planIndex(target), [target]);
 const loaded = Boolean(target?.months[month - 1]);
 const scoped = scope === "sel" ? chosen : stores;
 const rows = scoped.map(s => {
  const b = base ? baseIndex.get(s.id, base.month)?.amount ?? null : null, kk = overrides[s.id] ?? k;
  return { store: s, base: b, k: kk, value: b !== null ? generatedAmount(b, kk) : null, now: targetIndex.get(s.id, month)?.amount ?? null };
 });
 const formed = rows.filter(r => r.value !== null && r.value > 0);
 const none = rows.filter(r => r.base === null);
 const sumBase = formed.reduce((a, r) => a + (r.base ?? 0), 0), sumNew = formed.reduce((a, r) => a + (r.value ?? 0), 0);
 const sumNow = scoped.reduce((a, s) => a + (targetIndex.get(s.id, month)?.amount ?? 0), 0);
 const splits = base ? formed.filter(r => { const m = baseIndex.get(r.store.id, base.month)?.day_method; return m === "even" || m === "week"; }).length : 0;

 function typedK(raw: string) { const v = amountOf(raw.trim()); return v !== null && v > 0 && v <= 10 ? v : null; }
 async function apply() {
  if (!base || !formed.length) return;
  setBusy(true); setError("");
  const own = Object.fromEntries(Object.entries(overrides).filter(([id]) => formed.some(r => r.store.id === id)));
  try {
   const r = await generatePlan({ year, month, base_year: base.year, base_month: base.month, k, overrides: own, stores: scope === "sel" ? chosen.map(s => s.id) : [], days: copyDays && splits > 0, file: generatedLabel(base.year, base.month, k) });
   onDone(`План на ${monthLower(month)} ${year} сформирован: ${plural(r.stores, ["магазин", "магазина", "магазинов"])}, ${millions(sumNew)} млн ₽`);
  } catch (e) { setError((e as Error).message); setBusy(false); }
 }

 return <Modal label="Сформировать план" title={`Сформировать план на ${monthLower(month)} ${year}`} icon="stats" busy={busy} onClose={onClose}>
  {!base ? <div className="sp-err">Нет загруженных месяцев, от которых можно сформировать план.</div> : <>
   <div className="sp-fields end">
    <label className="sp-fld">От какого месяца<select className="eq-inp" value={`${base.year}-${base.month}`} disabled={busy} onChange={e => { const [y, m] = e.target.value.split("-").map(Number); setBase({ year: y, month: m }); setOverrides({}); }}>
     {bases.map(b => <option key={`${b.year}-${b.month}`} value={`${b.year}-${b.month}`}>{monthNames[b.month - 1]} {b.year}</option>)}</select></label>
    <label className="sp-fld">Коэффициент ко всем<input className="eq-inp num sp-k" inputMode="decimal" value={kText} disabled={busy} onChange={e => { setKText(e.target.value); const v = typedK(e.target.value); if (v !== null) { setK(v); setOverrides({}); } }} /></label>
    <div className="eq-seg">{quick.map(q => <button key={q} type="button" className={Math.abs(k - q) < 1e-9 ? "on" : ""} disabled={busy} onClick={() => { setK(q); setKText(coef(q)); setOverrides({}); }}>{q === 1 ? "= базе" : `+${Math.round((q - 1) * 100)}%`}</button>)}</div>
    <div className="eq-seg">{chosen.length > 0 && <button type="button" className={scope === "sel" ? "on" : ""} disabled={busy} onClick={() => setScope("sel")}>Выбранные · {chosen.length}</button>}
     <button type="button" className={scope === "all" ? "on" : ""} disabled={busy} onClick={() => setScope("all")}>Все магазины · {stores.length}</button></div>
   </div>
   <div className="sp-note">Коэффициент 1,05 — план на 5% больше базового месяца. У отдельного магазина коэффициент можно поменять прямо в таблице. Суммы округляются до тысячи рублей.</div>
   <div className="eq-tiles sp-sm">
    <div className="eq-tile"><span className="l">База · {monthNames[base.month - 1]} {base.year}</span><span className="v num">{millions(sumBase, 2)}</span><span className="s">млн ₽ · {formed.length} маг.</span></div>
    <div className="eq-tile g"><span className="l">Новый план · {monthNames[month - 1]} {year}</span><span className="v num">{millions(sumNew, 2)}</span><span className="s">млн ₽{sumBase ? <> · <b className={sumNew >= sumBase ? "sp-up" : "sp-down"}>{pct((sumNew / sumBase - 1) * 100)}</b> к базе</> : ""}</span></div>
    {loaded && <div className="eq-tile w"><span className="l">Сейчас загружено</span><span className="v num">{millions(sumNow, 2)}</span><span className="s">млн ₽ — будет заменено</span></div>}
   </div>
   {none.length > 0 && <div className="sp-warn">Нет плана в базовом месяце: {none.slice(0, 8).map(r => r.store.name).join(", ")}{none.length > 8 ? ` и ещё ${none.length - 8}` : ""} — план не сформируется, введите его в таблице вручную.</div>}
   <div className="eq-tw sp-prev"><table className="eq-t">
    <thead><tr><th>Магазин</th><th className="r">{monthShort[base.month - 1]} {base.year}, тыс. ₽</th><th className="r">Коэффициент</th><th className="r">{monthShort[month - 1]} {year}, тыс. ₽</th>{loaded && <th className="r">Сейчас</th>}</tr></thead>
    <tbody>{rows.map(r => <tr key={r.store.id} className={r.value === null ? "skip" : ""}>
     <td>{r.store.name}</td><td className="r num">{r.base !== null ? thousands(r.base) : "—"}</td>
     <td className="r">{r.base !== null ? <input className={`sp-kin gk num${overrides[r.store.id] !== undefined ? " ov" : ""}`} inputMode="decimal" key={`${k}-${base.year}-${base.month}`} defaultValue={coef(r.k)} disabled={busy} aria-label={`Коэффициент ${r.store.name}`}
      onChange={e => { const v = typedK(e.target.value); if (v !== null) setOverrides(o => ({ ...o, [r.store.id]: v })); }} /> : "—"}</td>
     <td className="r num"><b>{r.value !== null ? thousands(r.value) : "—"}</b></td>
     {loaded && <td className="r num dim">{r.now !== null ? thousands(r.now) : "—"}</td>}
    </tr>)}</tbody>
   </table></div>
   {loaded && <div className="sp-warn">План на <b>{monthLower(month)} {year}</b> уже есть. {scope === "sel" ? "У выбранных магазинов он будет заменён, у остальных останется как есть." : "Он будет заменён целиком."}</div>}
   <label className="sp-check"><input type="checkbox" checked={copyDays && splits > 0} disabled={!splits || busy} onChange={e => setCopyDays(e.target.checked)} /> Разложить по дням так же, как в базовом месяце{splits ? " (равномерно / по дням недели)" : " — в базовом месяце нет разбивки «равномерно» или «по дням недели»"}</label>
  </>}
  {error && <p role="alert" className="eq-error">{error}</p>}
  <div className="sp-mft"><span className="sp" /><button type="button" className="eq-btn" disabled={busy} onClick={onClose}>Отмена</button>
   <button type="button" className="eq-btn pri" disabled={busy || !formed.length} onClick={() => void apply()}>{busy ? "Сохранение…" : `${loaded ? "Заменить план" : "Сформировать план"} на ${monthLower(month)}`}</button></div>
 </Modal>;
}
