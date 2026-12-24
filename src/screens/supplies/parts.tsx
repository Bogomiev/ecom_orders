"use client";

import { useState, type ReactNode } from "react";
import { SupplyGlyph } from "@/entities/supply/ui";
import { Dialog } from "@/shared/ui/dialog";

export function Search({ value, placeholder, onChange }: { value: string; placeholder: string; onChange: (v: string) => void }) {
 return <label className="sp-srch"><SupplyGlyph name="search" /><input className="eq-inp" type="search" placeholder={placeholder} aria-label={placeholder} autoComplete="off" value={value} onChange={e => onChange(e.target.value)} /></label>;
}

// A quantity: sent when the field is left or on Enter, so the typed digits are not saved one by one.
export function Quantity({ value, label, warn, step = 1, onSave }: { value: number; label: string; warn?: boolean; step?: number; onSave: (v: number) => void }) {
 const [text, setText] = useState<string | null>(null);
 function save() {
  if (text === null) return;
  const v = Math.max(0, Math.floor(Number(text) || 0));
  setText(null);
  if (v !== value) onSave(v);
 }
 return <input className={`eq-inp sp-n${warn ? " wrn" : ""}`} type="number" min={0} max={1_000_000} step={step} inputMode="numeric" aria-label={label} value={text ?? value}
  onFocus={e => e.currentTarget.select()} onChange={e => setText(e.target.value)} onBlur={save} onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); }} />;
}

// A window of the application: the title, the form, the refusal and the buttons.
export function SupplyDialog({ title, wide, error, busy, footer, children, onClose, onSubmit }: {
 title: string; wide?: boolean; error?: string; busy?: boolean; footer: ReactNode; children: ReactNode; onClose: () => void; onSubmit?: () => void;
}) {
 return <Dialog ariaLabel={title} className={`sup sp-dlg${wide ? " wide" : ""}`} closeOnBackdrop={false} onClose={() => { if (!busy) onClose(); }}>
  <form noValidate onSubmit={e => { e.preventDefault(); if (!busy) onSubmit?.(); }}>
   <h3>{title}<button type="button" className="sp-x" aria-label="Закрыть" disabled={busy} onClick={onClose}><SupplyGlyph name="close" /></button></h3>
   <div className="sp-form">{children}</div>
   {error && <div className="sp-err" role="alert">{error}</div>}
   <div className="sp-mf">{footer}</div>
  </form>
 </Dialog>;
}
export const nearestHint = "Если дата доставки не известна, оставьте её пустой: отправят с ближайшей поставкой.";
