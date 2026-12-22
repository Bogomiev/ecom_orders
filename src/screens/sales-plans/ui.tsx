"use client";

import { useEffect } from "react";
import { writeXlsx, type Cell } from "@/entities/sales-plan/xlsx";

// The icons of «Планы продаж» (from the prototype).
const icons = {
 upload: "<path d=\"M12 16V4M7 9l5-5 5 5\"/><path d=\"M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3\"/>",
 download: "<path d=\"M12 4v12M7 11l5 5 5-5\"/><path d=\"M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3\"/>",
 stats: "<path d=\"M4 20V10M10 20V4M16 20v-7M21 20H3\"/>",
 cal: "<rect x=\"3\" y=\"5\" width=\"18\" height=\"16\" rx=\"2\"/><path d=\"M3 10h18M8 3v4M16 3v4\"/>",
 lock: "<rect x=\"5\" y=\"11\" width=\"14\" height=\"10\" rx=\"2\"/><path d=\"M8 11V8a4 4 0 0 1 8 0v3\"/>",
 sheet: "<rect x=\"4\" y=\"3\" width=\"16\" height=\"18\" rx=\"2\"/><path d=\"M4 9h16M4 15h16M10 3v18\"/>",
 collapse: "<path d=\"M15 6l-6 6 6 6\"/>",
 history: "<path d=\"M3 12a9 9 0 1 0 3-6.7L3 8\"/><path d=\"M3 3v5h5M12 7v5l3 2\"/>",
 close: "<path d=\"M6 6l12 12M18 6L6 18\"/>",
} as const;
export type IconName = keyof typeof icons;

export function Icon({ name, className = "sp-ic" }: { name: IconName; className?: string }) {
 // The markup is a constant of the icon set.
 return <svg className={className} viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: icons[name] }} />;
}

// Saves rows as an .xlsx file.
export function saveXlsx(file: string, sheet: string, rows: Cell[][], widths: number[] = []) {
 const bytes = writeXlsx(sheet, rows, widths);
 const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
 const a = document.createElement("a");
 a.href = url;
 a.download = file;
 a.click();
 setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Escape closes a dialog unless it is busy.
export function useEscape(onClose: () => void, busy = false) {
 useEffect(() => {
  const key = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy) { e.stopPropagation(); onClose(); } };
  document.addEventListener("keydown", key);
  return () => document.removeEventListener("keydown", key);
 }, [busy, onClose]);
}

// A dialog of the service: a modal card over the page; a click outside closes it unless it is busy.
export function Modal({ label, title, icon, width = 820, busy = false, alert = false, onClose, children, onDragOver, onDragLeave, onDrop }: {
 label: string; title: React.ReactNode; icon?: IconName; width?: number; busy?: boolean; alert?: boolean; onClose: () => void; children: React.ReactNode;
 onDragOver?: React.DragEventHandler; onDragLeave?: React.DragEventHandler; onDrop?: React.DragEventHandler;
}) {
 useEscape(onClose, busy);
 return <div className="eq-ovl sp-ovl" onMouseDown={e => { if (e.target === e.currentTarget && !busy) onClose(); }}>
  <div className={`sp-modal${alert ? " alert" : ""}`} style={{ width: `min(${width}px, 100%)` }} role={alert ? "alertdialog" : "dialog"} aria-modal="true" aria-label={label} onDragOver={onDragOver} onDragLeave={onDragLeave} onDrop={onDrop}>
   <h3>{icon && <Icon name={icon} className="sp-hic" />}{title}<span className="sp" /><button type="button" className="eq-ibtn" aria-label="Закрыть" disabled={busy} onClick={onClose}><Icon name="close" /></button></h3>
   {children}
  </div>
 </div>;
}
