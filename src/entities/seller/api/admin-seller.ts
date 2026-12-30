import { rmsRequest } from "@/entities/task/api";
import type { Seller } from "@/entities/seller";

// The administrator signed in as a seller, with the user of 1C of the card in «Исполнители» linked to the administrator.
export async function loadAdminSeller(): Promise<Seller> {
  const { seller } = await rmsRequest<{ seller: { id: string; name: string; user_id: string } }>("sellers/admin", "POST", {});
  return { id: seller.id, name: seller.name, userId: seller.user_id };
}
