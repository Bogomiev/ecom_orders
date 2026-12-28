"use client";

import { useEffect, useState } from "react";
import { clock, formatValue, relativeDay, type SlotName, type TemperatureUnit } from "@/entities/temperature/model";
import { useStoreTemperatures } from "../model/use-store-temperatures";
import { TemperatureWindow } from "./temperature-window";
import { Glyph, UnitBadge, unitTitle } from "./temperature-ui";
import "./temperatures.css";

const slotTitles: Record<SlotName, string> = { morning: "Утренний замер", evening: "Вечерний замер" };
// ask — the store asks for a request for the unit; works — it says the unit works again.
export type Opened = { slot: SlotName } | { unit: number; ask?: boolean; works?: boolean };

// «Журнал температур» in «Задания» of the store: the morning or the evening check of all the cooled equipment, a task of its
// own for every unit to control (it is out of its mode or has been repaired). The units that do not work are in the requests of
// «Сервис-деск», here is only one without a request. onCount tells the number of tiles.
export function TemperatureTasks({ storeID, onCount }: { storeID: string; onCount: (n: number) => void }) {
 const { view, error, save } = useStoreTemperatures(storeID);
 const [opened, setOpened] = useState<Opened | null>(null);
 const [message, setMessage] = useState("");
 useEffect(() => { if (!message) return; const timer = setTimeout(() => setMessage(""), 5000); return () => clearTimeout(timer); }, [message]);

 const measured = view !== null && view.store.na === "" ? view : null;
 // A unit not measured today yet waits for the check, not for a control.
 const control = measured ? measured.units.filter(u => u.problem && (u.problem.repaired || !u.problem.off && !u.problem.stale)).sort((a, b) => (a.problem!.due || "99").localeCompare(b.problem!.due || "99")) : [];
 const broken = measured ? measured.units.filter(u => u.problem?.off && !u.request) : [];
 const slot: SlotName | null = !measured ? null : measured.store.evening.fill ? "evening" : measured.store.morning.fill ? "morning"
  : measured.store.evening.fix ? "evening" : measured.store.morning.fix ? "morning" : null;
 const count = control.length + broken.length + (slot ? 1 : 0);
 useEffect(() => { onCount(count); }, [count, onCount]);

 const controlTile = (u: TemperatureUnit) => { const p = u.problem!; return <button key={u.id} type="button" className={`tt tt-tile act${p.late ? " late" : ""}`} onClick={() => setOpened({ unit: u.id })}>
  <span className="ico"><Glyph name="thermometer" /></span>
  <span className="txt"><b>Контроль температуры</b><span className="un"><UnitBadge unit={u} view={measured!} /><span>{unitTitle(u, measured!)}</span>{p.repaired ? <em className="aft">после ремонта</em> : <em className={p.crit ? "crit" : "warn"}>{formatValue(p.value)} °C</em>}</span>{u.request && <small>Заявка № {u.request.number}</small>}</span>
  <span className="due"><small>{!p.due ? "контроль" : p.late ? "просрочено" : "замер в"}</small><b>{p.due || "утром"}</b></span></button>; };
 const slotTile = (name: SlotName) => {
  const s = measured!.store[name], done = s.at !== "", late = !done && s.state === "missed" || !done && clock(measured!.now) > s.due;
  return <button key={name} type="button" className={`tt tt-tile${done ? "" : late ? " act late" : " act"}`} onClick={() => setOpened({ slot: name })}>
   <span className="ico"><Glyph name="journal" /></span>
   <span className="txt"><b>Журнал температур</b><small>{slotTitles[name]} · {done ? `сдан в ${clock(s.at)}` : late ? `срок был до ${s.due}` : `до ${s.due}`}</small></span>
   {done ? <span className="tt-pill g">Выполнено</span> : late && <span className="tt-pill c">Просрочено</span>}</button>;
 };
 const brokenTile = (u: TemperatureUnit) => <button key={u.id} type="button" className="tt tt-tile" onClick={() => setOpened({ unit: u.id })}>
  <span className="ico"><Glyph name="thermometer" /></span>
  <span className="txt"><b>Не работает</b><span className="un"><UnitBadge unit={u} view={measured!} /><span>{unitTitle(u, measured!)}</span></span></span>
  <span className="due"><small>с</small><b>{relativeDay(u.problem!.since, measured!.today) === "сегодня" ? clock(u.problem!.since) : relativeDay(u.problem!.since, measured!.today)}</b></span></button>;

 return <>
  {error && <p role="alert" className="text-sm text-red-600">Журнал температур: {error}</p>}
  {measured && <>{control.map(controlTile)}{slot && slotTile(slot)}{broken.map(brokenTile)}</>}
  {message && <p role="status" className="tt tt-msg">{message}</p>}
  {opened && measured && <TemperatureWindow opened={opened} view={measured} onClose={() => setOpened(null)} onSaved={(v, text) => { save(v); setOpened(null); setMessage(text); }} />}
 </>;
}
