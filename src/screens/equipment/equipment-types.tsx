"use client";
import { useEffect, useState, type FormEvent } from "react";
import { createEquipmentType, deleteEquipmentType, saveEquipmentType } from "@/entities/equipment-type/api";
import { changeClass, classLabels, draftMode, formatAlarm, formatRange, maxCodeLength, maxFrames, maxHintLength, maxTypeNameLength, modeErrors, typeCode, typeColorKeys, typeColors, typeDraft, typeGroup, typeInput, typeSuits, type EquipmentClass, type EquipmentModel, type EquipmentType, type ModeDraft, type TypeDraft } from "@/entities/equipment-type/model";
import { formatTemp, plural, type StorageGroup } from "@/entities/storage-group/model";
import { Drawer } from "./drawer";
import { Help, ScaleLegend, StorageIconView, TempScale, TypeBadge } from "./equipment-ui";

type Editor = { type: EquipmentType | null; draft: TypeDraft; confirmDelete: boolean };
const modeFields: [keyof ModeDraft, string, string?][] = [["set", "Уставка, °C"], ["lo", "Допустимо от, °C"], ["hi", "Допустимо до, °C"], ["alarm_lo", "Авария ниже, °C", "пусто — порога нет"], ["alarm_hi", "Авария выше, °C", "пусто — порога нет"], ["delay", "Задержка до аварии, мин", "двери, загрузка товара"]];

