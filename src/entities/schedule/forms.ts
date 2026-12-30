import type { Cell } from "../sales-plan/xlsx";
import { absenceNames, codes, dayLabel, dayNo, dayRu, daysOf, factOf, factText, hoursRu, isWeekend, monthEnd, monthName, monthOf, planOf, postOf, shiftOf, shiftText, tabNo, timesheetDay, totalOf, weekdaysShort, weekdayNo, type Half, type Index, type ScheduleStaff, type ScheduleStore, type StoreSheet, type TimesheetDay } from "./model";

const esc = (v: string) => v.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const storeName = (ix: Index, id: string) => ix.stores.get(id)?.name ?? "закрытый магазин";
function dayWhat(ix: Index, p: ScheduleStaff, day: string) {
 const { at, absence } = planOf(ix, p, day), f = factOf(ix, p, day);
 return { at, what: absence ? absenceNames[absence][0] : at ? storeName(ix, at) : "", shift: at ? shiftText(shiftOf(ix, p, day, at)) : "", fact: f && f.k !== "wait" ? factText(f) : "" };
}
const daysOfMonth = (month: string) => daysOf(`${month}-01`, monthEnd(month));

// The schedule of a seller for a month as a text to send.
export function staffText(ix: Index, p: ScheduleStaff, month: string) {
 return [`${p.name} — ${postOf(p).toLowerCase()}, ${storeName(ix, p.store_id)}`, `График на ${monthName(month)} ${month.slice(0, 4)}`, "", ...daysOfMonth(month).map(day => {
  const d = dayWhat(ix, p, day);
  return `${String(dayNo(day)).padStart(2, " ")} ${weekdaysShort[weekdayNo(day)]}  ${d.at ? `${d.what}, ${d.shift}` : d.what || "выходной"}${d.fact ? ` — ${d.fact}` : ""}`;
 })].join("\n");
}
export function staffHtml(ix: Index, p: ScheduleStaff, month: string) {
 return `<h1>${esc(p.name)}</h1><p>${esc(postOf(p))} · ${esc(storeName(ix, p.store_id))}</p><h2>График на ${monthName(month)} ${month.slice(0, 4)}</h2><table><thead><tr><th>Дата</th><th></th><th>Магазин</th><th>Смена</th><th>Факт</th></tr></thead><tbody>${
  daysOfMonth(month).map(day => { const d = dayWhat(ix, p, day); return `<tr${isWeekend(day) ? ' class="we"' : ""}><td>${dayNo(day)}</td><td>${weekdaysShort[weekdayNo(day)]}</td><td>${esc(d.what || "—")}</td><td>${esc(d.shift)}</td><td>${esc(d.fact)}</td></tr>`; }).join("")
 }</tbody></table><p class="sig">Ознакомлен(а): ____________________ / ${esc(p.name)} /</p>`;
}
export const staffCss = `@page{size:A4;margin:12mm}body{margin:0;font:11pt/1.35 Arial,sans-serif;color:#000}h1{font-size:17pt;margin:0}h2{font-size:13pt;margin:10pt 0 5pt}p{margin:2pt 0}table{width:100%;border-collapse:collapse}th,td{border:1px solid #999;padding:2pt 6pt;text-align:left}tr.we td{background:#eee;-webkit-print-color-adjust:exact;print-color-adjust:exact}.sig{margin-top:20pt}`;

