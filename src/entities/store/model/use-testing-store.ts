"use client";

import { useEffect, useState } from "react";
import { rmsRequest } from "@/entities/task/api";

// The answers are shared by the widgets of the page and asked again after a while.
const FRESH_MS = 60_000;
const asked = new Map<string, { at: number; answer: Promise<boolean> }>();
function askTesting(storeID: string) {
  const known = asked.get(storeID);
  if (known && Date.now() - known.at < FRESH_MS) return known.answer;
  // An RMS that does not know of it or no connection: the store is as all the others.
  const answer = rmsRequest<{ testing: boolean }>(`stores/${storeID}/testing`).then(v => v.testing === true, () => false);
  asked.set(storeID, { at: Date.now(), answer });
  return answer;
}

// A testing store (its card in «Администрирование» → «Магазины») sees what is still hidden from the others.
export function useTestingStore(storeID: string | undefined): boolean {
  const [testing, setTesting] = useState("");
  useEffect(() => {
    if (!storeID) return;
    let active = true;
    void askTesting(storeID).then(on => { if (active) setTesting(on ? storeID : ""); });
    return () => { active = false; };
  }, [storeID]);
  return Boolean(storeID) && testing === storeID;
}
