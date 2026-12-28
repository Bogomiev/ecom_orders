"use client";

import { useCallback, useRef, useSyncExternalStore } from "react";

const subscribe = (changed: () => void) => { window.addEventListener("hashchange", changed); return () => window.removeEventListener("hashchange", changed); };
const current = () => window.location.hash.slice(1);
// The state is null for the router of Next to take the new address (with its own state it would put the old one back).
function setHash(id: string, push: boolean) {
 const url = id ? `#${id}` : window.location.pathname;
 if (push) window.history.pushState(null, "", url); else window.history.replaceState(null, "", url);
 window.dispatchEvent(new HashChangeEvent("hashchange"));
}
// What is opened over a list is in the address (#1001), "" — the list: «Назад» of a phone returns to the list, a reload keeps
// the opened one.
export function useOpened(): [string, (id: string) => void] {
 const id = useSyncExternalStore(subscribe, current, () => ""), pushed = useRef(false);
 const open = useCallback((next: string) => {
  const now = current();
  if (next === now) return;
  if (next) { if (!now) pushed.current = true; setHash(next, !now); }
  else if (pushed.current) { pushed.current = false; window.history.back(); }
  else setHash("", false);
 }, []);
 return [id, open];
}
