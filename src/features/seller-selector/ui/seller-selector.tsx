"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AUTH_CHANGED_EVENT, getCurrentUser } from "@/shared/api/auth";
import type { Seller } from "@/entities/seller";
import {
  clearStoredCurrentSeller,
  dropAdminSeller,
  getStoredSellerSelection,
  isAdminSeller,
  isSellerActivityDue,
  isSellerSelectionReported,
  markSellerActivitySent,
  markSellerSelectionReported,
  setStoredCurrentSeller,
  useCurrentSeller
} from "@/entities/seller";
import { useIsStoreAuthorized, useSelectedStore } from "@/entities/store";
import { loadAdminSeller } from "@/entities/seller/api/admin-seller";
import { sendSellerActivity, sendSellerEvent } from "@/entities/seller/api/seller-events";
import { isAdminUser } from "@/shared/lib/permissions";
import { SellerBarcodeModal } from "./seller-barcode-modal";
import { SellerMenu } from "./seller-menu";
import { PersonalAccountDialog } from "./personal-account-dialog";

function subscribeToAuth(callback: () => void) {
  window.addEventListener(AUTH_CHANGED_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(AUTH_CHANGED_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}
// An administrator has it always: «Войти админом».
const selectionSnapshot = () => { const user = getCurrentUser(); return user?.seller_selection_available === true || isAdminUser(user); };
const serverSelectionSnapshot = () => false;
const adminSnapshot = () => isAdminUser(getCurrentUser());

export function SellerSelector() {
  const available = useSyncExternalStore(subscribeToAuth, selectionSnapshot, serverSelectionSnapshot);
  useEffect(() => { dropAdminSeller(); return subscribeToAuth(dropAdminSeller); }, []);
  return available ? <AvailableSellerSelector /> : null;
}

function AvailableSellerSelector() {
  const currentSeller = useCurrentSeller();
  const isAdmin = useSyncExternalStore(subscribeToAuth, adminSnapshot, serverSelectionSnapshot);
  const [adminState, setAdminState] = useState<"" | "busy" | "failed">("");
  const isStoreAuthorized = useIsStoreAuthorized();
  const store = useSelectedStore();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isPersonalAccountOpen, setIsPersonalAccountOpen] = useState(false);
  const selectorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isMenuOpen) return;

    function handlePointerDown(event: PointerEvent) {
      if (!selectorRef.current?.contains(event.target as Node)) {
        setIsMenuOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setIsMenuOpen(false);
    }

    document.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isMenuOpen]);

  // RMS does not take the seller any more (blocked or deleted in «Исполнители»): the device forgets the seller.
  function drop(id: string) {
    if (getStoredSellerSelection()?.seller.id === id) clearStoredCurrentSeller();
  }
  // The coming in and out of the sellers goes to RMS («АРМ ТУ» shows who is in the store). A store may have several
  // sellers at once: another seller scanned in comes in, the one before stays in until «Выйти».
  function handleSelect(seller: Seller) {
    const fresh = currentSeller?.id !== seller.id;
    setStoredCurrentSeller(seller);
    // The same seller scanned again is in already: the new time of the scan is not sent.
    const selection = getStoredSellerSelection();
    if (!fresh && selection) markSellerSelectionReported(selection);
    else reportSelection();
  }
  // The coming in of the chosen seller goes to RMS once per choice — also for a seller chosen before the site sent the
  // events (with the time of the scan): it is marked sent only when RMS has it, so a failure is sent again later.
  function reportSelection() {
    const selection = getStoredSellerSelection();
    if (!selection || !store?.id || isSellerSelectionReported(selection)) return;
    void sendSellerEvent(store.id, selection.seller, "in", selection.selectedAt).then(sent => { if (sent === "ok") markSellerSelectionReported(selection); else if (sent === "refused") drop(selection.seller.id); });
  }
  // The actions on the device while a seller is chosen go to RMS as the activity of the seller, at most every 5 minutes.
  useEffect(() => {
    if (!isStoreAuthorized || !store?.id || !currentSeller) return;
    const seller = currentSeller, storeId = store.id;
    let sending = false;
    const acted = () => {
      if (sending || !isSellerActivityDue(seller.id)) return;
      sending = true;
      const at = Date.now();
      void sendSellerActivity(storeId, seller).then(sent => { if (sent === "ok") markSellerActivitySent(seller.id, at); else if (sent === "refused") drop(seller.id); }).finally(() => { sending = false; });
    };
    window.addEventListener("pointerdown", acted, { capture: true, passive: true });
    window.addEventListener("keydown", acted, { capture: true, passive: true });
    return () => {
      window.removeEventListener("pointerdown", acted, { capture: true });
      window.removeEventListener("keydown", acted, { capture: true });
    };
  }, [isStoreAuthorized, store?.id, currentSeller]);
  useEffect(() => {
    if (isStoreAuthorized) reportSelection();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once the store is known for the chosen seller
  }, [isStoreAuthorized, store?.id, currentSeller?.id]);

  const handleModalClose = useCallback(() => setIsModalOpen(false), []);

  function handleLogout() {
    setIsMenuOpen(false);
    if (currentSeller) void sendSellerEvent(store?.id, currentSeller, "out");
    clearStoredCurrentSeller();
  }

  function handleScanBadge() {
    if (!isStoreAuthorized) return;
    setIsMenuOpen(false);
    setIsModalOpen(true);
  }

  // «Войти админом»: the administrator works in the store under the own name, without a badge.
  async function handleAdmin() {
    if (!store?.id || adminState === "busy") return;
    setAdminState("busy");
    try {
      handleSelect(await loadAdminSeller());
      setAdminState("");
      setIsMenuOpen(false);
    } catch { setAdminState("failed"); }
  }

  function handleOpenPersonalAccount() {
    setIsMenuOpen(false);
    setIsPersonalAccountOpen(true);
  }

  const initials = currentSeller?.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase() || "СА";

  return (
    <>
      <div ref={selectorRef} className="relative w-48 rounded-lg border app-border app-surface shadow-sm transition hover:bg-slate-50">
        <button aria-controls="seller-menu" aria-expanded={isMenuOpen} className="flex min-h-12 w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left app-text focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2" type="button" onClick={() => { setAdminState(""); setIsMenuOpen((isOpen) => !isOpen); }}>
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-indigo-50 text-xs font-black text-indigo-500">
            {initials}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-extrabold leading-tight">
              {currentSeller?.name ?? "Продавец не указан"}
            </span>
            <span className={`mt-0.5 block text-[10px] font-semibold leading-tight ${currentSeller ? "text-green-600" : "app-muted"}`}>
              {isAdminSeller(currentSeller) ? "Администратор" : currentSeller ? "Смена открыта" : "Смена не открыта"}
            </span>
          </span>
          <svg aria-hidden="true" className={`h-5 w-5 shrink-0 app-muted transition-transform ${isMenuOpen ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24">
            <path d="m8 10 4 4 4-4" />
          </svg>
        </button>
        {isMenuOpen ? (
          <SellerMenu
            admin={isAdmin && !isAdminSeller(currentSeller) ? { disabled: !store?.id || adminState === "busy", failed: adminState === "failed", onClick: () => void handleAdmin() } : undefined}
            canLogout={currentSeller !== null}
            canScanBadge={isStoreAuthorized}
            onLogout={handleLogout}
            onOpenPersonalAccount={handleOpenPersonalAccount}
            onScanBadge={handleScanBadge}
          />
        ) : null}
      </div>
      {isModalOpen ? (
        <SellerBarcodeModal onClose={handleModalClose} onSelect={handleSelect} />
      ) : null}
      {isPersonalAccountOpen ? (
        <PersonalAccountDialog onClose={() => setIsPersonalAccountOpen(false)} />
      ) : null}
    </>
  );
}
