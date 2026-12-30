import { getCurrentUser } from "../../../shared/api/auth";
import { isAdminUser } from "../../../shared/lib/permissions";
import { clearStoredCurrentSeller, getStoredCurrentSeller } from "./current-seller";
import type { Seller } from "./types";

// «Войти админом»: an administrator works in a store as a seller without a badge (the id is given by RMS: «admin-» and the
// id of the user).
export const ADMIN_SELLER_PREFIX = "admin-";
export const isAdminSeller = (seller: Seller | null) => seller?.id.startsWith(ADMIN_SELLER_PREFIX) === true;

// The administrator signed out or another user signed in on the device: nobody works as the administrator there.
export function dropAdminSeller() {
  const user = getCurrentUser(), seller = getStoredCurrentSeller();
  if (isAdminSeller(seller) && (!isAdminUser(user) || user?.id !== undefined && seller?.id !== `${ADMIN_SELLER_PREFIX}${user.id}`)) clearStoredCurrentSeller();
}

// The documents of 1C (orders, receipts, returns) are signed by the user of 1C of the seller: why there is none, null — there is.
export function sellerProblem(seller = getStoredCurrentSeller()): { title: string; text: string } | null {
  if (!seller) return { title: "Не выбран продавец!", text: "Нажмите на кнопку выбора продавца и отсканируйте штрихкод на бейдже." };
  if (seller.userId.trim()) return null;
  return { title: "Нет пользователя 1С", text: isAdminSeller(seller)
    ? "Документ уходит в 1С, а админ не связан с её пользователем. В «Администрирование» → «Исполнители» откройте карточку продавца из 1С, укажите себя в поле «Пользователь системы» и войдите админом заново."
    : "Документ уходит в 1С, а этот продавец заведён без неё. Войдите по бейджу продавца из 1С." };
}
