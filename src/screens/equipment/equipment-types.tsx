"use client";
import { useEffect, useState, type FormEvent } from "react";
import { createEquipmentType, deleteEquipmentType, saveEquipmentType } from "@/entities/equipment-type/api";
import { autoGroup, changeClass, changeKind, classLabels, draftMode, kindKeys, kindLabels, kindNotes, typeGroups, whyNot, formatAlarm, formatRange, maxCodeLength, maxFrames, maxHintLength, maxTypeNameLength, modeErrors, typeCode, typeColorKeys, typeColors, typeDraft, typeGroup, typeInput, typeSuits, type EquipmentClass, type EquipmentKind, type EquipmentModel, type EquipmentType, type ModeDraft, type TypeDraft } from "@/entities/equipment-type/model";
import { formatTemp, plural, type StorageGroup } from "@/entities/storage-group/model";
import { Drawer } from "./drawer";
import { Help, modeFields, ScaleLegend, StorageIconView, TempScale, TypeBadge } from "./equipment-ui";

type Editor = { type: EquipmentType | null; draft: TypeDraft; confirmDelete: boolean };

// «Типы оборудования» of the equipment prototype: the class of equipment, the default temperature mode, the storage
// groups a type is allowed for (set by hand, a mismatch by temperature is marked) and the rules of shooting for
// the photo reports. The list goes by storage groups. Dimensions belong to models.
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
 const open = (type: EquipmentType | null) => { setError(""); setEditor({ type, draft: typeDraft(type ?? undefined, groups), confirmDelete: false }); };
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
 const preview: EquipmentType | null = editor && draft ? { id: editor.type?.id ?? -1, name: draft.name || "Новый тип", kind: draft.kind, class: draft.class, mode: draftValues && !errors.length ? draftValues as EquipmentType["mode"] : editor.type?.mode ?? null, code: draft.code.trim(), color: draft.color, frames: 1, hint: "", icon_group_id: draft.icon } : null;
 // The preview keeps the place of the type in the list and the groups of the form, so its automatic code matches.
 const previewList = !preview ? types : types.some(t => t.id === preview.id) ? types.map(t => t.id === preview.id ? preview : t) : [...types, preview];
 const previewGroups = !preview || !draft ? groups : groups.map(g => ({ ...g, type_ids: draft.groups.includes(g.id) ? [...g.type_ids.filter(id => id !== preview.id), preview.id] : g.type_ids.filter(id => id !== preview.id) }));
 const toggleGroup = (id: number, on: boolean) => setEditor(v => v && { ...v, draft: { ...v.draft, groups: on ? [...v.draft.groups, id] : v.draft.groups.filter(g => g !== id), icon: !on && v.draft.icon === id ? null : v.draft.icon } });
 const defaultOf = editor?.type ? groups.filter(g => g.default_type_id === editor.type?.id) : [];
 const typeModels = editor?.type ? models.filter(v => v.type_id === editor.type?.id) : [];
 const ownModels = typeModels.filter(v => !v.standard);

 return <>
  <div className="eq-head"><div><h1>Типы оборудования <Help>
   <p><b>Класс</b> — торговое оборудование (для хранения товара), ИТ-оборудование, мебель, инженерное или прочее. Температурный режим и группы хранения есть только у торгового.</p>
   <p><b>Тип</b> задаёт температурный режим по умолчанию, группы хранения, которые на нём можно держать, и правила съёмки для фотоотчёта. Габариты — у модели: на план ставится конкретное оборудование.</p>
   <p><b>Группы хранения</b> отмечаются вручную — в карточке типа или галочками в таблице совместимости групп хранения. Если допустимый диапазон типа не укладывается в условия группы, рядом пометка «не по температуре». ★ — тип по умолчанию для группы.</p>
   <p>Список идёт по группам хранения, в их порядке; типы без группы — в конце, по классам. <b>Код</b> на значке — свой код типа или его номер внутри группы хранения.</p>
  </Help></h1></div><span className="sp" /><button type="button" className="eq-btn pri" disabled={loading || busy} onClick={() => open(null)}>+ Добавить тип</button></div>
  <div className="eq-card"><div className="eq-tw"><table className="eq-t">
   <thead><tr><th>Тип</th><th>Группы хранения</th><th>Шкала</th><th className="r">Уставка</th><th>Допустимо</th><th>Авария</th><th className="r">Задержка</th><th className="c">Кадров</th><th className="r">Моделей</th></tr></thead>
   <tbody>{types.map(t => { const m = t.mode, linked = typeGroups(t, groups).sort((a, b) => Number(b.default_type_id === t.id) - Number(a.default_type_id === t.id)); return <tr key={t.id} className={`row${editor?.type?.id === t.id ? " selrow" : ""}`} tabIndex={0} onClick={() => open(t)} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(t); } }}>
    <td><div className="eq-sgn"><TypeBadge type={t} group={typeGroup(t, groups)} code={typeCode(t, types, groups)} /><span><b>{t.name}</b><small>{t.kind && t.kind !== "trade" ? kindLabels[t.kind] : classLabels[t.class]}</small></span></div></td>
    <td><div className="eq-chips">{t.kind && t.kind !== "trade" ? <span className="dim">{kindLabels[t.kind]} — без групп хранения</span> : linked.length ? linked.map(g => { const off = !typeSuits(m, g); return <span key={g.id} className={`eq-chip${g.default_type_id === t.id ? " g" : ""}${off ? " w" : ""}`} title={`${g.default_type_id === t.id ? "Тип по умолчанию для группы" : "Допустим для группы"}${off ? `; не по температуре: ${whyNot(m, g)}` : ""}`}>{g.default_type_id === t.id && "★ "}<StorageIconView icon={g.icon} /> {g.name}{off && " · не по температуре"}</span>; }) : <span className="dim">группы не отмечены</span>}</div></td>
    <td style={{ minWidth: 160 }}><TempScale mode={m} /></td>
    <td className="r num nw">{m ? `${formatTemp(m.set)} °C` : "—"}</td><td className="num nw">{m ? formatRange(m) : "—"}</td><td className="num nw">{m ? m.alarm_lo === null && m.alarm_hi === null ? formatAlarm(m) : <>{m.alarm_lo !== null && <span className="eq-line">ниже {formatTemp(m.alarm_lo)} °C</span>}{m.alarm_hi !== null && <span className="eq-line">выше {formatTemp(m.alarm_hi)} °C</span>}</> : "—"}</td>
    <td className="r num nw">{m ? `${m.delay} мин` : "—"}</td><td className="c num">{t.frames}</td><td className="r num">{models.filter(v => v.type_id === t.id).length}</td>
   </tr>; })}</tbody>
  </table>{loading ? <p role="status" className="eq-empty">Загрузка…</p> : !types.length && <p className="eq-empty">Типов оборудования пока нет</p>}</div></div>
  <ScaleLegend />
  {editor && draft && preview && <Drawer label="Карточка типа оборудования" busy={busy} onClose={() => setEditor(null)} title={editor.type ? editor.type.name : "Новый тип оборудования"}
   head={<div className="eq-chips"><TypeBadge type={preview} group={typeGroup(preview, previewGroups)} code={typeCode(preview, previewList, previewGroups)} /><span className="eq-chip">{kindLabels[draft.kind]}</span>{draft.kind === "trade" && <span className={`eq-chip cls-${draft.class}`}>{classLabels[draft.class]}</span>}{defaultOf.length > 0 && <span className="eq-chip g">по умолчанию для: {defaultOf.map(g => g.name).join(", ")}</span>}{editor.type && <span className="eq-chip">моделей: {typeModels.length}</span>}</div>}
   footer={editor.confirmDelete && editor.type ? ownModels.length ? <div className="eq-confirm" role="alert"><span>Тип «{editor.type.name}» нельзя удалить: у него {ownModels.length} {plural(ownModels.length, "модель", "модели", "моделей")}. Сначала удалите их или перенесите в другой тип.</span><button type="button" className="eq-btn" onClick={() => setEditor(v => v && { ...v, confirmDelete: false })}>Понятно</button></div> : <div className="eq-confirm" role="alert"><span>Удалить тип «{editor.type.name}» вместе с его стандартной моделью?{defaultOf.length ? ` ${defaultOf.length} ${plural(defaultOf.length, "группа хранения останется", "группы хранения останутся", "групп хранения останутся")} без типа по умолчанию.` : ""}</span><button type="button" className="eq-btn danger" disabled={busy} onClick={() => void remove()}>Удалить</button><button type="button" className="eq-btn" disabled={busy} onClick={() => setEditor(v => v && { ...v, confirmDelete: false })}>Отмена</button></div>
    : <>{editor.type && <button type="button" className="eq-btn danger" disabled={busy} onClick={() => setEditor(v => v && { ...v, confirmDelete: true })}>Удалить тип</button>}<span className="sp" /><button type="button" className="eq-btn" disabled={busy} onClick={() => setEditor(null)}>Отмена</button><button type="submit" form="eq-type-form" className="eq-btn pri" disabled={busy}>{busy ? "Сохранение…" : "Сохранить"}</button></>}>
   <form id="eq-type-form" className="eq-db-form" onSubmit={e => void save(e)}>
    <div className="eq-form"><label className="eq-fl full"><span>Название типа</span><input className="eq-inp" required data-autofocus maxLength={maxTypeNameLength} value={draft.name} onChange={e => update({ name: e.target.value })} /></label>
     <label className="eq-fl full"><span>Класс</span><select className="eq-inp" value={draft.kind} onChange={e => setEditor(v => v && { ...v, draft: changeKind(v.draft, e.target.value as EquipmentKind) })}>{kindKeys.map(k => <option key={k} value={k}>{kindLabels[k]} — {kindNotes[k]}</option>)}</select></label></div>
    {draft.kind !== "trade" ? <div className="eq-note">У класса «{kindLabels[draft.kind]}» нет температурного режима и групп хранения: товар на нём не хранится.</div> : <>
    <div className="eq-sec"><div className="eq-sec-h"><span className="eq-sec-t">Температурный режим по умолчанию</span><label className="eq-inline"><span>Охлаждение</span><select className="eq-inp" value={draft.class} onChange={e => setEditor(v => v && { ...v, draft: changeClass(v.draft, e.target.value as EquipmentClass) })}>{(Object.keys(classLabels) as EquipmentClass[]).map(c => <option key={c} value={c}>{classLabels[c]}</option>)}</select></label></div>
     {draft.class === "none" ? <TempScale mode={null} big /> : <>
      <div className="eq-form eq-mode">{modeFields.map(([key, label, hint]) => <label key={key} className="eq-fl"><span>{label}</span><input className="eq-inp num" inputMode="decimal" value={draft.mode[key]} onChange={e => updateMode(key, e.target.value)} />{hint && <small>{hint}</small>}</label>)}</div>
      <TempScale mode={draftValues} big />
      {errors.length > 0 && <div className="eq-errs">{errors.map(v => <div key={v}>{v}</div>)}</div>}
      <div className="eq-note">Предупреждение — температура вышла из допустимого диапазона. Авария — перешла аварийный порог и держится там дольше задержки. Модели этого типа будут наследовать режим, если не зададут свой.</div>
     </>}
    </div>
    <div className="eq-sec"><span className="eq-sec-t">Группы хранения</span>
     {groups.length ? <div className="eq-checks">{groups.map(g => { const on = draft.groups.includes(g.id), off = on && !typeSuits(draftValues && !errors.length ? draftValues as EquipmentType["mode"] : draft.class === "none" ? null : editor.type?.mode ?? null, g), def = editor.type && g.default_type_id === editor.type.id;
      return <label key={g.id} className={`eq-check${off ? " w" : ""}`} title={off ? `Не по температуре: ${whyNot(draft.class === "none" ? null : draftValues as EquipmentType["mode"], g)}` : undefined}><input type="checkbox" checked={on} onChange={e => toggleGroup(g.id, e.target.checked)} /><StorageIconView icon={g.icon} /> {g.name}{def && <span className="eq-chip g">★ по умолчанию</span>}{off && <span className="eq-chip w">не по температуре</span>}</label>; })}</div>
      : <span className="dim">Групп хранения пока нет</span>}
     <small className="dim">Товары отмеченных групп можно держать на этом оборудовании. Если группа снята, а тип был у неё по умолчанию, группа останется без типа по умолчанию.</small></div>
    </>}
    <div className="eq-form"><label className="eq-fl"><span>Код</span><input className="eq-inp num" maxLength={maxCodeLength} value={draft.code} placeholder={typeCode({ ...preview, code: "" }, previewList, previewGroups)} onChange={e => update({ code: e.target.value })} /><small>до {maxCodeLength} символов; пусто — номер типа внутри его группы хранения</small></label></div>
    {draft.kind === "trade" && draft.groups.length > 0 && preview && (() => { const auto = autoGroup(preview, previewGroups), own = groups.filter(g => draft.groups.includes(g.id));
     return <div className="eq-sec"><span className="eq-sec-t">Иконка</span><div className="eq-icpick" role="radiogroup" aria-label="Иконка группы хранения">
      <button type="button" role="radio" aria-checked={draft.icon === null} className={`eq-icb auto${draft.icon === null ? " on" : ""}`} title={auto ? `Автоматически: «${auto.name}»` : "Автоматически"} onClick={() => update({ icon: null })}>{auto && <StorageIconView icon={auto.icon} />}авто</button>
      {own.map(g => <button key={g.id} type="button" role="radio" aria-checked={draft.icon === g.id} className={`eq-icb${draft.icon === g.id ? " on" : ""}`} title={g.name} aria-label={g.name} onClick={() => update({ icon: g.id })}><StorageIconView icon={g.icon} /></button>)}</div>
      <small className="dim">Иконка одной из отмеченных групп хранения: по ней тип узнают на плане и в списках, внутри её группы нумеруется код. Авто — группа, где тип по умолчанию, иначе первая отмеченная.</small></div>; })()}
    <div className="eq-sec"><span className="eq-sec-t">Цвет</span><div className="eq-icpick" role="radiogroup" aria-label="Цвет">{typeColorKeys.map(key => <button key={key} type="button" role="radio" aria-checked={draft.color === key} className={`eq-colb eq-tc-${key}${draft.color === key ? " on" : ""}`} title={typeColors[key]} aria-label={typeColors[key]} onClick={() => update({ color: key })}><i /></button>)}</div>
     <div className="dim small">Так тип будет выглядеть на плане и в списках: <TypeBadge type={preview} group={typeGroup(preview, previewGroups)} code={typeCode(preview, previewList, previewGroups)} /></div></div>
    <div className="eq-sec"><span className="eq-sec-t">Съёмка для фотоотчёта</span><div className="eq-form"><label className="eq-fl"><span>Кадров на съёмку</span><input className="eq-inp num" type="number" min={1} max={maxFrames} value={draft.frames} onChange={e => update({ frames: e.target.value })} /></label><label className="eq-fl"><span>Положение телефона</span><select className="eq-inp" value={draft.orient} onChange={e => update({ orient: e.target.value as TypeDraft["orient"] })}><option value="">Любое</option><option value="v">Вертикально</option><option value="h">Горизонтально</option></select></label><div className="eq-fl"><span>Расстояние, м</span><div className="eq-pair"><input className="eq-inp num" inputMode="decimal" maxLength={4} placeholder="от" aria-label="Расстояние от, метров" value={draft.from} onChange={e => update({ from: e.target.value })} />–<input className="eq-inp num" inputMode="decimal" maxLength={4} placeholder="до" aria-label="Расстояние до, метров" value={draft.to} onChange={e => update({ to: e.target.value })} /></div></div><label className="eq-fl full"><span>Подсказка продавцу перед съёмкой</span><input className="eq-inp" maxLength={maxHintLength} value={draft.hint} onChange={e => update({ hint: e.target.value })} /></label></div></div>
    {typeModels.length > 0 && <div className="eq-sec"><span className="eq-sec-t">Модели этого типа</span><div className="eq-chips">{typeModels.map(v => <span key={v.id} className={`eq-chip${v.standard ? " w" : ""}`}>{v.name}{v.mode ? " · свой режим" : ""}</span>)}</div></div>}
    {error && <p role="alert" className="eq-error">{error}</p>}
   </form>
  </Drawer>}
  {toast && <div className="eq-toast" role="status">{toast}</div>}
 </>;
}