// «Типы оборудования» of the equipment prototype: the default temperature mode, the storage groups a type
// suits and the rules of shooting with the bot. Dimensions belong to models (later).
export function EquipmentTypes({ types, models, groups, loading, reload }: { types: EquipmentType[]; models: EquipmentModel[]; groups: StorageGroup[]; loading: boolean; reload: () => Promise<void> }) {
 const [editor, setEditor] = useState<Editor | null>(null);
 const [busy, setBusy] = useState(false);
 const [error, setError] = useState("");
 const [toast, setToast] = useState("");
 useEffect(() => {
  if (!toast) return;
  const timer = setTimeout(() => setToast(""), 2600);
  return () => clearTimeout(timer);
 }, [toast]);
 const open = (type: EquipmentType | null) => { setError(""); setEditor({ type, draft: typeDraft(type ?? undefined), confirmDelete: false }); };
 const update = (patch: Partial<TypeDraft>) => setEditor(v => v && { ...v, draft: { ...v.draft, ...patch } });
 const updateMode = (key: keyof ModeDraft, value: string) => setEditor(v => v && { ...v, draft: { ...v.draft, mode: { ...v.draft.mode, [key]: value } } });
 async function save(e: FormEvent) {
  e.preventDefault();
  if (!editor || busy) return;
  const result = typeInput(editor.draft, types, editor.type?.id ?? null);
  if ("error" in result) { setError(result.error); return; }
  setBusy(true); setError("");
  try {
   if (editor.type) await saveEquipmentType(editor.type.id, result.input); else await createEquipmentType(result.input);
   await reload();
   setEditor(null); setToast(`Тип «${result.input.name}» сохранён`);
  } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
 }
 async function remove() {
  const type = editor?.type;
  if (!type || busy) return;
  setBusy(true); setError("");
  try { await deleteEquipmentType(type.id); await reload(); setEditor(null); setToast(`Тип «${type.name}» удалён`); }
  catch (e) { setError((e as Error).message); } finally { setBusy(false); }
 }

 const draft = editor?.draft;
 const draftValues = draft && draft.class !== "none" ? draftMode(draft.mode) : null;
 const errors = draftValues ? modeErrors(draftValues) : [];
 const preview: EquipmentType | null = editor && draft ? { id: editor.type?.id ?? -1, name: draft.name || "Новый тип", class: draft.class, mode: draftValues && !errors.length ? draftValues as EquipmentType["mode"] : editor.type?.mode ?? null, code: draft.code.trim(), color: draft.color, frames: 1, hint: "" } : null;
 // The preview keeps the place of the type in the list, so its automatic code matches the list.
 const previewList = !preview ? types : types.some(t => t.id === preview.id) ? types.map(t => t.id === preview.id ? preview : t) : [...types, preview];
 const defaultOf = editor?.type ? groups.filter(g => g.default_type_id === editor.type?.id) : [];
 const typeModels = editor?.type ? models.filter(v => v.type_id === editor.type?.id) : [];
 const ownModels = typeModels.filter(v => !v.standard);

 return <>
  <div className="eq-head"><div><h1>Типы оборудования <Help>
   <p><b>Тип</b> задаёт температурный режим по умолчанию, группы хранения, которые на нём можно держать, и правила съёмки для бота. Габариты будут у модели: на план ставится конкретное оборудование.</p>
   <p><b>Группы хранения</b> в строке — те, которым тип подходит: весь его допустимый диапазон лежит внутри условий группы (группе без охлаждения подходят типы без режима). ★ — тип по умолчанию для группы.</p>
   <p><b>Код</b> на значке — свой код типа или его номер внутри группы хранения.</p>
  </Help></h1></div><span className="sp" /><button type="button" className="eq-btn pri" disabled={loading || busy} onClick={() => open(null)}>+ Добавить тип</button></div>
  <div className="eq-card"><div className="eq-tw"><table className="eq-t">
   <thead><tr><th>Тип</th><th>Группы хранения</th><th>Шкала</th><th className="r">Уставка</th><th>Допустимо</th><th>Авария</th><th className="r">Задержка</th><th className="c">Кадров</th><th className="r">Моделей</th></tr></thead>
   <tbody>{types.map(t => { const m = t.mode, suits = groups.filter(g => typeSuits(m, g)).sort((a, b) => Number(b.default_type_id === t.id) - Number(a.default_type_id === t.id)); return <tr key={t.id} className={`row${editor?.type?.id === t.id ? " selrow" : ""}`} tabIndex={0} onClick={() => open(t)} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(t); } }}>
    <td><div className="eq-sgn"><TypeBadge type={t} group={typeGroup(t, groups)} code={typeCode(t, types, groups)} /><span><b>{t.name}</b><small>{classLabels[t.class]}</small></span></div></td>
    <td><div className="eq-chips">{suits.length ? suits.map(g => g.default_type_id === t.id ? <span key={g.id} className="eq-chip g" title="Тип по умолчанию для группы">★ <StorageIconView icon={g.icon} /> {g.name}</span> : <span key={g.id} className="eq-chip" title="Подходит, но не по умолчанию"><StorageIconView icon={g.icon} /> {g.name}</span>) : <span className="dim">не подходит ни одной группе</span>}</div></td>
    <td style={{ minWidth: 160 }}><TempScale mode={m} /></td>
    <td className="r num">{m ? `${formatTemp(m.set)} °C` : "—"}</td><td className="num">{m ? formatRange(m) : "—"}</td><td className="num">{m ? formatAlarm(m) : "—"}</td>
    <td className="r num">{m ? `${m.delay} мин` : "—"}</td><td className="c num">{t.frames}</td><td className="r num">{models.filter(v => v.type_id === t.id).length}</td>
   </tr>; })}</tbody>
  </table>{loading ? <p role="status" className="eq-empty">Загрузка…</p> : !types.length && <p className="eq-empty">Типов оборудования пока нет</p>}</div></div>
  <ScaleLegend />
  {editor && draft && preview && <Drawer label="Карточка типа оборудования" busy={busy} onClose={() => setEditor(null)} title={editor.type ? editor.type.name : "Новый тип оборудования"}
   head={<div className="eq-chips"><TypeBadge type={preview} group={typeGroup(preview, groups)} code={typeCode(preview, previewList, groups)} /><span className={`eq-chip cls-${draft.class}`}>{classLabels[draft.class]}</span>{defaultOf.length > 0 && <span className="eq-chip g">по умолчанию для: {defaultOf.map(g => g.name).join(", ")}</span>}{editor.type && <span className="eq-chip">моделей: {typeModels.length}</span>}</div>}
   footer={editor.confirmDelete && editor.type ? ownModels.length ? <div className="eq-confirm" role="alert"><span>Тип «{editor.type.name}» нельзя удалить: у него {ownModels.length} {plural(ownModels.length, "модель", "модели", "моделей")}. Сначала удалите их или перенесите в другой тип.</span><button type="button" className="eq-btn" onClick={() => setEditor(v => v && { ...v, confirmDelete: false })}>Понятно</button></div> : <div className="eq-confirm" role="alert"><span>Удалить тип «{editor.type.name}» вместе с его стандартной моделью?{defaultOf.length ? ` ${defaultOf.length} ${plural(defaultOf.length, "группа хранения останется", "группы хранения останутся", "групп хранения останутся")} без типа по умолчанию.` : ""}</span><button type="button" className="eq-btn danger" disabled={busy} onClick={() => void remove()}>Удалить</button><button type="button" className="eq-btn" disabled={busy} onClick={() => setEditor(v => v && { ...v, confirmDelete: false })}>Отмена</button></div>
    : <>{editor.type && <button type="button" className="eq-btn danger" disabled={busy} onClick={() => setEditor(v => v && { ...v, confirmDelete: true })}>Удалить тип</button>}<span className="sp" /><button type="button" className="eq-btn" disabled={busy} onClick={() => setEditor(null)}>Отмена</button><button type="submit" form="eq-type-form" className="eq-btn pri" disabled={busy}>{busy ? "Сохранение…" : "Сохранить"}</button></>}>
   <form id="eq-type-form" className="eq-db-form" onSubmit={e => void save(e)}>
    <div className="eq-form"><label className="eq-fl wide"><span>Название типа</span><input className="eq-inp" required data-autofocus maxLength={maxTypeNameLength} value={draft.name} onChange={e => update({ name: e.target.value })} /></label>
     <label className="eq-fl"><span>Класс</span><select className="eq-inp" value={draft.class} onChange={e => setEditor(v => v && { ...v, draft: changeClass(v.draft, e.target.value as EquipmentClass) })}>{(Object.keys(classLabels) as EquipmentClass[]).map(c => <option key={c} value={c}>{classLabels[c]}</option>)}</select></label></div>
    <div className="eq-sec"><span className="eq-sec-t">Температурный режим по умолчанию</span>
     {draft.class === "none" ? <TempScale mode={null} big /> : <>
      <div className="eq-form">{modeFields.map(([key, label, hint]) => <label key={key} className="eq-fl"><span>{label}</span><input className="eq-inp num" inputMode="decimal" value={draft.mode[key]} onChange={e => updateMode(key, e.target.value)} />{hint && <small>{hint}</small>}</label>)}</div>
      <TempScale mode={draftValues} big />
      {errors.length > 0 && <div className="eq-errs">{errors.map(v => <div key={v}>{v}</div>)}</div>}
      <div className="eq-note">Предупреждение — температура вышла из допустимого диапазона. Авария — перешла аварийный порог и держится там дольше задержки. Модели этого типа будут наследовать режим, если не зададут свой.</div>
     </>}
    </div>
    <div className="eq-form"><label className="eq-fl"><span>Код</span><input className="eq-inp num" maxLength={maxCodeLength} value={draft.code} placeholder={typeCode({ ...preview, code: "" }, previewList, groups)} onChange={e => update({ code: e.target.value })} /><small>до {maxCodeLength} символов; пусто — номер типа внутри его группы хранения</small></label></div>
    <div className="eq-sec"><span className="eq-sec-t">Цвет</span><div className="eq-icpick" role="radiogroup" aria-label="Цвет">{typeColorKeys.map(key => <button key={key} type="button" role="radio" aria-checked={draft.color === key} className={`eq-colb eq-tc-${key}${draft.color === key ? " on" : ""}`} title={typeColors[key]} aria-label={typeColors[key]} onClick={() => update({ color: key })}><i /></button>)}</div>
     <div className="dim small">Так тип будет выглядеть на плане и в списках: <TypeBadge type={preview} group={typeGroup(preview, groups)} code={typeCode(preview, previewList, groups)} /></div></div>
    <div className="eq-sec"><span className="eq-sec-t">Съёмка через бота</span><div className="eq-form"><label className="eq-fl"><span>Кадров на съёмку</span><input className="eq-inp num" type="number" min={1} max={maxFrames} value={draft.frames} onChange={e => update({ frames: e.target.value })} /></label><label className="eq-fl wide"><span>Подсказка продавцу в боте</span><input className="eq-inp" maxLength={maxHintLength} value={draft.hint} onChange={e => update({ hint: e.target.value })} /></label></div></div>
    {typeModels.length > 0 && <div className="eq-sec"><span className="eq-sec-t">Модели этого типа</span><div className="eq-chips">{typeModels.map(v => <span key={v.id} className={`eq-chip${v.standard ? " w" : ""}`}>{v.name}{v.mode ? " · свой режим" : ""}</span>)}</div></div>}
    {error && <p role="alert" className="eq-error">{error}</p>}
   </form>
  </Drawer>}
  {toast && <div className="eq-toast" role="status">{toast}</div>}
 </>;
}
