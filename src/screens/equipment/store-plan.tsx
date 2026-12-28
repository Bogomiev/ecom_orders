"use client";
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { formatDimensions, type EquipmentModel, type EquipmentType, type TypeColor } from "@/entities/equipment-type/model";
import { storageIcons, type StorageGroup, type StorageIcon } from "@/entities/storage-group/model";
import { unitName, type LayoutStatus, type PlanSpot, type StoreHall, type StoreUnit } from "@/entities/store-equipment/model";
import { boxOf, clampSpot, clashing, doorBox, doorWidth, fitHall, footprint, findSpot, frontNames, layoutStatuses, layoutStatusKeys, maxHall, metres, minHall, moveSpot, newHall, parseMetres, placeAll, planStep, turned, turnSpot, type PlacedUnit } from "@/entities/store-equipment/plan";
import "./store-plan.css";

// The plan being shown or drawn: the hall (null — not drawn), the status and where the units stand.
export type Plan = { hall: StoreHall | null; status: LayoutStatus; spots: ReadonlyMap<number, PlanSpot> };
// A unit as the plan shows it.
export type PlanUnit = { unit: StoreUnit; type: EquipmentType | undefined; model: EquipmentModel | undefined; code: string; icon: StorageIcon | null; badge: ReactNode };

export function LayoutChip({ status, drawn }: { status: LayoutStatus | undefined; drawn: boolean }) {
 const [title, tone] = layoutStatuses[status ?? "dev"];
 return drawn ? <span className={`eq-chip ${tone}`}>{title}</span> : <span className="eq-chip">Не нарисована</span>;
}

