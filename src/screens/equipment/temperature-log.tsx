"use client";
import { useEffect, useState } from "react";
import { formatRange } from "@/entities/equipment-type/model";
import { loadTemperatureLog } from "@/entities/temperature/api";
import { clock, formatValue, shortDay, slotName, stateNames, type TemperatureLog, type TemperatureUnit } from "@/entities/temperature/model";
import { Drawer } from "./drawer";
import { TemperatureChart } from "./temperature-chart";
import { UnitMark, type MarkedUnit, type References } from "./temperature-ui";

// The unit of the journal: of a check or of a request.
export type LoggedUnit = MarkedUnit & Pick<TemperatureUnit, "id" | "mode">;

// The journal of a unit for two weeks: the chart and every reading, the last one first.
export function UnitLog({ unit, references, onClose }: { unit: LoggedUnit; references: References; onClose: () => void }) {
 const [log, setLog] = useState<TemperatureLog | null>(null);
 const [error, setError] = useState("");
 useEffect(() => {
  let active = true;
  loadTemperatureLog(unit.id).then(v => { if (active) setLog(v); }, (e: Error) => { if (active) setError(e.message); });
  return () => { active = false; };
 }, [unit.id]);
 return <Drawer label="Журнал температур оборудования" title="Журнал температур" onClose={onClose}
  head={<div className="tj-uh"><UnitMark unit={unit} references={references} /><span className="eq-chip">допустимо {formatRange(unit.mode)}</span></div>}>
  {error && <p role="alert" className="eq-error">{error}</p>}
  {!log && !error && <p role="status" className="eq-empty">Загрузка…</p>}
  {log && !log.readings.length && <p className="eq-empty">Замеров за две недели нет.</p>}
  {log && log.readings.length > 0 && <>
   <TemperatureChart mode={log.unit.mode} from={log.from} today={log.today} readings={log.readings} />
   <div className="eq-card"><div className="eq-tw"><table className="eq-t">
    <thead><tr><th>Дата</th><th>Время</th><th className="r">°C</th><th>Состояние</th><th>Замер</th><th>Кто внёс</th></tr></thead>
    <tbody>{log.readings.toReversed().map((r, i) => <tr key={i} className={r.state === "crit" || r.state === "off" ? "tj-al" : ""}>
     <td className="num">{shortDay(r.at)}</td><td className="num">{clock(r.at)}</td><td className={`r num tj-v ${r.state}`}>{formatValue(r.value)}</td>
     <td><span className={`eq-chip ${stateNames[r.state][0]}`}>{stateNames[r.state][1]}</span>{r.reported && <small className="tj-told">управляющему сообщили</small>}</td>
     <td>{slotName(log.readings, log.readings.length - 1 - i)}</td><td>{r.employee}</td>
    </tr>)}</tbody>
   </table></div></div>
  </>}
 </Drawer>;
}
