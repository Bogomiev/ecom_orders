import { authenticatedFetch } from "@/shared/api/auth";
import type { Seller } from "../model/types";

// What RMS answered: it has the event, it does not take the seller (blocked or deleted in «Исполнители»: the seller must be
// dropped on the device), or it could not be told.
export type Sent = "ok" | "refused" | "failed";
async function send(path: string, body: unknown): Promise<Sent> {
 try {
  const response = await authenticatedFetch(`/api/rms/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (response.ok) return "ok";
  // 1002 — the CSRF token, not the seller.
  return response.status === 403 && (await response.json().catch(() => null))?.resultCode !== 1002 ? "refused" : "failed";
 } catch { return "failed"; }
}

// A seller of the store comes in (the badge scanned) or out («Выйти»): RMS keeps it for «АРМ ТУ»; at — the time of the
// scan for a seller chosen before the site sent the events. A failure does not stop the store: the seller is chosen
// anyway; the answer tells whether RMS has it.
export function sendSellerEvent(storeId: string | undefined, seller: Seller, kind: "in" | "out", at?: string): Promise<Sent> {
 if (!storeId) return Promise.resolve("failed");
 return send("sellers/events", { store_id: storeId, seller_id: seller.id, seller_name: seller.name, kind, ...(at ? { at } : {}) });
}

// An action of the chosen seller on the device (a tap, typing, a scan): RMS keeps the last one of the day — «АРМ ТУ»
// shows it, at 23:30 the sellers still in go out at it. The answer tells whether RMS has it.
export function sendSellerActivity(storeId: string | undefined, seller: Seller): Promise<Sent> {
 if (!storeId) return Promise.resolve("failed");
 return send("sellers/activity", { store_id: storeId, seller_id: seller.id, seller_name: seller.name });
}
