"use client";

import { useEffect, useState } from "react";
import { clock, openRemarks, progressOf, redone, stampText, stateOf, type PhotoReport } from "@/entities/photo-report/model";
import { PhotoIcon } from "@/entities/photo-report/ui";
import { dayLabel } from "@/entities/schedule/model";
import { useStorePhotoReports } from "../model/use-store-photo-reports";
import { PhotoReportWindow } from "./photo-report-window";
import "./photo-report.css";

// «Фотоотчёт» in «Задания» of the store: the report of today and those to take some photos again. A tile is shown only while
// the store has the task; onCount tells the number of tiles.
export function PhotoReportTasks({ storeID, onCount }: { storeID: string; onCount: (n: number) => void }) {
 const { view, error, save } = useStorePhotoReports(storeID);
 const [opened, setOpened] = useState<number | null>(null), [message, setMessage] = useState("");
 const reports = view?.reports ?? [], report = reports.find(r => r.id === opened), count = reports.length;
 useEffect(() => { onCount(count); }, [count, onCount]);
 useEffect(() => { if (!message) return; const t = setTimeout(() => setMessage(""), 5000); return () => clearTimeout(t); }, [message]);
 const tile = (r: PhotoReport) => {
  const state = stateOf(r, view!.now), { done } = progressOf(r), taken = r.status === "draft" && done ? ` · снято ${done} из ${r.items.length}` : "";
  const text = state === "ok" ? "Отчёт принят" : state === "new" ? `Сдан в ${stampText(r.redone_at || r.sent_at, r.day)}, на проверке` : state === "retake" ? `Нужно переснять: ${openRemarks(r).filter(v => !redone(r, v)).length || "всё снято, отправьте"}` : state === "none" ? `Срок был до ${clock(r.due)}${taken}` : `Сдать до ${clock(r.due)}${taken}`;
  return <button key={r.id} type="button" className={`pr pr-tile${state === "none" || state === "retake" ? " late" : state === "wait" ? " act" : ""}`} onClick={() => setOpened(r.id)}>
   <span className="ico"><PhotoIcon name="photo" /></span><span className="txt"><b>Фотоотчёт{r.day === view!.now.slice(0, 10) ? "" : ` за ${dayLabel(r.day)}`}</b><small>{text}</small></span><PhotoIcon name="next" /></button>;
 };
 return <>
  {error && !view && <p role="alert" className="text-sm text-red-600">Фотоотчёт: {error}</p>}
  {reports.map(tile)}
  {message && <p role="status" className="pr pr-msg">{message}</p>}
  {report && <PhotoReportWindow key={report.id} report={report} now={view!.now} onChange={save} onClose={() => setOpened(null)} onSent={r => { save(r); setOpened(null); setMessage("Фотоотчёт отправлен"); }} />}
 </>;
}
