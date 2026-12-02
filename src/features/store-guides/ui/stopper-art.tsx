// The stoppers of the guide «Стопперы» drawn as in the original: a colored plate with a round ear, two waves, an icon
// and the name; «with a price tag» — a price tag over the stopper.
import type { ReactNode } from "react";

type Kind = "profit" | "sale" | "hit" | "new" | "catch";
const stopperKinds: Record<Kind, { fill: string; ink: string; label: string; size: number; y: number; icon: (ink: string) => ReactNode }> = {
 profit: { fill: "#F3DB12", ink: "#E0281E", label: "ВЫГОДНО", size: 25, y: 78, icon: ink => <>
  <polygon points="166.0,23.0 169.6,26.5 174.5,25.3 175.9,30.1 180.7,31.5 179.5,36.4 183.0,40.0 179.5,43.6 180.7,48.5 175.9,49.9 174.5,54.7 169.6,53.5 166.0,57.0 162.4,53.5 157.5,54.7 156.1,49.9 151.3,48.5 152.5,43.6 149.0,40.0 152.5,36.4 151.3,31.5 156.1,30.1 157.5,25.3 162.4,26.5" fill="none" stroke={ink} strokeWidth="2.2" strokeLinejoin="round" />
  <path d="M159 47 V39 H162 L166 31 A2.5 2.5 0 0 1 169 33.5 V37 H174 A2 2 0 0 1 176 39.5 L174 46 A2 2 0 0 1 172 47.5 Z" fill="none" stroke={ink} strokeWidth="2" strokeLinejoin="round" />
  <rect x="155" y="39" width="4" height="9" fill="none" stroke={ink} strokeWidth="2" /></> },
 sale: { fill: "#F3E829", ink: "#EA5A3C", label: "СКИДКА", size: 25, y: 78, icon: ink => <>
  <rect x="149" y="29" width="34" height="23" rx="6" transform="rotate(-12 166 40)" fill={ink} />
  <text x="166" y="47" fontSize="18" fontWeight="900" fill="#F6E62A" textAnchor="middle" fontFamily="Arial,sans-serif">%</text></> },
 hit: { fill: "#22806C", ink: "#FFFFFF", label: "ХИТ", size: 25, y: 78, icon: ink =>
  <polygon points="166.0,25.0 169.8,34.7 180.3,35.4 172.2,42.0 174.8,52.1 166.0,46.5 157.2,52.1 159.8,42.0 151.7,35.4 162.2,34.7" fill="none" stroke={ink} strokeWidth="2.6" strokeLinejoin="round" /> },
 new: { fill: "#33B04A", ink: "#FFFFFF", label: "НОВИНКА", size: 25, y: 78, icon: ink => <>
  <path d="M152 36 H158 L172 28 V52 L158 44 H152 Z" fill="none" stroke={ink} strokeWidth="2.4" strokeLinejoin="round" />
  <path d="M156 44 L159 52" stroke={ink} strokeWidth="2.4" strokeLinecap="round" />
  <path d="M177 32 L183 27 M178 40 H185 M177 48 L183 53" stroke={ink} strokeWidth="2.4" strokeLinecap="round" /></> },
 catch: { fill: "#33B04A", ink: "#FFFFFF", label: "СВЕЖИЙ УЛОВ", size: 19, y: 76, icon: ink => <>
  <path d="M150 46 Q163 30 180 38 Q166 52 150 46 Z" fill="none" stroke={ink} strokeWidth="2.4" strokeLinejoin="round" />
  <path d="M180 38 L188 31 M180 38 L189 44" stroke={ink} strokeWidth="2.4" strokeLinecap="round" />
  <circle cx="172" cy="39" r="1.6" fill={ink} />
  <path d="M148 24 V40 A4 4 0 0 0 156 40" fill="none" stroke={ink} strokeWidth="2" strokeLinecap="round" /></> },
};

// The shadow of the plates: defined once on the page.
export function StopperDefs() {
 return <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true"><defs><filter id="sg-sh" x="-10%" y="-10%" width="120%" height="120%"><feDropShadow dx="0" dy="1.5" stdDeviation="1.5" floodColor="#000" floodOpacity=".25" /></filter></defs></svg>;
}

// A price tag over a stopper: the name in two lines, the old price struck out, the new one and a barcode.
type PriceTag = { lines: [string, string]; old: string; price: string };
const bars = Array.from({ length: 24 }, (_, i) => ({ x: 20 + i * 2.2, w: i % 3 === 0 ? 1.8 : 1.1 }));

export function Stopper({ kind, tag, label }: { kind: Kind; tag?: PriceTag; label: string }) {
 const k = stopperKinds[kind];
 return <svg viewBox="-4 0 242 236" role="img" aria-label={label}>
  <g filter="url(#sg-sh)"><path d="M0 232 V72 A32 32 0 0 1 32 40 H234 V232 Z" fill={k.fill} /><circle cx="206" cy="40" r="27" fill={k.fill} stroke="rgba(0,0,0,.08)" strokeWidth="1" /></g>
  <path d="M184 74 Q206 86 228 74" fill="none" stroke={k.ink} strokeWidth="3.2" strokeLinecap="round" />
  <path d="M189 82 Q206 92 223 82" fill="none" stroke={k.ink} strokeWidth="3.2" strokeLinecap="round" />
  <g transform="translate(40 0)">{k.icon(k.ink)}</g>
  <text x="20" y={k.y} fontSize={k.size} fontWeight="800" fill={k.ink} fontFamily="Golos Text,Arial,sans-serif" letterSpacing=".5">{k.label}</text>
  {tag && <g>
   <rect x="14" y="104" width="206" height="112" rx="3" fill="#FFFFFF" stroke="#cfd4da" />
   <text x="22" y="124" fontSize="11.5" fill="#333" fontFamily="Arial,sans-serif">{tag.lines[0]}</text>
   <text x="22" y="139" fontSize="11.5" fill="#333" fontFamily="Arial,sans-serif">{tag.lines[1]}</text>
   <text x="22" y="172" fontSize="13" fill="#888" textDecoration="line-through" fontFamily="Arial,sans-serif">{tag.old}</text>
   <text x="212" y="204" fontSize="32" fontWeight="900" fill="#15241b" textAnchor="end" fontFamily="Arial,sans-serif">{tag.price}</text>
   <g fill="#15241b">{bars.map(b => <rect key={b.x} x={b.x} y="184" width={b.w} height="20" />)}</g>
  </g>}
 </svg>;
}
