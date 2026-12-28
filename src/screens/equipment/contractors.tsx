"use client";
import { useMemo, useState } from "react";
import { plural } from "@/entities/storage-group/model";
import { saveContractor } from "@/entities/equipment-request/api";
import { contractorError, type Contractor, type ContractorInput, type RequestOffice, type RequestStore } from "@/entities/equipment-request/model";
import { Drawer } from "./drawer";
import { opens } from "./requests";

const storesText = (n: number) => `${n} ${plural(n, "магазин", "магазина", "магазинов")}`;
const none: ContractorInput = { name: "", contact: "", phone: "", email: "", days: 3, note: "", active: true, store_ids: [] };
function regionsText(stores: RequestStore[]) {
 const names = [...new Set(stores.map(s => s.region || "без региона"))], rest = names.length - 3;
 return names.slice(0, 3).join(", ") + (rest > 0 ? ` и ещё ${rest} ${plural(rest, "регион", "региона", "регионов")}` : "");
}
// The contractors of the stores: every store has one at most.
const byStore = (list: Contractor[]) => new Map(list.flatMap(c => c.store_ids.map(id => [id, c] as const)));

export function Contractors({ office, reload, onShow }: { office: RequestOffice; reload: () => void; onShow: (executor: string) => void }) {
 const [opened, setOpened] = useState<number | null>(null);
 const { contractors, stores } = office, owners = byStore(contractors), free = stores.filter(s => !owners.get(s.id)?.active).length;
 const load = (id: number) => { const list = office.requests.filter(q => q.contractor_id === id && q.status !== "done"); return { n: list.length, late: list.filter(q => q.late).length }; };
 return <>
  <div className="eq-card"><div className="rq-ch"><h2>Подрядчики</h2><span className="eq-chip">Холодильное оборудование</span>{free > 0 && <span className="eq-chip w">без подрядчика: {storesText(free)}</span>}<span className="sp" /><button type="button" className="eq-btn pri" onClick={() => setOpened(0)}>+ Добавить подрядчика</button></div>
   <div className="eq-tw"><table className="eq-t"><thead><tr><th>Подрядчик</th><th>Контакт</th><th>Магазины</th><th>Обычный срок</th><th>Открытые заявки</th></tr></thead>
    <tbody>{contractors.map(c => { const own = stores.filter(s => c.store_ids.includes(s.id)), k = load(c.id); return <tr key={c.id} {...opens(() => setOpened(c.id), c.active ? "" : " rq-old")}>
     <td className="nm"><b>{c.name}</b>{!c.active && <small>не работаем</small>}</td>
     <td>{c.contact || (!c.phone && <span className="dim">—</span>)}{c.phone && <small className="tj-sm num">{c.phone}</small>}</td>
     <td>{own.length ? <>{storesText(own.length)}<small className="tj-sm">{regionsText(own)}</small></> : <span className="dim">не привязаны</span>}</td>
     <td>{c.days} {plural(c.days, "день", "дня", "дней")}</td>
     <td>{k.n ? <><span className="num">{k.n}</span>{k.late > 0 && <> <span className="eq-chip c">просрочено {k.late}</span></>}</> : <span className="dim">—</span>}</td>
    </tr>; })}</tbody></table>{!contractors.length && <p className="eq-empty">Подрядчиков пока нет. Нажмите «+ Добавить подрядчика».</p>}</div></div>
  {opened !== null && <Editor key={opened} contractor={contractors.find(c => c.id === opened) ?? null} office={office} open={load(opened).n} onShow={() => onShow(`c${opened}`)} onClose={() => setOpened(null)} onSaved={() => { setOpened(null); reload(); }} />}
 </>;
}

