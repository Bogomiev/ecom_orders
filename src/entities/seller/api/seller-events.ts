import { rmsRequest } from "@/entities/task/api";
import type { Seller } from "../model/types";

// A seller of the store comes in (the badge scanned) or out («Выйти»): RMS keeps it for «АРМ ТУ». A failure does not
// stop the store: the event is lost, the seller is chosen anyway.
export function sendSellerEvent(storeId: string | undefined, seller: Seller, kind: "in" | "out") {
 if (!storeId) return;
 void rmsRequest("sellers/events", "POST", { store_id: storeId, seller_id: seller.id, seller_name: seller.name, kind }).catch(() => undefined);
}
