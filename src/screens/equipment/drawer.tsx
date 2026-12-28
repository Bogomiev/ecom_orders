"use client";
import { useEffect, useRef, type ReactNode } from "react";

// A card that slides in from the right over a dimmed page; the dim area, Escape and ✕ close it.
export function Drawer({ title, label, head, footer, busy, wide, onClose, children }: { title: ReactNode; label: string; head?: ReactNode; footer?: ReactNode; busy?: boolean; wide?: boolean; onClose: () => void; children: ReactNode }) {
 const ref = useRef<HTMLDivElement>(null);
 const close = useRef(onClose);
 useEffect(() => { close.current = busy ? () => {} : onClose; });
 useEffect(() => {
  const previous = document.activeElement as HTMLElement | null;
  ref.current?.querySelector<HTMLElement>("[data-autofocus], input, button:not(.eq-x)")?.focus();
  const key = (e: KeyboardEvent) => { if (e.key === "Escape") close.current(); };
  document.addEventListener("keydown", key);
  return () => { document.removeEventListener("keydown", key); previous?.focus?.(); };
 }, []);
 return <>
  <div className="eq-ovl" onClick={() => close.current()} />
  <div ref={ref} className={`eq-drawer${wide ? " wide" : ""}`} role="dialog" aria-modal="true" aria-label={label}>
   <div className="eq-dh"><button type="button" className="eq-btn ghost eq-x" aria-label="Закрыть" disabled={busy} onClick={onClose}>✕</button><h2>{title}</h2>{head}</div>
   <div className="eq-db">{children}</div>
   {footer && <div className="eq-dfoot">{footer}</div>}
  </div>
 </>;
}
