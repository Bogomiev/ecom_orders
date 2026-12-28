"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AUTH_CHANGED_EVENT, getCurrentUser } from "@/shared/api/auth";
import { isOfficeOnly, isPickerOnly, isTechnicianOnly, PICKING_PATH, TECHNICIAN_PATH } from "@/shared/lib/permissions";
import { useOrderHistoryDays } from "@/entities/order";
import { PageShell } from "@/shared/ui/page-shell";
import { WidgetPanel } from "@/shared/ui/widget-panel";
import { GoodsDistribution } from "@/widgets/goods-distribution";
import { KeyIndicators } from "@/widgets/key-indicators";
import { OrdersList } from "@/widgets/orders-list";
import { OrdersPageHeader } from "@/widgets/orders-screen-header";
import { ServiceDesk } from "@/widgets/service-desk";

import { CurrentTasks } from "@/widgets/tasks/current-tasks";
import { ServiceDashboard } from "./service-dashboard";

export function HomePage() {
  const [notificationOrdersCount, setNotificationOrdersCount] = useState(0);
  const [isHistoryEnabled, setIsHistoryEnabled] = useState(false);
  const historyDays = useOrderHistoryDays();
  const router = useRouter();
  // A manager sees only stopper management, also right after logging in by a link with a token; a picker of the warehouse
  // sees only the picking, a technician — only the requests of the equipment.
  useEffect(() => {
    const redirect = () => {
      const user = getCurrentUser();
      if (isPickerOnly(user)) router.replace(PICKING_PATH);
      else if (isTechnicianOnly(user)) router.replace(TECHNICIAN_PATH);
      else if (isOfficeOnly(user)) router.replace("/services");
    };
    redirect();
    window.addEventListener(AUTH_CHANGED_EVENT, redirect);
    return () => window.removeEventListener(AUTH_CHANGED_EVENT, redirect);
  }, [router]);

  return (
    <PageShell className="home-page-shell h-screen min-h-0 overflow-hidden pb-0">
      <div className="flex h-full min-h-0 flex-col">
        <OrdersPageHeader ordersCount={notificationOrdersCount} />

        <ServiceDashboard>
        <WidgetPanel
          accent="blue"
          className="orders-widget h-full min-h-0 self-stretch"
          instructionsHref="/instructions#orders"
          description="Обработка и сборка"
          icon="cart"
          headerAction={(
            <button
              aria-label={isHistoryEnabled ? "Скрыть историю заказов" : "Показать историю заказов"}
              aria-pressed={isHistoryEnabled}
              className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg border transition ${
                isHistoryEnabled
                  ? "border-blue-600 bg-blue-600 text-white shadow-sm"
                  : "app-border app-surface-muted app-muted hover:border-blue-400 hover:text-blue-600"
              }`}
              title={`Выданные и отмененные заказы за ${historyDays} дн.`}
              type="button"
              onClick={() => setIsHistoryEnabled((enabled) => !enabled)}
            >
              <svg aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24">
                <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                <path d="M3 3v5h5M12 7v5l3 2" />
              </svg>
            </button>
          )}
          title="Интернет-заказы"
        >
          <OrdersList
            layout="list"
            historyDays={isHistoryEnabled ? historyDays : undefined}
            onNotificationOrdersCountChange={setNotificationOrdersCount}
          />
        </WidgetPanel>

        <GoodsDistribution />
        <CurrentTasks />
        <ServiceDesk />
        <KeyIndicators />
        </ServiceDashboard>
      </div>
    </PageShell>
  );
}
