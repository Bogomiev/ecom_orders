"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { markdownPhotoURL } from "@/entities/markdown/api";
import { daysBetween, daysLeftLabel, formatDate, kindStatusLabel, type GoodsKind, type Markdown, type MarkdownStatus } from "@/entities/markdown/model";
import { Dialog } from "@/shared/ui/dialog";
import "./markdown.css";

export function StatusPill({ status, kind }: { status: MarkdownStatus; kind?: GoodsKind }) {
 return <span className={`md-status md-s-${status}`}><span className="dot" />{kindStatusLabel(status, kind)}</span>;
}
// «Годен до» with the days left; 3 days or less in red.
export function ExpiryCell({ v, today, short }: { v: Pick<Markdown, "expires">; today: string; short?: boolean }) {
 return <><span className="num">{formatDate(v.expires, short)}</span> <b className={daysBetween(today, v.expires) <= 3 ? "crit" : ""}>{daysLeftLabel(v.expires, today)}</b></>;
}
// The first photo with a badge of how many there are.
export function PhotoThumb({ photos }: { photos: string[] }) {
 if (!photos.length) return <span className="md-nophoto">нет</span>;
 // eslint-disable-next-line @next/next/no-img-element -- photos come from RMS through the API proxy
 return <span className="md-tn"><img src={markdownPhotoURL(photos[0])} alt="" loading="lazy" />{photos.length > 1 && <span className="cnt">{photos.length}</span>}</span>;
}
// Photos of a position: a click opens them large; arrows (on screen and keyboard) page through.
export function PhotoStrip({ photos, title, children }: { photos: string[]; title: string; children?: ReactNode }) {
 const [open, setOpen] = useState<number | null>(null);
 return <div className="md-photos">
  {photos.map((p, i) => <button key={p} type="button" className="md-ph" aria-label={`Фото ${i + 1}`} onClick={() => setOpen(i)}>
   {/* eslint-disable-next-line @next/next/no-img-element -- photos come from RMS through the API proxy */}
   <img src={markdownPhotoURL(p)} alt="" loading="lazy" />
  </button>)}
  {children}
  {open !== null && <Lightbox photos={photos} index={open} title={title} onIndex={setOpen} onClose={() => setOpen(null)} />}
 </div>;
}
function Lightbox({ photos, index, title, onIndex, onClose }: { photos: string[]; index: number; title: string; onIndex: (i: number) => void; onClose: () => void }) {
 const step = (d: number) => onIndex((index + d + photos.length) % photos.length);
 return <Dialog ariaLabel="Фото" onClose={onClose} className="md-lb" onKeyDown={e => { if (e.key === "ArrowLeft") step(-1); if (e.key === "ArrowRight") step(1); }}>
  <header><span>{title} · фото {index + 1} из {photos.length}</span><button type="button" className="md-x" aria-label="Закрыть" onClick={onClose}>×</button></header>
  <div className="md-lb-body">
   {photos.length > 1 && <button type="button" className="md-lb-nav" aria-label="Предыдущее фото" onClick={() => step(-1)}>‹</button>}
   {/* eslint-disable-next-line @next/next/no-img-element -- photos come from RMS through the API proxy */}
   <img src={markdownPhotoURL(photos[index])} alt={`${title}, фото ${index + 1}`} />
   {photos.length > 1 && <button type="button" className="md-lb-nav" aria-label="Следующее фото" onClick={() => step(1)}>›</button>}
  </div>
 </Dialog>;
}
// «Фото»: on a phone the camera opens (the rear one), on a computer — a file choice; several photos at once.
export function PhotoPicker({ onPick, disabled, camera, error }: { onPick: (files: File[]) => void; disabled?: boolean; camera: boolean; error?: boolean }) {
 const input = useRef<HTMLInputElement>(null);
 useEffect(() => { if (input.current) input.current.value = ""; });
 return <>
  <button type="button" className={`md-ph-add${error ? " err" : ""}`} disabled={disabled} onClick={() => input.current?.click()}>
   <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" /><circle cx="12" cy="13" r="4" /></svg>Фото
  </button>
  <input ref={input} type="file" accept="image/*" multiple hidden {...(camera ? { capture: "environment" } : {})} onChange={e => { const files = Array.from(e.target.files ?? []); if (files.length) onPick(files); }} />
 </>;
}
export function useToast() {
 const [toast, setToast] = useState("");
 useEffect(() => {
  if (!toast) return;
  const timer = setTimeout(() => setToast(""), 2600);
  return () => clearTimeout(timer);
 }, [toast]);
 return [toast, setToast] as const;
}
export function Toast({ text }: { text: string }) {
 return text ? <div className="md-toast" role="status">{text}</div> : null;
}
