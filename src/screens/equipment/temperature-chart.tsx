"use client";
import type { TemperatureMode } from "@/entities/equipment-type/model";
import { formatTemp } from "@/entities/storage-group/model";
import { clock, daysBetween, shiftDay, shortDay, type Reading } from "@/entities/temperature/model";
import "./temperature-chart.css";

// The temperature for two weeks over the allowed range (green) and the alarm thresholds (dashed); a unit that does not work
// breaks the line. narrow — for a phone.
export function TemperatureChart({ mode, from, today, readings, narrow }: { mode: TemperatureMode; from: string; today: string; readings: Reading[]; narrow?: boolean }) {
 const W = narrow ? 340 : 700, H = narrow ? 190 : 200, left = narrow ? 36 : 46, right = 12, top = 10, bottom = 26, step = narrow ? 3 : 2;
 const days = daysBetween(from, today) + 1;
 const values = readings.flatMap(r => r.value === null ? [] : [r.value]);
 const lo = Math.min(mode.alarm_lo ?? mode.lo - 3, ...values) - 1, hi = Math.max(mode.alarm_hi ?? mode.hi + 3, ...values) + 1;
 const x = (d: number) => left + d / days * (W - left - right), y = (v: number) => top + (hi - v) / (hi - lo) * (H - top - bottom);
 const place = (at: string) => x(daysBetween(from, at) + (Number(at.slice(11, 13)) + Number(at.slice(14, 16)) / 60) / 24);
 const lines: string[][] = [[]];
 for (const r of readings) if (r.value === null) lines.push([]); else lines.at(-1)!.push(`${place(r.at)},${y(r.value)}`);
 const marks = [mode.alarm_lo, mode.lo, mode.hi, mode.alarm_hi].filter((v): v is number => v !== null);
 return <svg className="tj-ch" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Температура за две недели">
  <rect className="band" x={left} width={W - left - right} y={y(mode.hi)} height={y(mode.lo) - y(mode.hi)} />
  {[mode.alarm_lo, mode.alarm_hi].map((v, i) => v !== null && <line key={i} className="al" x1={left} x2={W - right} y1={y(v)} y2={y(v)} />)}
  {marks.map(v => <text key={v} className="yl" x={left - 6} y={y(v) + 4}>{formatTemp(v)}</text>)}
  {Array.from({ length: Math.ceil(days / step) }, (_, i) => i * step).map(i => <text key={i} className="xl" x={x(i + .5)} y={H - 6}>{shortDay(shiftDay(from, i))}</text>)}
  {lines.map((p, i) => p.length > 1 && <polyline key={i} className="ln" points={p.join(" ")} />)}
  {readings.map((r, i) => <circle key={i} className={`pt ${r.state}`} cx={place(r.at)} cy={r.value === null ? H - bottom : y(r.value)} r={r.slot === "control" ? 5 : 3.5}><title>{`${shortDay(r.at)} ${clock(r.at)} · ${r.value === null ? "не работает" : `${formatTemp(r.value)} °C`}`}</title></circle>)}
 </svg>;
}
