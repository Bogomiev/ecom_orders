"use client";
import type { ReactNode } from "react";
import { formatRange, type EquipmentType, type ModeDraft, type TemperatureMode } from "@/entities/equipment-type/model";
import { formatTemp, storageIcons, type StorageGroup, type StorageIcon } from "@/entities/storage-group/model";

export function StorageIconView({ icon }: { icon: StorageIcon }) {
 // The markup is a constant of the icon set.
 return <svg className="eq-sgi" viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: storageIcons[icon][1] }} />;
}
export function GroupBadge({ group, big }: { group: Pick<StorageGroup, "icon" | "name"> | null; big?: boolean }) {
 return <span className={`eq-sgb${big ? " big" : ""}${group ? "" : " nog"}`} title={group?.name}>{group ? <StorageIconView icon={group.icon} /> : "?"}</span>;
}
export function Help({ children }: { children: ReactNode }) {
 return <details className="eq-help"><summary aria-label="Пояснение">?</summary><div>{children}</div></details>;
}

// The mark of a type on the plan and in lists: its color, the icon of its storage group and its code.
export function TypeBadge({ type, group, code }: { type: Pick<EquipmentType, "name" | "color">; group: StorageGroup | null; code: string }) {
 return <span className={`eq-tbd eq-tc-${type.color}`} title={`${type.name}${group ? ` · ${group.name}` : ""}`}>{group && <StorageIconView icon={group.icon} />}<b>{code}</b></span>;
}

// The fields of a temperature mode in three columns, the pairs one under the other: the set point and the delay,
// the allowed range «от» over «до», the alarm thresholds «ниже» over «выше».
export const modeFields: [keyof ModeDraft, string, string?][] = [["set", "Уставка, °C"], ["lo", "Допустимо от, °C"], ["alarm_lo", "Авария ниже, °C", "пусто — порога нет"], ["delay", "Задержка до аварии, мин", "двери, загрузка товара"], ["hi", "Допустимо до, °C"], ["alarm_hi", "Авария выше, °C", "пусто — порога нет"]];

// The temperature scale of a mode: alarm (red) beyond the thresholds, warning (yellow) outside the allowed
// range, allowed (green), and the set point; the big one shows the values.
export function TempScale({ mode, big }: { mode: Partial<Record<keyof TemperatureMode, number | null>> | null; big?: boolean }) {
 if (!mode) return big ? <div className="eq-note">Температура для этого типа не контролируется.</div> : <span className="dim">—</span>;
 const { set, lo, hi } = mode;
 const alarmLo = mode.alarm_lo ?? null, alarmHi = mode.alarm_hi ?? null;
 if (set == null || lo == null || hi == null || [set, lo, hi].some(Number.isNaN) || lo >= hi) return <span className="dim small">шкала появится, когда режим заполнен</span>;
 const a = alarmLo ?? lo - 5, b = alarmHi ?? hi + 5, from = Math.min(a, lo) - 3, to = Math.max(b, hi) + 3;
 const x = (v: number) => (v - from) / (to - from) * 100;
 const ticks = [alarmLo, lo, hi, alarmHi].filter((v): v is number => v !== null);
 const parts: [string, number, number][] = [];
 if (alarmLo !== null) parts.push(["c", from, alarmLo]);
 parts.push(["w", alarmLo ?? from, lo], ["g", lo, hi], ["w", hi, alarmHi ?? to]);
 if (alarmHi !== null) parts.push(["c", alarmHi, to]);
 return <div className={`eq-tsc${big ? " big" : ""}`} title={formatRange({ set, lo, hi, alarm_lo: alarmLo, alarm_hi: alarmHi, delay: 0 })}>
  {parts.map(([c, p, q], i) => <i key={i} className={c} style={{ left: `${x(p)}%`, width: `${Math.max(0, x(q) - x(p))}%` }} />)}
  <b style={{ left: `${x(set)}%` }} />
  {big && <>{tickRows(ticks.map(x)).map(([p, row], i) => <span key={i} className={`tk${row ? " low" : ""}`} style={{ left: `${p}%` }}>{formatTemp(ticks[i])}</span>)}<span className="st" style={{ left: `${x(set)}%` }}>уставка {formatTemp(set)}</span></>}
 </div>;
}
// The rows of the labels under the scale (positions in percent, in order): a label closer than 9% to the last one of
// the upper row goes to the lower row.
export function tickRows(positions: number[]): [number, number][] {
 let last = -Infinity;
 return positions.map(p => { if (p - last >= 9) { last = p; return [p, 0]; } return [p, 1]; });
}
export function ScaleLegend() {
 return <div className="eq-legend"><span><i className="g" />Допустимый диапазон</span><span><i className="w" />Предупреждение: вне диапазона, но до аварийного порога</span><span><i className="c" />Авария: за порогом дольше задержки</span><span><i className="s" />Уставка</span></div>;
}
