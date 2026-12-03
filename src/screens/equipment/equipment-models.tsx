"use client";
import { Fragment, useEffect, useState, type FormEvent } from "react";
import { createEquipmentModel, deleteEquipmentModel, saveEquipmentModel } from "@/entities/equipment-type/api";
import { changeModelType, classLabels, draftMode, formatDimensions, formatVolume, formatPassport, formatRange, maxManufacturerLength, maxModelNameLength, modeErrors, modelDraft, modelInput, modelMode, passportWarning, typeCode, typeGroup, type EquipmentModel, type EquipmentType, type ModeDraft, type ModelDraft } from "@/entities/equipment-type/model";
import { plural, type StorageGroup } from "@/entities/storage-group/model";
import { Drawer } from "./drawer";
import { Help, TempScale, TypeBadge, modeFields } from "./equipment-ui";

type Editor = { model: EquipmentModel | null; draft: ModelDraft; confirmDelete: boolean };

// «Модели оборудования» of the equipment prototype: models by type, the standard model of a type first.
export function EquipmentModels({ models, types, groups, loading, reload }: { models: EquipmentModel[]; types: EquipmentType[]; groups: StorageGroup[]; loading: boolean; reload: () => Promise<void> }) {
 const [editor, setEditor] = useState<Editor | null>(null);
 const [busy, setBusy] = useState(false);
 const [error, setError] = useState("");
 const [toast, setToast] = useState("");
 useEffect(() => {
  if (!toast) return;
  const timer = setTimeout(() => setToast(""), 2600);
  return () => clearTimeout(timer);
 }, [toast]);
 const typeByID = new Map(types.map(t => [t.id, t]));
 const badge = (t: EquipmentType) => <TypeBadge type={t} group={typeGroup(t, groups)} code={typeCode(t, types, groups)} />;
 const open = (model: EquipmentModel | null) => { setError(""); setEditor({ model, draft: modelDraft(model ?? undefined, types), confirmDelete: false }); };
 const update = (patch: Partial<ModelDraft>) => setEditor(v => v && { ...v, draft: { ...v.draft, ...patch } });
 const updateMode = (key: keyof ModeDraft, value: string) => setEditor(v => v && { ...v, draft: { ...v.draft, mode: { ...v.draft.mode, [key]: value } } });
 async function save(e: FormEvent) {
  e.preventDefault();
  if (!editor || busy) return;
  const result = modelInput(editor.draft, models, types, editor.model?.id ?? null);
  if ("error" in result) { setError(result.error); return; }
  setBusy(true); setError("");
  try {
   if (editor.model) await saveEquipmentModel(editor.model.id, result.input); else await createEquipmentModel(result.input);
   await reload();
   setEditor(null); setToast(`Модель «${result.input.name}» сохранена`);
  } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
 }
 async function remove() {
  const model = editor?.model;
  if (!model || busy) return;
  setBusy(true); setError("");
  try { await deleteEquipmentModel(model.id); await reload(); setEditor(null); setToast(`Модель «${model.name}» удалена`); }
  catch (e) { setError((e as Error).message); } finally { setBusy(false); }
 }

 const draft = editor?.draft;
 const draftType = draft ? typeByID.get(draft.type_id) : undefined;
 const ownValues = draft?.own ? draftMode(draft.mode) : null;
 const ownErrors = ownValues ? modeErrors(ownValues) : [];
 const passValues = draft ? draftMode({ ...draft.mode, lo: draft.passLo, hi: draft.passHi }) : null;
 const passLo = passValues?.lo ?? null, passHi = passValues?.hi ?? null;
 const validPass = passLo !== null && passHi !== null && !Number.isNaN(passLo) && !Number.isNaN(passHi) && passLo < passHi;
 const currentMode = draft?.own ? (ownErrors.length ? null : ownValues) : draftType?.mode ?? null;
 const warning = validPass && currentMode ? passportWarning(currentMode as { lo: number; hi: number }, passLo, passHi) : "";

 return <>
  <div className="eq-head"><div><h1>Модели оборудования <Help>
   <p><b>Модель</b> относится к типу и по умолчанию берёт его температурный режим. Если у модели свой паспортный диапазон, режим можно задать отдельно.</p>
   <p><b>Стандартная модель</b> есть у каждого типа: её ставят, когда точная модель неизвестна, чтобы оборудование всё равно было учтено с габаритами и температурным режимом типа. Она создаётся и удаляется вместе с типом.</p>
   <p>Габариты Ш×Г×В — в миллиметрах; на плане зала используются ширина и глубина.</p>
  </Help></h1></div><span className="sp" /><button type="button" className="eq-btn pri" disabled={loading || busy || !types.length} onClick={() => open(null)}>+ Добавить модель</button></div>
  <div className="eq-card"><div className="eq-tw"><table className="eq-t tree">
   <thead><tr><th>Тип → модель</th><th>Производитель</th><th className="c">Дверей</th><th className="c">Полок</th><th>Габариты, мм</th><th>Паспорт</th><th>Темп. режим</th></tr></thead>
   <tbody>{types.map(t => { const list = models.filter(m => m.type_id === t.id); return <Fragment key={t.id}>
    <tr className="grow"><td colSpan={7}><div className="eq-sgn">{badge(t)}<span><b>{t.name}</b><small>{list.length} {plural(list.length, "модель", "модели", "моделей")} · {t.mode ? formatRange(t.mode) : "без охлаждения"}</small></span></div></td></tr>
    {list.map(m => { const mode = modelMode(m, t); return <tr key={m.id} className={`row${editor?.model?.id === m.id ? " selrow" : ""}`} tabIndex={0} onClick={() => open(m)} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(m); } }}>
     <td><div className="eq-tnm"><b>{m.name}</b>{m.standard && <span className="eq-chip w">стандартная</span>}</div></td>
     <td>{m.manufacturer || <span className="dim">—</span>}</td><td className="c num">{m.doors || "—"}</td><td className="c num">{m.shelves || "—"}</td>
     <td className="num nw">{formatDimensions(m)}{m.volume_l ? <small className="eq-line dim">{formatVolume(m)}</small> : null}</td><td className="num">{formatPassport(m)}</td>
     <td>{mode ? <span className="eq-sgn"><b className="num">{formatRange(mode)}</b>{m.mode ? <span className="eq-chip p">свой</span> : <small className="dim">из типа</small>}</span> : <span className="dim">не контролируется</span>}</td>
    </tr>; })}
   </Fragment>; })}</tbody>
  </table>{loading ? <p role="status" className="eq-empty">Загрузка…</p> : !types.length && <p className="eq-empty">Сначала добавьте типы оборудования</p>}</div></div>
  {editor && draft && <Drawer label="Карточка модели оборудования" busy={busy} onClose={() => setEditor(null)} title={editor.model ? editor.model.name : "Новая модель"}
   head={<div className="eq-chips">{draftType && badge(draftType)}{draftType && <span className="eq-chip">{draftType.name}</span>}{draftType && <span className={`eq-chip cls-${draftType.class}`}>{classLabels[draftType.class]}</span>}{editor.model?.standard && <span className="eq-chip w">стандартная модель</span>}</div>}
   footer={editor.confirmDelete && editor.model ? <div className="eq-confirm" role="alert"><span>Удалить модель «{editor.model.name}»?</span><button type="button" className="eq-btn danger" disabled={busy} onClick={() => void remove()}>Удалить</button><button type="button" className="eq-btn" disabled={busy} onClick={() => setEditor(v => v && { ...v, confirmDelete: false })}>Отмена</button></div>
    : <>{editor.model && !editor.model.standard && <button type="button" className="eq-btn danger" disabled={busy} onClick={() => setEditor(v => v && { ...v, confirmDelete: true })}>Удалить модель</button>}<span className="sp" /><button type="button" className="eq-btn" disabled={busy} onClick={() => setEditor(null)}>Отмена</button><button type="submit" form="eq-model-form" className="eq-btn pri" disabled={busy}>{busy ? "Сохранение…" : "Сохранить"}</button></>}>
   <form id="eq-model-form" className="eq-db-form" onSubmit={e => void save(e)}>
    <div className="eq-form">
     <label className="eq-fl wide"><span>Название модели</span><input className="eq-inp" required data-autofocus maxLength={maxModelNameLength} value={draft.name} onChange={e => update({ name: e.target.value })} /></label>
     <label className="eq-fl wide"><span>Тип</span><select className="eq-inp" value={draft.type_id} disabled={editor.model?.standard} title={editor.model?.standard ? "Стандартная модель остаётся у своего типа" : undefined} onChange={e => setEditor(v => v && { ...v, draft: changeModelType(v.draft, Number(e.target.value), types) })}>{types.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
     <label className="eq-fl wide"><span>Производитель-Модель</span><input className="eq-inp" maxLength={maxManufacturerLength} value={draft.manufacturer} onChange={e => update({ manufacturer: e.target.value })} /></label>
     <label className="eq-fl"><span>Дверей</span><input className="eq-inp num" inputMode="numeric" value={draft.doors} onChange={e => update({ doors: e.target.value })} /></label>
     <label className="eq-fl"><span>Полок / ярусов</span><input className="eq-inp num" inputMode="numeric" value={draft.shelves} onChange={e => update({ shelves: e.target.value })} /></label>
    </div>
    <div className="eq-sec"><span className="eq-sec-t">Габариты и объём</span><div className="eq-form">
     <label className="eq-fl"><span>Ширина, мм</span><input className="eq-inp num" inputMode="numeric" value={draft.width} onChange={e => update({ width: e.target.value })} /></label>
     <label className="eq-fl"><span>Глубина, мм</span><input className="eq-inp num" inputMode="numeric" value={draft.depth} onChange={e => update({ depth: e.target.value })} /></label>
     <label className="eq-fl"><span>Высота, мм</span><input className="eq-inp num" inputMode="numeric" value={draft.height} onChange={e => update({ height: e.target.value })} /><small>пусто — неизвестно</small></label>
     <label className="eq-fl"><span>Внутренний объём, л</span><input className="eq-inp num" inputMode="numeric" value={draft.volume} onChange={e => update({ volume: e.target.value })} /><small>пусто — неизвестен</small></label>
    </div></div>
    {draftType?.mode ? <div className="eq-sec"><span className="eq-sec-t">Температурный режим</span>
     <div className="eq-form"><label className="eq-fl"><span>Паспорт от, °C</span><input className="eq-inp num" inputMode="decimal" value={draft.passLo} onChange={e => update({ passLo: e.target.value })} /></label><label className="eq-fl"><span>Паспорт до, °C</span><input className="eq-inp num" inputMode="decimal" value={draft.passHi} onChange={e => update({ passHi: e.target.value })} /><small>диапазон производителя; пусто — неизвестен</small></label></div>
     <label className="eq-layers"><input type="checkbox" checked={draft.own} onChange={e => update({ own: e.target.checked })} /> Свой режим для этой модели (иначе — как у типа «{draftType.name}»: {formatRange(draftType.mode)})</label>
     {draft.own && <div className="eq-form eq-mode">{modeFields.map(([key, label, hint]) => <label key={key} className="eq-fl"><span>{label}</span><input className="eq-inp num" inputMode="decimal" value={draft.mode[key]} onChange={e => updateMode(key, e.target.value)} />{hint && <small>{hint}</small>}</label>)}</div>}
     <TempScale mode={draft.own ? ownValues : draftType.mode} big />
     {ownErrors.length > 0 && <div className="eq-errs">{ownErrors.map(v => <div key={v}>{v}</div>)}</div>}
     {warning && <div className="eq-warn">{draft.own ? warning : "Режим типа выходит за паспорт модели — задайте для модели свой режим."}</div>}
    </div> : draftType && <div className="eq-note">Тип «{draftType.name}» без охлаждения — температура не контролируется.</div>}
    {error && <p role="alert" className="eq-error">{error}</p>}
   </form>
  </Drawer>}
  {toast && <div className="eq-toast" role="status">{toast}</div>}
 </>;
}
