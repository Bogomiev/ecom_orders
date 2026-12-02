"use client";

import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { importPlan, loadPlanYear } from "@/entities/sales-plan/api";
import {
 daysIn, millions, moment, monthClosed, monthLower, monthNames, parseSheet, planIndex, plural, rubles, sheetLayout, templateRows,
 type ImportRow, type PlanStore, type PlanYear,
} from "@/entities/sales-plan/model";
import { sheetName } from "@/entities/sales-plan/split";
import { readSheet, type Sheet } from "@/entities/sales-plan/xlsx";
import { Icon, Modal, saveXlsx } from "./ui";

export function downloadTemplate(stores: PlanStore[], year: number, month: number) {
 saveXlsx(`Шаблон плана продаж — ${monthLower(month)} ${year}.xlsx`, sheetName(year, month), templateRows(stores), [8, 34, 18]);
}

const statusChip: Record<ImportRow["status"], [string, string]> = {
 ok: ["g", "ОК"], notFound: ["c", "Магазин не найден"], mismatch: ["c", "Код и название — разные магазины"], noAmount: ["c", "Нет суммы"], duplicate: ["w", "Повтор — пропущен"], total: ["", "Итог — пропущен"],
};
const thisYear = () => new Date().getFullYear();

// The upload of a month from a file: the file is read here, the rows are checked against the stores and shown
// before the plan is replaced. A closed (past) month takes a separate confirmation with the reason of the change.
export function ImportDialog({ stores, initial, onClose, onDone }: { stores: PlanStore[]; initial: { year: number; month: number }; onClose: () => void; onDone: (year: number, month: number, text: string) => void }) {
 const [target, setTarget] = useState(initial);
 const [existing, setExisting] = useState<{ key: string; plan: PlanYear | null }>({ key: "", plan: null });
 const [file, setFile] = useState<{ name: string; sheet: Sheet } | null>(null);
 // The plan column chosen by hand (null: found by its header).
 const [column, setColumn] = useState<number | null>(null);
 const [error, setError] = useState("");
 const [busy, setBusy] = useState(false);
 const [over, setOver] = useState(false);
 const [showMissing, setShowMissing] = useState(false);
 // The confirmation of an upload for a closed month.
 const [confirm, setConfirm] = useState<{ reason: string; checked: boolean } | null>(null);
 const input = useRef<HTMLInputElement>(null);
 useEffect(() => {
  let active = true;
  loadPlanYear(target.year).then(plan => { if (active) setExisting({ key: String(target.year), plan }); }, () => {});
  return () => { active = false; };
 }, [target.year]);
 const plan = existing.key === String(target.year) ? existing.plan : null;
 const index = useMemo(() => planIndex(plan), [plan]);
 const before = plan?.months[target.month - 1] ?? null;
 const monthPlans = plan ? plan.plans.filter(p => p.month === target.month) : [];
 const edits = monthPlans.filter(p => p.edited_at).length;
 const splits = monthPlans.filter(p => p.day_method).length;
 const closed = plan ? monthClosed(target.year, target.month, plan.current) : false;
 const layout = useMemo(() => file ? sheetLayout(file.sheet, target, column) : null, [file, target, column]);
 const rows: ImportRow[] = useMemo(() => file && layout ? parseSheet(file.sheet, stores, layout) : [], [file, layout, stores]);
 const ok = rows.filter(r => r.status === "ok");
 const bad = rows.filter(r => r.status !== "ok" && r.status !== "total");
 const days = daysIn(target.year, target.month);
 const got = new Set(ok.map(r => r.store?.id));
 const missing = file ? stores.filter(s => !got.has(s.id)) : [];
 const sum = ok.reduce((a, r) => a + (r.amount ?? 0), 0);
 const years = [thisYear() - 1, thisYear(), thisYear() + 1];

 async function read(f: File) {
  setError("");
  try {
   const sheet = await readSheet(f.name, new Uint8Array(await f.arrayBuffer()));
   if (!parseSheet(sheet, stores, sheetLayout(sheet, target)).length) { setError("В файле не нашлось строк с магазинами."); return; }
   setColumn(null);
   setFile({ name: f.name, sheet });
  } catch (e) { setError(`Не удалось прочитать файл: ${(e as Error).message}`); }
 }
 function drop(e: DragEvent) { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f && !confirm) void read(f); }
 async function apply() {
  if (!file || !ok.length) return;
  // A closed month: the confirmation first.
  if (closed && !confirm?.checked) { setConfirm({ reason: "", checked: false }); return; }
  setBusy(true);
  try {
   await importPlan(target.year, target.month, file.name, ok.map(r => ({ store_id: r.store?.id ?? "", amount: r.amount ?? 0, ...(r.periods ? { periods: r.periods } : {}) })), closed ? { reason: confirm?.reason ?? "" } : undefined);
   onDone(target.year, target.month, `План на ${monthLower(target.month)} ${target.year} загружен${closed ? " после подтверждения" : ""}: ${plural(ok.length, ["магазин", "магазина", "магазинов"])}, ${millions(sum)} млн ₽`);
  } catch (e) { setError((e as Error).message); setBusy(false); }
 }

 if (confirm && file) {
  const oldSum = before ? index.totals[target.month - 1] : 0, oldCount = before ? index.counts[target.month - 1] : 0;
  const changed = ok.filter(r => index.get(r.store?.id ?? "", target.month)?.amount !== r.amount).length
   + monthPlans.filter(p => p.amount !== null && !got.has(p.store_id)).length;
  const d = oldSum ? (sum / oldSum - 1) * 100 : null;
  return <Modal label="Подтверждение загрузки за прошедший месяц" title={<span className="sp-crit">Загрузка за прошедший месяц</span>} icon="lock" width={560} busy={busy} alert onClose={onClose}>
   <p className="sp-p">{monthNames[target.month - 1]} {target.year} уже прошёл, план этого месяца закрыт. Если загрузить файл, план изменится задним числом, и выполнение плана за {monthLower(target.month)} пересчитается во всех отчётах.</p>
   <div className="eq-tiles sp-sm">
    <div className="eq-tile"><span className="l">Было</span><span className="v num">{before ? millions(oldSum, 2) : "—"}</span><span className="s">{before ? `млн ₽ · ${oldCount} маг.` : "плана не было"}</span></div>
    <div className="eq-tile c"><span className="l">Станет</span><span className="v num">{millions(sum, 2)}</span><span className="s">млн ₽ · {ok.length} маг.{d !== null && <> · <b className={d >= 0 ? "sp-up" : "sp-down"}>{d >= 0 ? "+" : "−"}{Math.abs(d).toLocaleString("ru-RU", { maximumFractionDigits: 1 })}%</b></>}</span></div>
    <div className="eq-tile"><span className="l">Изменится</span><span className="v num">{changed}</span><span className="s">магазинов</span></div>
   </div>
   <div className="sp-file"><Icon name="sheet" className="sp-ic g" /><b>{file.name}</b></div>
   <label className="sp-fld">Причина изменения (необязательно)<input className="eq-inp" maxLength={200} value={confirm.reason} disabled={busy} placeholder="Например: скорректирован план по решению коммерческого директора" onChange={e => setConfirm({ ...confirm, reason: e.target.value })} /></label>
   <label className="sp-check"><input type="checkbox" checked={confirm.checked} disabled={busy} onChange={e => setConfirm({ ...confirm, checked: e.target.checked })} /> Подтверждаю изменение плана за {monthLower(target.month)} {target.year} задним числом</label>
   {error && <p role="alert" className="eq-error">{error}</p>}
   <div className="sp-mft"><button type="button" className="eq-btn" disabled={busy} onClick={() => setConfirm(null)}>Назад</button><span className="sp" />
    <button type="button" className="eq-btn" disabled={busy} onClick={onClose}>Отмена</button>
    <button type="button" className="eq-btn dng" disabled={busy || !confirm.checked} onClick={() => void apply()}>{busy ? "Загрузка…" : "Подтвердить и загрузить"}</button></div>
  </Modal>;
 }

 return <Modal label="Загрузка плана из Excel" title="Загрузка плана продаж" icon="upload" busy={busy} onClose={onClose}
  onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop}>
  <div className="sp-fields">
   <label className="sp-fld">Месяц плана<select className="eq-inp" value={target.month} disabled={busy} onChange={e => setTarget({ ...target, month: Number(e.target.value) })}>{monthNames.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}</select></label>
   <label className="sp-fld">Год<select className="eq-inp" value={target.year} disabled={busy} onChange={e => setTarget({ ...target, year: Number(e.target.value) })}>{years.map(y => <option key={y} value={y}>{y}</option>)}</select></label>
  </div>
  {closed && <div className="sp-err"><Icon name="lock" className="sp-ic in" /> <b>{monthNames[target.month - 1]} {target.year} — прошедший месяц.</b> Загрузить можно, но после проверки файла понадобится отдельное подтверждение.</div>}
  {before && <div className="sp-warn">План на <b>{monthLower(target.month)} {target.year}</b> уже загружен ({moment(before.at)}, «{before.file}»). Новая загрузка <b>заменит</b> его целиком{edits ? `, включая ручные правки (${edits})` : ""}.{splits ? " Разбивка по дням сохранится и пересчитается пропорционально новому плану." : ""}</div>}
  {!file ? <>
   <div className={`sp-drop${over ? " over" : ""}`}>
    <span className="sp-di"><Icon name="upload" /></span>
    <b>Перетащите файл Excel сюда</b>
    <span>или <button type="button" className="sp-lnk" onClick={() => input.current?.click()}>выберите файл</button> · xlsx, csv</span>
    <span className="small">В файле: код или название магазина и сумма плана в рублях. Строки «Итого» пропускаются. Старый формат .xls сохраните как .xlsx.</span>
    <input ref={input} type="file" hidden accept=".xlsx,.csv,.xls" onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void read(f); }} />
   </div>
   <div><button type="button" className="sp-lnk" onClick={() => downloadTemplate(stores, target.year, target.month)}>Скачать шаблон на {monthLower(target.month)} {target.year}</button></div>
  </> : <>
   <div className="sp-file"><Icon name="sheet" className="sp-ic g" /><b>{file.name}</b><span className="dim">{rows.length} строк</span><span className="sp" /><button type="button" className="sp-lnk" disabled={busy} onClick={() => setFile(null)}>Выбрать другой файл</button></div>
   {layout && layout.columns.length > 0 && <div className="sp-fields">
    <label className="sp-fld">Столбец с планом на {monthLower(target.month)}<select className="eq-inp wide" value={layout.valueCol} disabled={busy} onChange={e => setColumn(Number(e.target.value))}>{layout.columns.map(c => <option key={c.index} value={c.index}>{c.title}</option>)}</select></label>
    <p className="sp-days dim small">{ok.some(r => r.periods) ? <>План дня — по периодам файла: {layout.periods.map(p => `${p.from}–${p.to}`).join(", ")} число. Сумма периода делится поровну на его дни.</> : <>План дня — план месяца поровну на {plural(days, ["день", "дня", "дней"])}.</>}{splits ? " У магазинов, разложенных по дням, — по их разбивке." : ""}</p>
   </div>}
   <div className="eq-tiles sp-sm">
    <div className="eq-tile g"><span className="l">Магазинов с планом</span><span className="v num">{ok.length}<small className="dim"> / {stores.length}</small></span></div>
    <div className="eq-tile"><span className="l">Сумма плана</span><span className="v num">{millions(sum, 2)}</span><span className="s">млн ₽{before ? ` · было ${millions(index.totals[target.month - 1], 2)}` : ""}</span></div>
    <div className={`eq-tile${bad.length ? " c" : ""}`}><span className="l">Ошибок в строках</span><span className="v num">{bad.length}</span><span className="s">{bad.length ? "не будут загружены" : "всё распознано"}</span></div>
   </div>
   {missing.length > 0 && <div className="sp-warn"><b>Нет в файле: {missing.length}</b> — у этих магазинов на {monthLower(target.month)} плана не будет. <button type="button" className="sp-lnk" onClick={() => setShowMissing(v => !v)}>{showMissing ? "Скрыть" : "Показать"}</button>
    {showMissing && <div className="sp-missing">{missing.map(s => s.name).join(", ")}</div>}</div>}
   <div className="eq-tw sp-prev"><table className="eq-t">
    <thead><tr><th className="r">Стр.</th><th>В файле</th><th>Магазин в системе</th><th className="r">План, ₽</th>{before && <th className="r">Было, ₽</th>}<th>Проверка</th></tr></thead>
    <tbody>{rows.map(r => {
     const was = before && r.store ? index.get(r.store.id, target.month)?.amount ?? null : null;
     const d = was && r.amount ? (r.amount / was - 1) * 100 : null;
     const [cls, text] = statusChip[r.status];
     return <tr key={r.line} className={r.status === "total" ? "skip" : r.status !== "ok" ? "bad" : ""}>
      <td className="r num">{r.line}</td><td>{r.raw || "—"}</td><td>{r.store?.name ?? "—"}</td>
      <td className="r num">{r.amount !== null ? rubles(r.amount) : r.value || "—"}</td>
      {before && <td className="r num">{was !== null ? rubles(was) : "—"}{d !== null && Math.abs(d) >= 0.5 && <span className={d > 0 ? "sp-up" : "sp-down"}> {d > 0 ? "+" : ""}{d.toFixed(0)}%</span>}</td>}
      <td><span className={`eq-chip ${cls}`}>{text}</span></td>
     </tr>;
    })}</tbody>
   </table></div>
  </>}
  {error && <p role="alert" className="eq-error">{error}</p>}
  <div className="sp-mft"><span className="sp" /><button type="button" className="eq-btn" disabled={busy} onClick={onClose}>Отмена</button>
   <button type="button" className="eq-btn pri" disabled={busy || !ok.length} onClick={() => void apply()}>{busy ? "Загрузка…" : closed ? "Далее — подтверждение" : `${before ? "Заменить план" : "Загрузить план"} на ${monthLower(target.month)} ${target.year}`}</button></div>
 </Modal>;
}
