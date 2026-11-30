// The arrow of a tile: down (expands, turns up when open) or right (opens a window). A fixed 16 px box, so the
// counters next to it line up from tile to tile.
export function Chevron({ open = false, side = false }: { open?: boolean; side?: boolean }) {
  return <svg aria-hidden="true" className={`h-4 w-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" viewBox="0 0 24 24">
    <path d={side ? "m9 6 6 6-6 6" : "m6 9 6 6 6-6"} />
  </svg>;
}