// The printed timesheet of a store, after the form Т-13 without the columns of the payroll; always black on white.
export function t13Html(ix: Index, store: ScheduleStore, month: string, half: Half) {
 const all = daysOfMonth(month), first = half === 2 ? [] : all.slice(0, 15), second = half === 1 ? [] : all.slice(15), days = [...first, ...second];
 const cell = (d: TimesheetDay | undefined, hours: boolean) => `<td>${!d || d.wait ? "" : hours ? (d.code === "Я" ? hoursRu(d.hours) : "") : d.code}</td>`;
 const people = (ix.staff.get(store.id) ?? []).filter(p => !p.blocked_on || p.blocked_on > days[0]);
 const body = people.map((p, n) => {
  const a = first.map(d => timesheetDay(ix, p, d)), b = second.map(d => timesheetDay(ix, p, d)), ta = totalOf(a), tb = totalOf(b), t = totalOf([...a, ...b]), absent = Object.entries(t.absent);
  const when = (on: boolean, v: string | number) => on ? v : "";
  const row1 = (h: boolean) => `${Array.from({ length: 15 }, (_, i) => cell(a[i], h)).join("")}<td class="x">Х</td>`, row2 = (h: boolean) => Array.from({ length: 16 }, (_, i) => 16 + i > all.length ? '<td class="x">Х</td>' : cell(b[i], h)).join("");
  const no = (i: number) => `<td>${absent[i]?.[0] ?? ""}</td><td>${absent[i]?.[1] ?? ""}</td>`, A = first.length > 0, B = second.length > 0;
  return `<tbody><tr><td rowspan="4">${n + 1}</td><td rowspan="4" class="l">${esc(p.name)}<br><small>${esc(postOf(p))}</small></td><td rowspan="4">${esc(tabNo(p))}</td>${row1(false)}<td>${when(A, ta.days)}</td><td rowspan="2">${when(!half, t.days)}</td>${no(0)}</tr><tr>${row1(true)}<td>${when(A, hoursRu(ta.hours))}</td>${no(1)}</tr><tr>${row2(false)}<td>${when(B, tb.days)}</td><td rowspan="2">${when(!half, hoursRu(t.hours))}</td>${no(2)}</tr><tr>${row2(true)}<td>${when(B, hoursRu(tb.hours))}</td>${no(3)}</tr></tbody>`;
 }).join("");
 const sign = (who: string) => `<div><span>${who}</span><i></i><i></i><i></i><small></small><small>должность</small><small>подпись</small><small>расшифровка</small></div>`;
 return `<section class="t13"><div class="t13-h"><div><b>${esc(store.legal_entity || store.owner || " ")}</b><small>организация</small><b>Магазин «${esc(store.name)}»${store.address ? `, ${esc(store.address)}` : ""}</b><small>структурное подразделение</small></div><table><tr><th>Номер документа</th><th>Дата составления</th><th>Отчётный период с</th><th>по</th></tr><tr><td>${esc(store.code)}-${month.slice(5, 7)}${half ? `/${half}` : ""}</td><td>${dayRu(ix.today)}</td><td>${dayRu(days[0])}</td><td>${dayRu(days[days.length - 1])}</td></tr></table></div>
<h1>Табель учёта рабочего времени</h1><table class="t13-t"><colgroup><col style="width:3%"><col style="width:15%"><col style="width:5.5%">${"<col>".repeat(16)}<col style="width:6.5%"><col style="width:6.5%"><col style="width:4.5%"><col style="width:4.5%"></colgroup><thead><tr><th rowspan="3">№</th><th rowspan="3">Фамилия, имя, должность</th><th rowspan="3">Табельный номер</th><th colspan="16">Отметки о явках и неявках на работу по числам месяца</th><th colspan="2">Отработано за</th><th colspan="2">Неявки</th></tr><tr>${Array.from({ length: 15 }, (_, i) => `<th>${i + 1}</th>`).join("")}<th>Х</th><th>половину месяца</th><th>месяц</th><th rowspan="2">код</th><th rowspan="2">дни</th></tr><tr>${Array.from({ length: 16 }, (_, i) => `<th>${16 + i}</th>`).join("")}<th colspan="2">дни / часы</th></tr></thead>${body || '<tbody><tr><td colspan="23">Сотрудников нет</td></tr></tbody>'}</table>
<p class="t13-c">${Object.entries(codes).map(([k, l]) => `${k} — ${l.toLowerCase()}`).join("; ")}</p><div class="t13-s">${["Ответственное лицо", "Руководитель структурного подразделения", "Работник кадровой службы"].map(sign).join("")}</div></section>`;
}
export const t13Css = `.t13{color:#000;font:11px/1.25 Arial,sans-serif;color-scheme:light}.t13 table{border-collapse:collapse;width:100%}.t13 th,.t13 td{border:1px solid #000;padding:2px 1px;text-align:center;font-weight:400}.t13-h{display:flex;justify-content:space-between;gap:30px;align-items:flex-end}.t13-h>div{flex:1}.t13-h b{display:block;border-bottom:1px solid #000;font-weight:500;font-size:12px;padding-top:4px}.t13-h small{display:block;text-align:center;font-size:9px}.t13 .t13-h table{width:auto}.t13 .t13-h th,.t13 .t13-h td{padding:3px 9px}.t13 h1{font-size:14px;margin:12px 0 8px;text-align:center;font-weight:700}.t13 .t13-t{table-layout:fixed}.t13-t th{font-size:9.5px}.t13 .t13-t td.l{text-align:left;padding-left:4px}.t13-t .x{color:#777}.t13-t tbody{break-inside:avoid}.t13 .t13-c{font-size:9.5px;margin:8px 0 14px}.t13-s{display:grid;gap:8px;break-inside:avoid}.t13-s div{display:grid;grid-template-columns:230px 1fr .7fr 1fr;gap:0 12px;align-items:end}.t13-s i{border-bottom:1px solid #000;height:15px}.t13-s small{font-size:9px;text-align:center}`;
export const t13PageCss = `@page{size:A4 landscape;margin:9mm}body{margin:0}.t13{break-after:page}.t13:last-child{break-after:auto}${t13Css}`;

// The file of the exported timesheets: a row a person, the hours or the code of each day, the totals.
export function exportRows(sheets: StoreSheet[], days: string[]): Cell[][] {
 const absent = Object.keys(codes).filter(c => c !== "Я" && c !== "В") as (keyof typeof codes)[];
 return [["Период", `${dayRu(days[0])}–${dayRu(days[days.length - 1])}`],
  ["Магазин", "Организация", "Табельный номер", "Фамилия, имя", "Должность", ...days.map(d => `${dayNo(d)} ${weekdaysShort[weekdayNo(d)]}`), "Отработано дней", "Отработано часов", "Часов по графику", ...absent.map(c => `${c} — ${codes[c].toLowerCase()}, дней`), "Комментарии"],
  ...sheets.flatMap(s => s.rows.map(({ p, days: list, total: t }): Cell[] => [s.store.name, s.store.legal_entity || s.store.owner, p.tab_no, p.name, postOf(p), ...list.map((d): Cell => d.code === "Я" ? d.hours : d.code), t.days, t.hours, t.plan, ...absent.map(c => t.absent[c] ?? 0), list.filter(d => d.comment).map(d => `${dayLabel(d.day)}: ${d.comment}`).join("; ")]))];
}
export const exportName = (days: string[]) => `Табели ${monthOf(days[0])} ${dayNo(days[0])}-${dayNo(days[days.length - 1])}.xlsx`;
