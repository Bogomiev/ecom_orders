"use client";

import { showsOfficeServices } from "@/shared/lib/permissions";
import { useState, useSyncExternalStore } from "react";
import { AUTH_CHANGED_EVENT, getCurrentUser } from "@/shared/api/auth";
import Image from "next/image";
import Link from "next/link";
import { InstructionsIcon } from "@/shared/ui/instructions-icon";
import { useSelectedStore } from "@/entities/store";
import { StoreSelector } from "@/features/store-selector";
import { SellerSelector } from "@/features/seller-selector";
import { PageNotificationStack } from "@/shared/ui/page-notification";
import { usePageNotifications } from "@/shared/lib/use-page-notifications";
import { useClock } from "@/shared/lib/use-clock";
import { ScreenSettingsDialog, testNotifications } from "./screen-settings-dialog";
import { useActiveOrdersNotification } from "../model/use-active-orders-notification";

function subscribeToRole(callback: () => void) {
  window.addEventListener(AUTH_CHANGED_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(AUTH_CHANGED_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}
// The button of the services (four squares) opens the office services (the administration is one of them for admins).
const servicesSnapshot = () => showsOfficeServices(getCurrentUser());
const serverServicesSnapshot = () => false;

type OrdersPageHeaderProps = {
  ordersCount: number;
};

export function OrdersPageHeader({ ordersCount }: OrdersPageHeaderProps) {
  const { dismiss, notifications, notify } = usePageNotifications(8000);
  const currentTime = useClock();
  const selectedStore = useSelectedStore();
  const hasServices = useSyncExternalStore(subscribeToRole, servicesSnapshot, serverServicesSnapshot);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [storeTrigger, setStoreTrigger] = useState<HTMLDivElement | null>(null);
  useActiveOrdersNotification(ordersCount, notify);

  return (
    <>
      <header className="top-header flex min-h-[4.5rem] items-center justify-between gap-4 border-b app-border app-surface px-3 py-2">
        <div className="header-identity flex min-w-0 flex-1 items-center gap-3">
          <Image src="/icon.svg" alt="Личный кабинет магазина" width={32} height={32} className="brand-mark" unoptimized />
          <div className="header-selectors flex min-w-0 flex-1 flex-wrap gap-2">
            <SellerSelector />
            {selectedStore ? <span className="hidden min-[660px]:block min-w-0 self-center truncate text-sm font-bold app-text" title={selectedStore.name}>{selectedStore.name}</span> : null}
          </div>
        </div>
        <div className="header-actions flex items-center gap-2.5">
          <span className="header-clock min-w-[4.5rem] text-sm font-extrabold tabular-nums">{currentTime}</span>
          <Link href="/instructions/general" aria-label="Общие инструкции" title="Общие инструкции" className="header-icon-button grid h-9 w-9 shrink-0 place-items-center rounded-lg border app-border app-surface-muted app-muted focus:outline-none focus:ring-2 focus:ring-blue-500"><InstructionsIcon /></Link>
          {hasServices && <Link href="/services" aria-label="Приложения" title="Приложения" className="header-icon-button grid h-9 w-9 shrink-0 place-items-center rounded-lg border app-border app-surface-muted app-muted focus:outline-none focus:ring-2 focus:ring-blue-500">
            <svg aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24">
              <rect x="4" y="4" width="7" height="7" rx="1.5" />
              <rect x="13" y="4" width="7" height="7" rx="1.5" />
              <rect x="4" y="13" width="7" height="7" rx="1.5" />
              <rect x="13" y="13" width="7" height="7" rx="1.5" />
            </svg>
          </Link>}
          <button aria-label="Настройки" title="Настройки" aria-haspopup="dialog" className="header-icon-button grid h-9 w-9 place-items-center rounded-lg border app-border app-surface-muted" type="button" onClick={() => setSettingsOpen(true)}>
            <svg aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24">
              <path d="m9.5 3-.6 2.4-2 .9-2.2-.3-1.5 2.6 1.6 1.8v3.2l-1.6 1.8 1.5 2.6 2.2-.3 2 .9.6 2.4h5l.6-2.4 2-.9 2.2.3 1.5-2.6-1.6-1.8v-3.2l1.6-1.8-1.5-2.6-2.2.3-2-.9L14.5 3Z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
          </button>
        </div>
      </header>
      <StoreSelector triggerContainer={storeTrigger} hideTrigger />
      {settingsOpen ? <ScreenSettingsDialog store={<div ref={setStoreTrigger} />} onClose={() => setSettingsOpen(false)} onSignalTest={() => testNotifications(notify)} /> : null}
      <PageNotificationStack
        notifications={notifications}
        onClose={dismiss}
      />
    </>
  );
}
