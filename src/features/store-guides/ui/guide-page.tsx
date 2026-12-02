"use client";

import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import "./store-guides.css";

const FONTS = "https://fonts.googleapis.com/css2?family=Unbounded:wght@500;700&family=Golos+Text:wght@400;500;600&display=swap";

// A printed guide of the store on a page of its own: the bar (back to the panel of the store, print) and the guide.
// While the page is open its print is A5 (sheet: the memo fills the page itself, without margins).
export function GuidePage({ sheet = false, children }: { sheet?: boolean; children: ReactNode }) {
 return <div className="sg">
  <link rel="stylesheet" href={FONTS} precedence="default" />
  <style>{`@page{size:A5 portrait;margin:${sheet ? "0" : "8mm"}}`}</style>
  <nav className={`sg-bar${sheet ? " a5" : ""}`} aria-label="Инструкция">
   <Link href="/"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>На главный экран</Link>
   <span className="sp" />
   <button type="button" onClick={() => window.print()}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 9V3h10v6M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2" /><path d="M7 14h10v7H7z" /></svg>Печать</button>
  </nav>
  {children}
 </div>;
}

// A label as in the program («Не соответствует», «Печать выбранных»).
export function Ui({ k = "", children }: { k?: string; children: ReactNode }) {
 return <span className={`ui${k ? ` ${k}` : ""}`}>{children}</span>;
}
// A red mark: in the text (in), in a caption (sm) or over a screenshot at a place in percent (at).
export function Mark({ n, size = "in", at }: { n: number; size?: "in" | "sm"; at?: [number, number] }) {
 return at ? <span className="mk at" style={{ left: `${at[0]}%`, top: `${at[1]}%` }}>{n}</span> : <span className={`mk ${size}`}>{n}</span>;
}
// A screenshot of the program in its real size (it is shown to the width of its place).
export function Shot({ src, alt, size, className = "", caption, children }: { src: string; alt: string; size: [number, number]; className?: string; caption?: ReactNode; children?: ReactNode }) {
 return <figure className={`shot${className ? ` ${className}` : ""}`}><Image src={src} alt={alt} width={size[0]} height={size[1]} />{children}{caption && <figcaption>{caption}</figcaption>}</figure>;
}
