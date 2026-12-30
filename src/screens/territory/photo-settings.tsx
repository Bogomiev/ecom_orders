"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { deletePhotoArea, savePhotoArea, savePhotoStores } from "@/entities/photo-report/api";
import {
 applyChanges, areaDraft, areaInput, itemTitle, maxAreaFrames, maxAreaHint, maxAreaName, maxText, orientNames, photosWanted, switchAreas, switched,
 type AreaChange, type AreaDraft, type Orient, type PhotoArea, type PhotoConfig, type PhotoStoreConfig,
} from "@/entities/photo-report/model";
import { PhotoIcon, PhotoSpec } from "@/entities/photo-report/ui";
import { plural } from "@/entities/storage-group/model";
import { Dialog } from "@/shared/ui/dialog";
import { useStoreScope } from "./store-scope";

type Props = { config: PhotoConfig | null; onConfig: (v: PhotoConfig) => void; onReload: () => void; onClose: () => void };
type Page = { at: "stores" } | { at: "areas" } | { at: "store"; id: string } | { at: "bulk" } | { at: "area"; id: number | null };
const inStores = (n: number) => `${n} ${plural(n, "магазине", "магазинах", "магазинах")}`;

// «Что снимать»: which areas every store takes photos of (a table on a computer, a list on a phone; several stores at once), a
// comment for one store, the directory of the areas. The equipment comes from «Оборудование». A change is saved at once.
export function PhotoSettings({ config, onConfig, onReload, onClose }: Props) {
 const [page, setPage] = useState<Page>({ at: "stores" }), [error, setError] = useState(""), [busy, setBusy] = useState(false), [picked, setPicked] = useState<string[]>([]);
 const [done, setDone] = useState<{ text: string; undo: AreaChange[] } | null>(null), [bulk, setBulk] = useState<Record<number, boolean>>({});
 const { shown, bar, empty } = useStoreScope(config?.stores ?? []), body = useRef<HTMLDivElement>(null), top = useRef(0);
 useEffect(() => { if (body.current) body.current.scrollTop = page.at === "stores" ? top.current : 0; }, [page]);
 const go = (to: Page) => { if (page.at === "stores" && body.current) top.current = body.current.scrollTop; setError(""); setPage(to); };
 // The changes are shown at once and sent one after another; a failure takes what RMS has.
 const chain = useRef<Promise<void>>(Promise.resolve());
 function save(changes: AreaChange[], text = "") {
  if (!config) return;
  setDone(text ? { text: changes.length ? `${text} в ${inStores(new Set(changes.map(c => c.store_id)).size)}` : "Изменений нет: всё уже так настроено", undo: changes.map(c => ({ ...c, on: !c.on })) } : null);
  if (!changes.length) return;
  setError(""); onConfig(applyChanges(config, changes));
  chain.current = chain.current.then(() => savePhotoStores(changes)).then(() => {}, (e: Error) => { setError(`Не удалось сохранить: ${e.message}`); onReload(); });
 }
 const areas = config?.areas ?? [], chosen = config?.stores.filter(s => picked.includes(s.id)) ?? [], target = chosen.length ? chosen : shown, all = shown.length > 0 && shown.every(s => picked.includes(s.id)), some = shown.some(s => picked.includes(s.id));
 const pick = (id: string, on: boolean) => { setDone(null); setPicked(v => on ? [...v, id] : v.filter(x => x !== id)); };
 const pickAll = <label className="pf-sa"><Check checked={all} mixed={some && !all} label="Выбрать все магазины в списке" onChange={() => { setDone(null); setPicked(v => [...v.filter(id => !shown.some(s => s.id === id)), ...(all ? [] : shown.map(s => s.id))]); }} /></label>;
 const store = page.at === "store" ? config?.stores.find(s => s.id === page.id) : undefined, area = page.at === "area" ? areas.find(a => a.id === page.id) ?? null : null;
 const root = page.at === "stores" || page.at === "areas";
 const title = store ? store.name : page.at === "bulk" ? "Участки у выбранных магазинов" : page.at === "area" ? area?.name ?? "Новый участок" : "Что снимать";
 const note = store && config ? `Всего ${photosWanted(config, store)} фото. Изменения увидит магазин, если он ещё не сдал отчёт` : page.at === "bulk" ? chosen.length > 4 ? `Выбрано магазинов: ${chosen.length}` : chosen.map(s => s.name).join(", ") : page.at === "area" ? "Справочник участков"
  : page.at === "areas" ? "Общий список участков для всех магазинов" : "Отметьте несколько магазинов слева, чтобы изменить их вместе. Нажмите на название, чтобы добавить комментарий";
 const back = () => { if (busy) return; if (root) onClose(); else go(page.at === "area" ? { at: "areas" } : { at: "stores" }); };
 const areaDone = (text: string) => { onReload(); go({ at: "areas" }); setDone({ text, undo: [] }); };
 const cell = (s: PhotoStoreConfig, a: PhotoArea) => { const on = s.on.includes(a.id), comment = on ? s.comments[a.id] : ""; return <td key={a.id} className={on ? "on" : ""}><label><input type="checkbox" checked={on} aria-label={`${s.name}: ${a.name}`} onChange={() => save(switchAreas([s], { [a.id]: !on }))} /></label>{comment && <button type="button" className="pf-cd" title={comment} aria-label={`Комментарий: ${comment}`} onClick={() => go({ at: "store", id: s.id })}><PhotoIcon name="comment" /></button>}</td>; };
 return <Dialog ariaLabelledBy="pf-set-title" className={`eq-app eq-dlg pf-m${root ? "" : " s"}`} closeOnBackdrop={root} onClose={back}>
  <header className="pf-mh">{!root && <button type="button" className="pf-x" aria-label={page.at === "area" ? "К справочнику" : "Ко всем магазинам"} disabled={busy} onClick={back}><PhotoIcon name="back" /></button>}<div><h2 id="pf-set-title">{title}</h2><small>{note}</small></div><button type="button" className="pf-x" aria-label="Закрыть" disabled={busy} onClick={onClose}><PhotoIcon name="close" /></button></header>
  {root && <div className="pf-tabs"><div className="eq-seg" role="tablist">{([["stores", "По магазинам"], ["areas", "Справочник участков"]] as const).map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={page.at === k} className={page.at === k ? "on" : ""} onClick={() => { setDone(null); go({ at: k }); }}>{l}</button>)}</div><span className="sp" /><button type="button" className="eq-btn pri" disabled={!config} onClick={() => { setDone(null); go({ at: "area", id: null }); }}>Добавить участок</button></div>}
  {page.at === "stores" && <div className="pf-tabs">{bar}</div>}
  {error && <p role="alert" className="eq-error pf-err">{error}</p>}
  {!config ? <div className="pf-mb"><p role="status" className="dim">Загрузка…</p></div>
   : page.at === "area" ? <AreaForm key={page.id ?? 0} area={area} config={config} busy={busy} onBusy={setBusy} onBack={back} onDone={areaDone} onError={setError} />
   : <div className={`pf-mb${page.at === "stores" ? " mx" : ""}`} ref={body}>
    {page.at === "stores" && (!shown.length ? <p className="eq-empty">{empty}</p> : <>
     <table className="pf-mt"><thead><tr><th scope="col"><div className="pf-sr">{pickAll}<span>Магазин</span></div></th>{areas.map(a => { const v = switched(target, a.id); return <th key={a.id} scope="col"><b>{a.name}</b><PhotoSpec frames={a.frames} /><label title={`Включить или выключить ${chosen.length ? "у выбранных магазинов" : "у всех магазинов в списке"}`}><Check checked={v === "all"} mixed={v === "some"} label={`${a.name}: ${chosen.length ? "выбранные магазины" : "все магазины в списке"}`} onChange={() => save(switchAreas(target, { [a.id]: v !== "all" }), `${a.name}: ${v === "all" ? "выключено" : "включено"}`)} />{chosen.length ? "Выбр." : "Все"}</label></th>; })}<th scope="col">Всего фото</th></tr></thead>
      <tbody>{shown.map(s => <tr key={s.id} className={picked.includes(s.id) ? "sel" : ""}><th scope="row"><div className="pf-sr"><label><input type="checkbox" checked={picked.includes(s.id)} aria-label={`Выбрать ${s.name}`} onChange={e => pick(s.id, e.target.checked)} /></label><button type="button" onClick={() => go({ at: "store", id: s.id })}>{s.name}</button></div></th>{areas.map(a => cell(s, a))}<td className="n">{photosWanted(config, s)}</td></tr>)}</tbody></table>
     <div className="pf-l pf-ml"><div>{pickAll}<span className="dim">Выбрать все</span></div>{shown.map(s => { const n = s.on.filter(id => s.comments[id]).length; return <div key={s.id} className={picked.includes(s.id) ? "sel" : ""}><label><input type="checkbox" checked={picked.includes(s.id)} aria-label={`Выбрать ${s.name}`} onChange={e => pick(s.id, e.target.checked)} /></label><button type="button" onClick={() => go({ at: "store", id: s.id })}><span className="g"><b>{s.name}</b><small>Участков: {s.on.length} из {areas.length}{n ? ` · комментариев: ${n}` : ""}</small></span><PhotoSpec frames={photosWanted(config, s)} /><PhotoIcon name="next" /></button></div>; })}</div></>)}
    {page.at === "areas" && <div className="pf-l pf-dir">{areas.map(a => { const n = config.stores.filter(s => s.on.includes(a.id)).length; return <div key={a.id}><button type="button" onClick={() => { setDone(null); go({ at: "area", id: a.id }); }}><span className="g"><b>{a.name}</b><small>{n === config.stores.length ? "Во всех магазинах" : n ? `В ${n} из ${inStores(config.stores.length)}` : "Не используется"}</small></span><PhotoSpec rule={a} frames={a.frames} /><PhotoIcon name="next" /></button></div>; })}{!areas.length && <div>Участков пока нет</div>}</div>}
    {store && <StoreAreas key={store.id} store={store} areas={areas} onSave={save} />}
    {page.at === "bulk" && <div className="pf-l pf-bl">{areas.map(a => { const n = chosen.filter(s => s.on.includes(a.id)).length, v = bulk[a.id]; return <div key={a.id}><span className="g"><b>{a.name}</b><small>{n === chosen.length ? "Сейчас включён у всех" : n ? `Сейчас включён у ${n} из ${chosen.length}` : "Сейчас выключен"}</small></span>
     <div className="eq-seg" role="radiogroup" aria-label={a.name}>{([[undefined, "Не менять"], [true, "Включить"], [false, "Выключить"]] as const).map(([k, l]) => <button key={l} type="button" role="radio" aria-checked={v === k} className={v === k ? "on" : ""} onClick={() => setBulk(b => { const next = { ...b }; if (k === undefined) delete next[a.id]; else next[a.id] = k; return next; })}>{l}</button>)}</div></div>; })}</div>}
   </div>}
  {page.at === "bulk" ? <footer className="pf-mf"><button type="button" className="eq-btn" onClick={back}>Отмена</button><button type="button" className="eq-btn pri" disabled={!Object.keys(bulk).length} onClick={() => { save(switchAreas(chosen, bulk), "Участки изменены"); go({ at: "stores" }); }}>Применить</button></footer>
   : root && (done || page.at === "stores" && chosen.length > 0) && <footer className="pf-mf"><span role="status">{done ? done.text : `Выбрано магазинов: ${chosen.length}`}{done && done.undo.length > 0 && <button type="button" className="eq-btn ghost" onClick={() => save(done.undo)}>Отменить</button>}</span>
    {page.at === "stores" && chosen.length > 0 && <><button type="button" className="eq-btn" onClick={() => { setPicked([]); setDone(null); }}>Снять выбор</button><button type="button" className="eq-btn pri" onClick={() => { setBulk({}); setDone(null); go({ at: "bulk" }); }}>Настроить выбранные · {chosen.length}</button></>}</footer>}
 </Dialog>;
}

