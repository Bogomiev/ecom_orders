"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import { AUTH_CHANGED_EVENT, getCurrentUser } from "@/shared/api/auth";
import { APP_VERSION } from "@/shared/config/app-version";
import { Dialog } from "@/shared/ui/dialog";
import { setStoredOrderHistoryDays, useOrderHistoryDays } from "@/entities/order";
import { useSelectedStore } from "@/entities/store";
import { PhoneLoginDialog } from "@/features/phone-login";
import { playNotificationSound } from "@/shared/lib/notification-sound";
import { showSystemNotification } from "@/shared/lib/system-notification";
import type { PageNotificationTone } from "@/shared/ui/page-notification";
import { useTheme } from "@/shared/lib/use-theme";

function subscribeToUser(callback: () => void) {
  window.addEventListener(AUTH_CHANGED_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(AUTH_CHANGED_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}
const userNameSnapshot = () => getCurrentUser()?.name?.trim() || "Не указан";
const userPositionSnapshot = () => getCurrentUser()?.position_name?.trim() || "Не назначена";
const serverUserTextSnapshot = () => "—";

const NOTIFICATION_TITLE = "Личный кабинет магазина";
const TEST_NOTIFICATION_BODY = "Проверка уведомлений для экрана сборки.";

// The test of the notifications: the sound, the system notification and, where the page shows them, a page one.
export function testNotifications(notify?: (notification: { body: string; title: string; tone?: PageNotificationTone }) => void) {
  playNotificationSound();
  void showSystemNotification(NOTIFICATION_TITLE, { body: TEST_NOTIFICATION_BODY, tag: "assembly-notification-test" });
  notify?.({ body: TEST_NOTIFICATION_BODY, title: NOTIFICATION_TITLE, tone: "info" });
}

type ScreenSettingsDialogProps = {
  // The store row: the store picker on the home page, the name of the chosen store elsewhere.
  store: ReactNode;
  onClose: () => void;
  onSignalTest: () => void;
};

// The settings of the screen: the store, the notifications, the QR login, the theme and the history of the orders
// (the mark options «Не преобразовывать марки» and «Удалять криптохвост» are hidden; their stored values still apply).
// The home page opens them by the gear; the office services — from the profile menu.
export function ScreenSettingsDialog({ store, onClose, onSignalTest }: ScreenSettingsDialogProps) {
  const { isDark, toggleTheme } = useTheme();
  const selectedStore = useSelectedStore();
  const userName = useSyncExternalStore(subscribeToUser, userNameSnapshot, serverUserTextSnapshot);
  const userPosition = useSyncExternalStore(subscribeToUser, userPositionSnapshot, serverUserTextSnapshot);
  const [phoneLoginOpen, setPhoneLoginOpen] = useState(false);
  const historyDays = useOrderHistoryDays();

  return (
    <>
      <Dialog ariaLabelledBy="screen-settings-title" className="w-full max-w-lg max-h-[calc(100dvh-24px)] overflow-y-auto rounded-2xl app-surface shadow-2xl" onClose={onClose}>
        <div className="flex items-center justify-between border-b app-border px-5 py-4">
          <h2 id="screen-settings-title" className="text-lg font-extrabold">Настройки</h2>
          <button aria-label="Закрыть" className="h-9 w-9 rounded-lg border app-border app-surface-muted text-lg" type="button" onClick={onClose}>×</button>
        </div>
        <div className="space-y-4 px-5 py-5">
          <div><p className="mb-2 text-sm font-bold">Магазин</p>{store}</div>
          <button className="flex w-full items-center gap-3 rounded-lg border app-border app-surface-muted px-4 py-3 text-left text-sm font-bold" type="button" onClick={onSignalTest}>
            <svg aria-hidden="true" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24">
              <path d="M11 5 6.5 9H3v6h3.5l4.5 4V5Z" />
              <path d="M15 9a4 4 0 0 1 0 6M17.5 6.5a7.5 7.5 0 0 1 0 11" />
            </svg>
            <span>Проверка уведомлений</span>
          </button>
          {userName ? (
            <button className="flex w-full items-center gap-3 rounded-lg border app-border app-surface-muted px-4 py-3 text-left text-sm font-bold" type="button" onClick={() => setPhoneLoginOpen(true)}>
              <svg aria-hidden="true" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24">
                <rect x="3" y="3" width="7" height="7" rx="1" />
                <rect x="14" y="3" width="7" height="7" rx="1" />
                <rect x="3" y="14" width="7" height="7" rx="1" />
                <path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3" />
              </svg>
              <span>Вход с телефона по QR-коду</span>
            </button>
          ) : null}
          <button className="flex w-full items-center gap-3 rounded-lg border app-border app-surface-muted px-4 py-3 text-left text-sm font-bold" type="button" onClick={toggleTheme}>
            {isDark ? (
              <svg aria-hidden="true" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.8" viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
              </svg>
            ) : (
              <svg aria-hidden="true" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="8" />
                <path d="M12 4a8 8 0 0 0 0 16V4Z" fill="currentColor" stroke="none" />
              </svg>
            )}
            <span>Тема: {isDark ? "Тёмная" : "Светлая"}</span>
          </button>
          <label className="flex flex-wrap items-center gap-2 text-sm" htmlFor="order-history-days">
            <span>Отображать выданные и отмененные заказы</span>
            <input id="order-history-days" aria-label="Количество дней отображения истории заказов" className="h-9 w-20 rounded-lg border app-border app-surface-muted px-2 text-center font-bold" inputMode="numeric" min="1" step="1" type="number" value={historyDays} onChange={(event) => {
              const value = event.currentTarget.valueAsNumber;
              if (Number.isFinite(value) && value >= 1) setStoredOrderHistoryDays(value);
            }} />
            <span>дней</span>
          </label>
        </div>
        <div className="flex items-start justify-between gap-4 border-t app-border px-5 py-3 text-sm app-muted">
          <p className="shrink-0">Версия: <span className="font-semibold tabular-nums">{APP_VERSION}</span></p>
          <p className="min-w-0 break-words text-right">{userName} / {userPosition}</p>
        </div>
      </Dialog>
      {phoneLoginOpen ? <PhoneLoginDialog storeID={selectedStore?.id ?? null} storeName={selectedStore?.name ?? null} onClose={() => setPhoneLoginOpen(false)} /> : null}
    </>
  );
}
