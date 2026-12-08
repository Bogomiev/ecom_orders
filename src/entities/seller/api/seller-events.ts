import { rmsRequest } from "@/entities/task/api";
import type { Seller } from "../model/types";

// A seller of the store comes in (the badge scanned) or out («Выйти»): RMS keeps it for «АРМ ТУ»; at — the time of the
// scan for a seller chosen before the site sent the events. A failure does not stop the store: the seller is chosen
// anyway; the answer tells whether RMS has it.
export function sendSellerEvent(storeId: string | undefined, seller: Seller, kind: "in" | "out", at?: string): Promise<boolean> {
 if (!storeId) return Promise.resolve(false);
 return rmsRequest("sellers/events", "POST", { store_id: storeId, seller_id: seller.id, seller_name: seller.name, kind, ...(at ? { at } : {}) }).then(() => true, () => false);
}

// An action of the chosen seller on the device (a tap, typing, a scan): RMS keeps the last one of the day — «АРМ ТУ»
// shows it, at 23:30 the sellers still in go out at it. The answer tells whether RMS has it.
export function sendSellerActivity(storeId: string | undefined, seller: Seller): Promise<boolean> {
 if (!storeId) return Promise.resolve(false);
 return rmsRequest("sellers/activity", "POST", { store_id: storeId, seller_id: seller.id, seller_name: seller.name }).then(() => true, () => false);
}