const Check = ({ checked, mixed, label, onChange }: { checked: boolean; mixed: boolean; label: string; onChange: () => void }) => <input type="checkbox" ref={el => { if (el) el.indeterminate = mixed; }} checked={checked} aria-label={label} onChange={onChange} />;

// The areas of one store with its comments; its equipment to look at.
function StoreAreas({ store, areas, onSave }: { store: PhotoStoreConfig; areas: PhotoArea[]; onSave: (v: AreaChange[]) => void }) {
 const [editing, setEditing] = useState<number | null>(null), [text, setText] = useState("");
 const edit = (a: PhotoArea) => { setEditing(a.id); setText(store.comments[a.id] ?? ""); };
 return <><section><h3>Участки · {store.on.length}</h3><div className="pf-l">{areas.map(a => { const on = store.on.includes(a.id), comment = store.comments[a.id]; return <div key={a.id} className="pf-ra"><div className="pf-r1"><label className="g"><input type="checkbox" checked={on} onChange={() => onSave([{ area_id: a.id, store_id: store.id, on: !on }])} /><span>{a.name}</span></label><PhotoSpec rule={a} frames={a.frames} /></div>
   {on && (editing === a.id ? <form className="pf-ce" onSubmit={e => { e.preventDefault(); onSave([{ area_id: a.id, store_id: store.id, comment: text.trim() }]); setEditing(null); }}><textarea rows={2} data-autofocus autoFocus maxLength={maxText} aria-label={`Комментарий к участку «${a.name}» для магазина`} placeholder="Что важно именно в этом магазине" value={text} onChange={e => setText(e.target.value)} /><div><button type="submit" className="eq-btn pri">Сохранить</button><button type="button" className="eq-btn" onClick={() => setEditing(null)}>Отмена</button></div></form>
    : comment ? <div className="pf-cm"><span>{comment}</span><button type="button" className="eq-btn ghost" onClick={() => edit(a)}>Изменить</button></div> : <button type="button" className="eq-btn ghost pf-ca" onClick={() => edit(a)}>Добавить комментарий</button>)}</div>; })}</div></section>
  <section><h3>Оборудование · {store.equipment.length}</h3><p className="dim small">Берётся из приложения «Оборудование», здесь не меняется. Кадры, положение телефона и расстояние — в «Типах оборудования».</p>{store.equipment.length > 0 && <div className="pf-l">{store.equipment.map(i => <div key={i.id}><span className="g">{itemTitle(i)}</span><PhotoSpec rule={i} frames={i.frames.length} /></div>)}</div>}</section></>;
}