// «Планировка» of the prototype: the hall from above with the units to scale. draft — the plan being drawn (null — it is only
// shown); it is kept by the page, so nothing is lost while the table is looked at.
export function StorePlan({ plan, draft, units, busy, error, onDraft, onSave, onOpen }: {
 plan: Plan; draft: Plan | null; units: PlanUnit[]; busy: boolean; error: string; onDraft: (v: Plan | null) => void; onSave: () => void; onOpen: (unit: StoreUnit) => void;
}) {
 const [selected, setSelected] = useState<number | null>(null), [note, setNote] = useState("");
 const shown = draft ?? plan, hall = shown.hall ?? (draft ? newHall : null), editing = draft !== null;
 const placed: (PlanUnit & PlacedUnit)[] = units.flatMap(u => { const spot = shown.spots.get(u.unit.id); return spot ? [{ ...u, id: u.unit.id, size: footprint(u.model), spot }] : []; });
 const off = units.filter(u => !shown.spots.has(u.unit.id)), bad = hall ? clashing(placed, hall) : new Set<number>();
 const current = units.find(u => u.unit.id === selected), at = placed.find(u => u.id === selected);
 const types = [...new Map(units.flatMap(u => u.type ? [[u.type.id, u.type] as const] : [])).values()];

 const put = (id: number, spot: PlanSpot | null) => {
  if (!draft) return;
  const spots = new Map(draft.spots);
  if (spot) spots.set(id, spot); else spots.delete(id);
  setNote(""); onDraft({ ...draft, spots });
 };
 function place(u: PlanUnit) {
  if (!hall) return;
  setSelected(u.unit.id);
  const spot = findSpot(footprint(u.model), placed.map(v => boxOf(v.spot, v.size)), hall);
  if (spot) put(u.unit.id, spot); else setNote("На плане нет свободного места: увеличьте зал или подвиньте оборудование.");
 }
 function placeRest() {
  if (!hall || !draft) return;
  const { spots, missed } = placeAll(off.map(u => ({ id: u.unit.id, size: footprint(u.model) })), placed, hall);
  onDraft({ ...draft, spots: new Map([...draft.spots, ...spots]) });
  setNote(missed ? `Не поместилось: ${missed}. Увеличьте зал или расставьте вручную.` : "Оборудование расставлено вдоль стен. Поправьте его перетаскиванием.");
 }
 function resize(part: Partial<StoreHall>) {
  if (!hall || !draft) return;
  const next = fitHall({ ...hall, ...part });
  // Only the units of the plan are moved; one deleted meanwhile is left out on saving.
  setNote(""); onDraft({ ...draft, hall: next, spots: new Map(placed.map(v => [v.id, clampSpot(v.spot, v.size, next)])) });
 }

 return <div className={`pl${editing ? " edit" : ""}`}>
  {editing ? <div className="eq-toolbar">
    <button type="button" className="eq-btn pri" disabled={busy} onClick={onSave}>{busy ? "Сохранение…" : "Сохранить"}</button>
    <button type="button" className="eq-btn" disabled={busy} onClick={() => { setNote(""); onDraft(null); }}>Отмена</button>
    <label className="eq-rlab">Статус <select className="eq-inp" value={draft.status} disabled={busy} onChange={e => onDraft({ ...draft, status: e.target.value as LayoutStatus })}>{layoutStatusKeys.map(k => <option key={k} value={k}>{layoutStatuses[k][0]}</option>)}</select></label>
    <span className="sp" />
    <Metres label="Ширина зала, м" value={hall!.width} min={minHall} max={maxHall} onChange={width => resize({ width })} />
    <Metres label="Глубина, м" value={hall!.depth} min={minHall} max={maxHall} onChange={depth => resize({ depth })} />
    <Metres label="Вход от левого угла, м" value={hall!.door} min={doorWidth / 2} max={hall!.width - doorWidth / 2} onChange={door => resize({ door })} />
   </div>
   : <div className="eq-toolbar"><button type="button" className="eq-btn pri" onClick={() => { setNote(""); onDraft({ ...plan, hall: plan.hall ?? newHall }); }}>Редактировать планировку</button><LayoutChip status={plan.status} drawn={plan.hall !== null} />
    {hall && <span className="dim num">зал {metres(hall.width)} × {metres(hall.depth)} м · {Math.round(hall.width * hall.depth / 10000)} м²</span>}</div>}
  {error && <p role="alert" className="eq-error">{error}</p>}
  {editing && <p className="pl-hint">Перетаскивайте оборудование. Выбранное двигают стрелки — на 10 см, с Shift — на 50 см, R — поворот.{plan.hall === null && " Размеры зала пока примерные — укажите настоящие."}</p>}
  {!hall ? <div className="eq-note">Планировка ещё не нарисована. Нажмите «Редактировать планировку».</div> : <div className="pl-body"><div className="pl-hall">
   <Hall hall={hall} placed={placed} bad={bad} selected={selected} editing={editing && !busy} onSelect={setSelected} onMove={put} />
   <div className="eq-legend pl-legend">{types.map(t => <span key={t.id}><i className={`pl-lg eq-tc-${t.color}`} />{t.name}</span>)}<span><i className="pl-dz" />Проход у входа</span><span>Жирная сторона — фасад, к покупателю</span></div></div>
  <div className="pl-side">
  {(bad.size > 0 || editing) && <p role="status" className="pl-note"><span className={`eq-chip${bad.size ? " c" : ""}`}>{bad.size ? `Пересечений: ${bad.size}` : "Пересечений нет"}</span></p>}
  {current ? <div className="pl-sel">
   <div className="pl-selh">{current.badge}{bad.has(current.unit.id) && <span className="eq-chip c">пересечение</span>}
    <span className="sp" /><button type="button" className="eq-btn" onClick={() => onOpen(current.unit)}>Карточка</button></div>
   <div><b>{unitName(current.unit, current.model) || current.type?.name}</b><p className="dim">{[current.type?.name, current.unit.place].filter(Boolean).join(" · ")}</p></div>
   {at ? <div className="eq-kv"><span>Положение</span><span className="num">{metres(at.spot.x)}; {metres(at.spot.y)} м от левого верхнего угла</span>
     <span>Габариты</span><span className="num">{current.model?.width_mm && current.model.depth_mm ? `${formatDimensions(current.model)} мм` : <>не указаны у модели, на плане {at.size.w * 10}×{at.size.d * 10} мм</>}</span><span>Фасад</span><span>{frontNames[at.spot.rot]}</span></div>
    : <p className="dim">Ещё не на плане.</p>}
   {editing && <div className="eq-toolbar">{at ? <>
     {([["←", "Влево", -1, 0], ["↑", "Вверх", 0, -1], ["↓", "Вниз", 0, 1], ["→", "Вправо", 1, 0]] as const).map(([sign, title, dx, dy]) => <button key={title} type="button" className="eq-btn ico" aria-label={title} title={title} disabled={busy} onClick={() => put(at.id, moveSpot(at.spot, at.spot.x + dx * planStep, at.spot.y + dy * planStep, at.size, hall))}>{sign}</button>)}
     <button type="button" className="eq-btn" disabled={busy} onClick={() => put(at.id, turnSpot(at.spot, -90, at.size, hall))}>⟲ Повернуть</button>
     <button type="button" className="eq-btn" disabled={busy} aria-label="Повернуть по часовой стрелке" onClick={() => put(at.id, turnSpot(at.spot, 90, at.size, hall))}>⟳</button>
     <button type="button" className="eq-btn" disabled={busy} onClick={() => put(at.id, null)}>Убрать с плана</button></>
    : <button type="button" className="eq-btn pri" disabled={busy} onClick={() => place(current)}>Поставить на план</button>}</div>}
  </div> : units.length > 0 && <p className="dim">Нажмите на оборудование, чтобы выбрать его.</p>}
  {note && <p role="status" className="pl-note">{note}</p>}
  {off.length > 0 && <div className="pl-off"><span className="dim">Не на плане:</span>{off.map(u => <button key={u.unit.id} type="button" className={u.unit.id === selected ? "on" : ""} aria-pressed={u.unit.id === selected} title={editing ? "Поставить на план" : undefined} disabled={busy} onClick={() => editing ? place(u) : setSelected(u.unit.id)}>{u.badge} {unitName(u.unit, u.model) || u.type?.name}</button>)}
   {editing && off.length > 1 && <button type="button" className="all" disabled={busy} onClick={placeRest}>Расставить все вдоль стен</button>}</div>}
  </div></div>}
  {!units.length && <p className="dim">Оборудования в точке пока нет. Добавьте его кнопкой «+ Добавить».</p>}
 </div>;
}

