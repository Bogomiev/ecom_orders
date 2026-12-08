import type { Seller } from "./types";

export const CURRENT_SELLER_STORAGE_KEY = "ecom-orders-current-seller";
export const CURRENT_SELLER_TTL_HOURS = 16;
// The chosen seller is dropped at 23:30 of the day of the scan (the time of the device; a scan after 23:30 — of the next
// day), at most 16 hours after the scan: out of a shift nobody works, the next day starts with a scan of the badge. RMS
// goes out the sellers still in at 23:30 too, at the time of their last activity.
export function sellerExpiresAt(selectedAt: number) {
  const end = new Date(selectedAt);
  end.setHours(23, 30, 0, 0);
  if (end.getTime() <= selectedAt) end.setDate(end.getDate() + 1);
  return Math.min(end.getTime(), selectedAt + CURRENT_SELLER_TTL_HOURS * 60 * 60 * 1000);
}
export const CURRENT_SELLER_CHANGE_EVENT = "ecom-orders-current-seller-change";

export type StoredSeller = {
  seller: Seller;
  selectedAt: string;
};

function isSeller(value: unknown): value is Seller {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    "name" in value &&
    "userId" in value &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    typeof value.userId === "string"
  );
}

export function getStoredCurrentSeller(): Seller | null {
  if (typeof window === "undefined") return null;

  const rawValue = window.localStorage.getItem(CURRENT_SELLER_STORAGE_KEY);
  if (!rawValue) return null;

  try {
    const value = JSON.parse(rawValue) as Partial<StoredSeller>;
    const selectedAt =
      typeof value.selectedAt === "string" ? Date.parse(value.selectedAt) : NaN;
    const expiresAt = sellerExpiresAt(selectedAt);

    if (!isSeller(value.seller) || !Number.isFinite(selectedAt) || Date.now() > expiresAt) {
      clearStoredCurrentSeller();
      return null;
    }

    return value.seller;
  } catch {
    clearStoredCurrentSeller();
    return null;
  }
}

export function setStoredCurrentSeller(seller: Seller) {
  if (typeof window === "undefined") return;

  const value: StoredSeller = {
    seller,
    selectedAt: new Date().toISOString()
  };
  window.localStorage.setItem(CURRENT_SELLER_STORAGE_KEY, JSON.stringify(value));
  window.dispatchEvent(new Event(CURRENT_SELLER_CHANGE_EVENT));
}

// The seller chosen on the device with the time of the scan (null: none or expired) — for sending to RMS the coming
// in of a seller chosen before the site sent the events.
export function getStoredSellerSelection(): StoredSeller | null {
  const seller = getStoredCurrentSeller();
  if (!seller || typeof window === "undefined") return null;
  try {
    const value = JSON.parse(window.localStorage.getItem(CURRENT_SELLER_STORAGE_KEY) ?? "null") as Partial<StoredSeller>;
    return typeof value.selectedAt === "string" ? { seller, selectedAt: value.selectedAt } : null;
  } catch {
    return null;
  }
}

// Which choice of a seller RMS already has («seller id|time of the scan»): the coming in is sent once per choice.
export const SELLER_REPORTED_STORAGE_KEY = "ecom-orders-current-seller-reported";
const reportKey = (v: StoredSeller) => `${v.seller.id}|${v.selectedAt}`;
export function isSellerSelectionReported(v: StoredSeller) {
  return typeof window !== "undefined" && window.localStorage.getItem(SELLER_REPORTED_STORAGE_KEY) === reportKey(v);
}
export function markSellerSelectionReported(v: StoredSeller) {
  if (typeof window !== "undefined") window.localStorage.setItem(SELLER_REPORTED_STORAGE_KEY, reportKey(v));
}

// The activity of the chosen seller goes to RMS at most every 5 minutes (an action — a tap, typing, a scan): the time
// it was last sent, by seller.
export const SELLER_ACTIVITY_STORAGE_KEY = "ecom-orders-seller-activity";
export const SELLER_ACTIVITY_EVERY_MS = 5 * 60 * 1000;
export function isSellerActivityDue(sellerId: string, now = Date.now()) {
  if (typeof window === "undefined") return false;
  try {
    const last = JSON.parse(window.localStorage.getItem(SELLER_ACTIVITY_STORAGE_KEY) ?? "null") as { seller?: string; at?: number } | null;
    return !last || last.seller !== sellerId || typeof last.at !== "number" || now - last.at >= SELLER_ACTIVITY_EVERY_MS || now < last.at;
  } catch {
    return true;
  }
}
export function markSellerActivitySent(sellerId: string, now = Date.now()) {
  if (typeof window !== "undefined") window.localStorage.setItem(SELLER_ACTIVITY_STORAGE_KEY, JSON.stringify({ seller: sellerId, at: now }));
}

export function clearStoredCurrentSeller() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(CURRENT_SELLER_STORAGE_KEY);
  window.dispatchEvent(new Event(CURRENT_SELLER_CHANGE_EVENT));
}