type AreaProps = { area: PhotoArea | null; config: PhotoConfig; busy: boolean; onBusy: (v: boolean) => void; onBack: () => void; onDone: (text: string) => void; onError: (text: string) => void };
function AreaForm({ area, config, busy, onBusy, onBack, onDone, onError }: AreaProps) {
 const [draft, setDraft] = useState<AreaDraft>(() => areaDraft(area, config.stores)), [sure, setSure] = useState(false), set = (v: Partial<AreaDraft>) => setDraft(d => ({ ...d, ...v }));
 async function run(step: () => Promise<unknown>, text: string) {
  if (busy) return;
  onBusy(true); onError("");
  try { await step(); onBusy(false); onDone(text); } catch (e) { onBusy(false); onError((e as Error).message); }
 }
 function submit() {
  const v = areaInput(draft, config.areas, area?.id ?? null);
  if ("error" in v) { onError(v.error); return; }
  void run(() => savePhotoArea(area?.id ?? null, v.input), area ? "Участок сохранён" : "Участок добавлен");
 }
 const field = (label: string, icon: "photo" | "v" | "distance", control: ReactNode) => <div className="fld"><span><PhotoIcon name={icon} />{label}</span>{control}</div>;
 return <><div className="pf-mb"><form id="pf-area" className="pf-af" onSubmit={e => { e.preventDefault(); submit(); }}>
   <label>Название<input className="eq-inp" data-autofocus maxLength={maxAreaName} value={draft.name} placeholder="Например, витрина у эскалатора" onChange={e => set({ name: e.target.value })} /></label>
   <label>Что должно быть в кадре<textarea rows={3} maxLength={maxAreaHint} value={draft.hint} placeholder="Продавец увидит этот текст перед съёмкой" onChange={e => set({ hint: e.target.value })} /></label>
   <div className="pf-3">{field("Количество фото", "photo", <select className="eq-inp" aria-label="Количество фото" value={draft.frames} onChange={e => set({ frames: Number(e.target.value) })}>{Array.from({ length: maxAreaFrames }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select>)}
    {field("Положение телефона", "v", <select className="eq-inp" aria-label="Положение телефона" value={draft.orient} onChange={e => set({ orient: e.target.value as Orient })}><option value="">Любое</option>{Object.entries(orientNames).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>)}
    {field("Расстояние, м", "distance", <div className="pf-ds"><input className="eq-inp" inputMode="decimal" maxLength={4} placeholder="от" aria-label="Расстояние от, метров" value={draft.from} onChange={e => set({ from: e.target.value })} /><span>–</span><input className="eq-inp" inputMode="decimal" maxLength={4} placeholder="до" aria-label="Расстояние до, метров" value={draft.to} onChange={e => set({ to: e.target.value })} /></div>)}</div></form>
  <section><div className="pf-row"><h3>Где снимать · {draft.stores.length}</h3><span className="sp" /><button type="button" className="eq-btn" onClick={() => set({ stores: config.stores.map(s => s.id) })}>Все</button><button type="button" className="eq-btn" onClick={() => set({ stores: [] })}>Снять отметки</button></div>
   <div className="pf-l pf-as">{config.stores.map(s => <label key={s.id}><input type="checkbox" checked={draft.stores.includes(s.id)} onChange={e => set({ stores: e.target.checked ? [...draft.stores, s.id] : draft.stores.filter(id => id !== s.id) })} /><span className="g">{s.name}{area && s.comments[area.id] && <small>{s.comments[area.id]}</small>}</span></label>)}</div></section></div>
  <footer className="pf-mf">{area && <button type="button" className="eq-btn danger l" disabled={busy} onClick={() => { if (sure) void run(() => deletePhotoArea(area.id), "Участок удалён из справочника"); else setSure(true); }}>{sure ? "Точно удалить?" : "Удалить"}</button>}<button type="button" className="eq-btn" disabled={busy} onClick={onBack}>Отмена</button><button type="submit" form="pf-area" className="eq-btn pri" disabled={busy}>Сохранить</button></footer></>;
}