// A size typed in metres: taken on leaving the field or Enter; a wrong one returns to the last right one.
function Metres({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (cm: number) => void }) {
 const [text, setText] = useState<string | null>(null);
 const wrong = text !== null && parseMetres(text, min, max) === null;
 function done() {
  const v = text === null ? null : parseMetres(text, min, max);
  setText(null);
  if (v !== null && v !== value) onChange(v);
 }
 return <label className="eq-rlab">{label} <input className="eq-inp num pl-m" inputMode="decimal" aria-invalid={wrong} title={`От ${metres(min)} до ${metres(max)} м`} value={text ?? metres(value)} onFocus={e => e.currentTarget.select()} onChange={e => setText(e.target.value)} onBlur={done} onKeyDown={e => { if (e.key === "Enter") done(); if (e.key === "Escape") { e.stopPropagation(); setText(null); } }} /></label>;
}

const lines = (to: number) => Array.from({ length: Math.ceil(to / 50) - 1 }, (_, i) => (i + 1) * 50);
function Hall({ hall, placed, bad, selected, editing, onSelect, onMove }: {
 hall: StoreHall; placed: (PlanUnit & PlacedUnit)[]; bad: ReadonlySet<number>; selected: number | null; editing: boolean; onSelect: (id: number) => void; onMove: (id: number, spot: PlanSpot) => void;
}) {
 const svg = useRef<SVGSVGElement>(null), drag = useRef<{ id: number; dx: number; dy: number } | null>(null), [dragged, setDragged] = useState<number | null>(null);
 useEffect(() => { if (!editing) drag.current = null; }, [editing]);
 const { width: W, depth: D } = hall, font = Math.max(14, Math.min(W, D * 1.6) / 48), door = doorBox(hall);
 // The point of the event in the centimetres of the hall.
 const point = (e: PointerEvent) => new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse());
 function down(e: PointerEvent<SVGGElement>, u: PlacedUnit) {
  if (e.button !== 0) return;
  onSelect(u.id);
  if (!editing) return;
  const p = point(e);
  e.currentTarget.setPointerCapture(e.pointerId);
  drag.current = { id: u.id, dx: p.x - u.spot.x, dy: p.y - u.spot.y }; setDragged(u.id);
 }
 function move(e: PointerEvent<SVGGElement>, u: PlacedUnit) {
  if (drag.current?.id !== u.id) return;
  const p = point(e), next = moveSpot(u.spot, p.x - drag.current.dx, p.y - drag.current.dy, u.size, hall);
  if (next.x !== u.spot.x || next.y !== u.spot.y) onMove(u.id, next);
 }
 const up = () => { drag.current = null; setDragged(null); };
 function key(e: KeyboardEvent<SVGGElement>, u: PlacedUnit) {
  if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(u.id); return; }
  if (!editing || e.ctrlKey || e.metaKey || e.altKey) return;
  const s = e.shiftKey ? 50 : planStep, by = ({ ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] } as Record<string, [number, number]>)[e.key];
  const next = by ? moveSpot(u.spot, u.spot.x + by[0], u.spot.y + by[1], u.size, hall) : e.code === "KeyR" ? turnSpot(u.spot, 90, u.size, hall) : null;
  if (next) { e.preventDefault(); onSelect(u.id); onMove(u.id, next); }
 }
 return <svg ref={svg} className="pl-svg" viewBox={`-34 -46 ${W + 64} ${D + 96}`} role="group" aria-label={`План торгового зала ${metres(W)} на ${metres(D)} м`}>
  <rect className="room" width={W} height={D} />
  {lines(W).map(x => <line key={`x${x}`} className={x % 100 ? "g1" : "g2"} x1={x} x2={x} y1={0} y2={D} />)}{lines(D).map(y => <line key={`y${y}`} className={y % 100 ? "g1" : "g2"} x1={0} x2={W} y1={y} y2={y} />)}
  <rect className="dz" x={door.x} y={door.y} width={door.w} height={door.d} />
  <line className="door" x1={door.x} x2={door.x + door.w} y1={D} y2={D} />
  <text className="lbl" x={hall.door} y={D + 34} fontSize={font}>вход</text>
  <text className="lbl" x={W / 2} y={-14} fontSize={font}>{metres(W)} м</text>
  <text className="lbl" x={-14} y={D / 2} fontSize={font} transform={`rotate(-90 -14 ${D / 2})`}>{metres(D)} м</text>
  {placed.map(u => { const t = turned(u.size, u.spot.rot), text = Math.min(font * .85, t.d * .34, t.w / 3.2), icon = u.icon ? text * 1.05 : 0, pad = Math.max(4, text * .3), line = Math.max(icon, text);
   const front = { 0: [0, t.d, t.w, t.d], 90: [0, 0, 0, t.d], 180: [0, 0, t.w, 0], 270: [t.w, 0, t.w, t.d] }[u.spot.rot] ?? [0, 0, 0, 0];
   const color: TypeColor = u.type?.color ?? "gray", name = `${u.code} · ${u.type?.name ?? ""} · ${unitName(u.unit, u.model)}${bad.has(u.id) ? " · пересечение" : ""}`;
   return <g key={u.id} role="button" tabIndex={0} aria-pressed={u.id === selected} aria-label={name} className={`fi eq-tc-${color}${u.id === selected ? " sel" : ""}${bad.has(u.id) ? " clash" : ""}${dragged === u.id ? " drag" : ""}`} transform={`translate(${u.spot.x},${u.spot.y})`}
    onPointerDown={e => down(e, u)} onPointerMove={e => move(e, u)} onPointerUp={up} onPointerCancel={up} onKeyDown={e => key(e, u)}>
    <title>{name}</title><rect width={t.w} height={t.d} rx={3} /><line className="fr" x1={front[0]} y1={front[1]} x2={front[2]} y2={front[3]} />
    {/* The markup is a constant of the icon set. */}
    {u.icon && <g className="tic" transform={`translate(${pad},${pad + (line - icon) / 2}) scale(${icon / 24})`} dangerouslySetInnerHTML={{ __html: storageIcons[u.icon][1] }} />}
    <text x={pad + icon + (icon ? text * .12 : 0)} y={pad + line / 2} fontSize={text}>{u.code}</text></g>; })}
 </svg>;
}
