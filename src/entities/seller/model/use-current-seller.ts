"use client";

import { useSyncExternalStore } from "react";
import {
  CURRENT_SELLER_STORAGE_KEY,
  CURRENT_SELLER_CHANGE_EVENT,
  getStoredCurrentSeller,
  getStoredSellerSelection,
  sellerExpiresAt
} from "./current-seller";
import type { Seller } from "./types";

let cachedRawValue: string | null | undefined;
let cachedSeller: Seller | null = null;
let cachedExpiresAt = Infinity;

// The seller is read again when the stored value changes or its time is out (at 23:30 a page left open drops it too).
function getSnapshot() {
  const rawValue = window.localStorage.getItem(CURRENT_SELLER_STORAGE_KEY);
  if (rawValue !== cachedRawValue || Date.now() > cachedExpiresAt) {
    cachedRawValue = rawValue;
    cachedSeller = getStoredCurrentSeller();
    const selection = cachedSeller ? getStoredSellerSelection() : null;
    cachedExpiresAt = selection ? sellerExpiresAt(Date.parse(selection.selectedAt)) : Infinity;
    if (!cachedSeller) cachedRawValue = window.localStorage.getItem(CURRENT_SELLER_STORAGE_KEY);
  }
  return cachedSeller;
}

function subscribe(callback: () => void) {
  window.addEventListener(CURRENT_SELLER_CHANGE_EVENT, callback);
  window.addEventListener("storage", callback);
  // Once a minute: the time of the seller may be out.
  const timer = window.setInterval(callback, 60_000);
  return () => {
    window.removeEventListener(CURRENT_SELLER_CHANGE_EVENT, callback);
    window.removeEventListener("storage", callback);
    window.clearInterval(timer);
  };
}

export function useCurrentSeller() {
  return useSyncExternalStore(subscribe, getSnapshot, () => null);
}
