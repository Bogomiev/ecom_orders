"use client";

import { useCallback, useEffect, useState } from "react";
import { loadSupplyRequests, loadSupplySetup } from "@/entities/supply/api";
import type { SupplyItem, SupplyRequest, SupplySetup } from "@/entities/supply/model";

// The data of «Хозснабжение» shared by its sections: the positions, the groups and the stores; the requests of the month
// chosen with every unfinished one of any month, refreshed every minute.
const REFRESH_MS = 60_000;
export type RequestList = { today: string; first: string; requests: SupplyRequest[] };

export type SupplyData = ReturnType<typeof useSupplies>;
export function useSupplies() {
 const [setup, setSetup] = useState<SupplySetup | null>(null);
 const [list, setList] = useState<(RequestList & { month: string }) | null>(null);
 // "" — the current month: the day is the one of the network, known from the first answer.
 const [month, setMonth] = useState("");
 const [error, setError] = useState("");
 const [toast, setToast] = useState("");
 const [version, setVersion] = useState(0);
 const [setupVersion, setSetupVersion] = useState(0);
 const reload = useCallback(() => setVersion(v => v + 1), []);
 const reloadSetup = useCallback(() => setSetupVersion(v => v + 1), []);
 useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 3200); return () => clearTimeout(t); }, [toast]);
 useEffect(() => { const t = setInterval(reload, REFRESH_MS); return () => clearInterval(t); }, [reload]);
 useEffect(() => {
  let alive = true;
  loadSupplySetup().then(v => { if (alive) { setSetup(v); setError(""); } }).catch((e: Error) => { if (alive) setError(e.message); });
  return () => { alive = false; };
 }, [setupVersion]);
 const today = setup?.today ?? "";
 const asked = month || today.slice(0, 7);
 useEffect(() => {
  if (!asked) return;
  let alive = true;
  loadSupplyRequests(asked).then(v => { if (alive) { setList({ ...v, month: asked }); setError(""); } }).catch((e: Error) => { if (alive) setError(e.message); });
  return () => { alive = false; };
 }, [asked, version]);
 return {
  setup, today: list?.today ?? today, list, month: asked, setMonth, error, reload, reloadSetup, toast, say: setToast,
  retry: () => { reloadSetup(); reload(); },
  // A switch of a position shows at once, before RMS answers.
  patchItem: (id: number, v: Partial<SupplyItem>) => setSetup(s => s && { ...s, items: s.items.map(i => i.id === id ? { ...i, ...v } : i) }),
 };
}
