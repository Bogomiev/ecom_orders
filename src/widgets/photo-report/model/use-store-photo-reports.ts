"use client";

import { useCallback, useEffect, useState } from "react";
import { loadStorePhotoReports } from "@/entities/photo-report/api";
import type { PhotoReport } from "@/entities/photo-report/model";

const REFRESH_MS = 60_000;

// The photo reports of a store: of today and those to take some photos again; loaded again every minute.
export function useStorePhotoReports(storeID: string) {
 const [view, setView] = useState<{ now: string; reports: PhotoReport[] } | null>(null), [error, setError] = useState("");
 useEffect(() => {
  let active = true;
  const load = () => void loadStorePhotoReports(storeID).then(v => { if (active) { setView(v); setError(""); } }, (e: Error) => { if (active) setError(e.message); });
  load();
  const timer = setInterval(load, REFRESH_MS);
  return () => { active = false; clearInterval(timer); };
 }, [storeID]);
 // The answer to a step is newer than the last load.
 const save = useCallback((r: PhotoReport) => setView(v => v && { ...v, reports: v.reports.map(x => x.id === r.id ? r : x) }), []);
 return { view, error, save };
}
