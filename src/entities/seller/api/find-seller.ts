import { rmsRequest } from "@/entities/task/api";
import { SellersResponseSchema, type Seller } from "@/entities/seller";
import { fetchJson } from "@/shared/api/fetch-json";

// Why RMS does not take a badge: the seller is blocked in «Исполнители» or another badge was made for the seller.
export const refusals: Record<string, string> = { blocked: "Продавец заблокирован: войти по этому бейджу нельзя", reissued: "Этот бейдж больше не действует: продавцу выпущен новый" };
type Checked = { seller: { id: string; name: string; user_id: string } | null; refused: string };
// Without RMS the badge is looked up in 1C as before: a store does not stop because of it.
const check = (badge: string, seller?: Seller) => rmsRequest<Checked>("sellers/check", "POST", { badge, ...(seller ? { seller: { id: seller.id, name: seller.name, user_id: seller.userId } } : {}) }).catch(() => null);

// The seller of a badge: RMS knows the ones it made and the blocked ones, the others are in 1C. refused — why the badge does
// not work; the seller found in 1C is told to RMS, which may refuse too.
export async function findSellerByBarcode(barcode: string): Promise<{ seller: Seller | null; refused: string }> {
  const badge = barcode.trim(), known = await check(badge);
  if (known?.refused) return { seller: null, refused: refusals[known.refused] ?? refusals.blocked };
  if (known?.seller) return { seller: { id: known.seller.id, name: known.seller.name, userId: known.seller.user_id }, refused: "" };
  const seller = await findInOneC(badge);
  const refused = seller && (await check(badge, seller))?.refused;
  return refused ? { seller: null, refused: refusals[refused] ?? refusals.blocked } : { seller, refused: "" };
}

async function findInOneC(barcode: string): Promise<Seller | null> {
  const searchParams = new URLSearchParams({ sellerBarcode: barcode });
  const { data } = await fetchJson(
    `/api/entities/sellers?${searchParams}`,
    SellersResponseSchema,
    { cache: "no-store" }
  );
  return data.data[0] ?? null;
}