type StoreView = "all" | "mine" | "free";
function Editor({ contractor, office, open, onShow, onClose, onSaved }: { contractor: Contractor | null; office: RequestOffice; open: number; onShow: () => void; onClose: () => void; onSaved: () => void }) {
 const id = contractor?.id ?? 0;
 const [input, setInput] = useState<ContractorInput>(() => { if (!contractor) return none; const { id: _id, ...rest } = contractor; void _id; return rest; });
 const [days, setDays] = useState(String(input.days));
 const [busy, setBusy] = useState(false), [error, setError] = useState("");
 const patch = (v: Partial<ContractorInput>) => setInput(all => ({ ...all, ...v }));
 const wrong = contractorError(input, id, office.contractors);
 async function save() {
  if (busy || wrong) return;
  setBusy(true); setError("");
  try { await saveContractor(id, { ...input, name: input.name.trim() }); onSaved(); }
  catch (e) { setError((e as Error).message); setBusy(false); }
 }
 const field = (key: "name" | "contact" | "phone" | "email", label: string, max: number, type = "text") => <label className="rq-f"><span className="rq-lbl">{label}</span><input className="eq-inp" type={type} maxLength={max} autoComplete="off" value={input[key]} disabled={busy} onChange={e => patch({ [key]: e.target.value })} /></label>;
 return <Drawer label={contractor?.name ?? "Новый подрядчик"} title={contractor?.name ?? "Новый подрядчик"} busy={busy} onClose={onClose}
  head={<div className="eq-chips"><span className="eq-chip">Холодильное оборудование</span>{contractor && !contractor.active && <span className="eq-chip">не работаем</span>}</div>}
  footer={<><span role={error ? "alert" : undefined} className={error ? "rq-err" : "dim"}>{error || wrong}</span><button type="button" className="eq-btn" disabled={busy} onClick={onClose}>Отмена</button><button type="button" className="eq-btn pri" disabled={busy || wrong !== ""} onClick={() => void save()}>{contractor ? "Сохранить" : "Добавить"}</button></>}>
  {field("name", "Название", 100)}
  <div className="rq-two">{field("contact", "Контактное лицо", 100)}{field("phone", "Телефон", 40, "tel")}{field("email", "Почта для заявок", 100, "email")}
   <label className="rq-f"><span className="rq-lbl">Обычный срок выполнения, дней</span><input className="eq-inp" type="number" min={1} max={60} inputMode="numeric" value={days} disabled={busy} onChange={e => { setDays(e.target.value); patch({ days: e.target.value === "" ? NaN : Number(e.target.value) }); }} /></label></div>
  <Stores office={office} id={id} chosen={input.store_ids} busy={busy} onChange={store_ids => patch({ store_ids })} />
  <label className="rq-f"><span className="rq-lbl">Комментарий</span><textarea className="eq-inp" rows={2} maxLength={500} value={input.note} disabled={busy} onChange={e => patch({ note: e.target.value })} /></label>
  {contractor && <label className="rq-on"><input type="checkbox" checked={input.active} disabled={busy} onChange={e => patch({ active: e.target.checked })} /><span><b>Работаем с подрядчиком</b><small>Если снять отметку, новые заявки ему не предлагаются, а его магазины останутся без подрядчика. Уже переданные остаются{open > 0 && `: ${open}`}.</small></span></label>}
  {open > 0 && <button type="button" className="eq-btn rq-start" onClick={onShow}>Показать открытые заявки ({open})</button>}
 </Drawer>;
}

// The stores of a contractor by the regions; a mark on a region takes all its stores shown.
function Stores({ office, id, chosen, busy, onChange }: { office: RequestOffice; id: number; chosen: string[]; busy: boolean; onChange: (ids: string[]) => void }) {
 const [view, setView] = useState<StoreView>("all"), [query, setQuery] = useState(""), [folded, setFolded] = useState<Record<string, boolean>>({});
 const owners = useMemo(() => byStore(office.contractors), [office.contractors]), set = new Set(chosen);
 const words = query.trim().toLowerCase().split(/\s+/);
 const shown = office.stores.filter(s => (view === "mine" ? set.has(s.id) : view === "free" ? !owners.get(s.id)?.active : true) && words.every(w => `${s.code} ${s.name} ${s.address} ${s.region}`.toLowerCase().includes(w)));
 const regions = [...new Set(shown.map(s => s.region))].sort((a, b) => Number(!a) - Number(!b) || a.localeCompare(b, "ru"));
 const turn = (ids: string[], on: boolean) => { const next = new Set(chosen); for (const v of ids) if (on) next.add(v); else next.delete(v); onChange([...next]); };
 return <div className="rq-f"><span className="rq-sec">Магазины · выбрано {set.size} из {office.stores.length}</span>
  <div className="eq-toolbar"><div className="eq-seg" role="group" aria-label="Какие магазины показать">{([["all", "Все"], ["mine", "Выбранные"], ["free", "Без подрядчика"]] as const).map(([k, l]) => <button key={k} type="button" className={view === k ? "on" : ""} aria-pressed={view === k} onClick={() => setView(k)}>{l}</button>)}</div>
   <input type="search" className="eq-inp" placeholder="Номер, адрес, регион" aria-label="Найти магазин" value={query} onChange={e => setQuery(e.target.value)} /></div>
  <div className="rq-stores">{regions.map(r => { const list = shown.filter(s => s.region === r), n = list.filter(s => set.has(s.id)).length, open = query.trim() !== "" || (folded[r] ?? false), label = r || "Регион не указан";
   return <details key={r} open={open}><summary onClick={e => { if ((e.target as HTMLElement).tagName === "INPUT") return; e.preventDefault(); setFolded(v => ({ ...v, [r]: !open })); }}>
    <input type="checkbox" aria-label={`Все магазины: ${label}`} checked={n === list.length} disabled={busy} ref={el => { if (el) el.indeterminate = n > 0 && n < list.length; }} onChange={e => turn(list.map(s => s.id), e.target.checked)} /><b>{label}</b><span className="dim num">{n} из {list.length}</span></summary>
    {list.map(s => { const owner = owners.get(s.id); return <label key={s.id}><input type="checkbox" checked={set.has(s.id)} disabled={busy} onChange={e => turn([s.id], e.target.checked)} /><span>{s.name} <span className="eq-code num">{s.code}</span></span>{owner && owner.id !== id && <small>сейчас {owner.name}</small>}</label>; })}</details>; })}
   {!shown.length && <p className="eq-empty">Магазинов не найдено.</p>}</div></div>;
}
