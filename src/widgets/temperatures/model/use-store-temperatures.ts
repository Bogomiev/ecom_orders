"use client";

import { useCallback, useEffect, useState } from "react";
import { loadStoreTemperatures } from "@/entities/temperature/api";
import type { TemperatureStoreView } from "@/entities/temperature/model";

const REFRESH_MS = 60_000;
const SAVED = "temperatures-saved";

// The journal of a store, loaded again every minute. A check saved in one widget is shown by the others at once.
export function useStoreTemperatures(storeID: string) {
 const [view, setView] = useState<TemperatureStoreView | null>(null), [error, setError] = useState("");
 useEffect(() => {
  let active = true;
  const load = () => void loadStoreTemperatures(storeID).then(v => { if (active) { setView(v); setError(""); } }, (e: Error) => { if (active) setError(e.message); });
  const saved = (e: Event) => { const v = (e as CustomEvent<TemperatureStoreView>).detail; if (v.store.id === storeID) setView(v); };
  load();
  const timer = setInterval(load, REFRESH_MS);
  window.addEventListener(SAVED, saved);
  return () => { active = false; clearInterval(timer); window.removeEventListener(SAVED, saved); };
 }, [storeID]);
 const save = useCallback((v: TemperatureStoreView) => { window.dispatchEvent(new CustomEvent(SAVED, { detail: v })); }, []);
 return { view, error, save };
}
