"use client";

import { usePermissions } from "@/shared/lib/permissions";
import { useState } from "react";
import { useSelectedStore } from "@/entities/store";
import { useTestingStore } from "@/entities/store/model/use-testing-store";
import { TEMPERATURE_TASK_SHOWN } from "@/entities/temperature/model";
import { Documents } from "@/widgets/documents";
import { SupplyTile } from "@/widgets/supplies";
import { WidgetPanel } from "@/shared/ui/widget-panel";
import { ContactsDialog } from "./contacts-dialog";
import { ContactsIcon } from "./contacts-icon";
import { ServiceRequests } from "./service-requests";

// «Хозснабжение» is hidden from the stores for now: true shows the tile (and only then its requests are loaded). A testing
// store has it, as the requests of the equipment, already.
const SUPPLY_TILE_SHOWN: boolean = false;

export function ServiceDesk() {
  const can = usePermissions();
  const [contactsOpen, setContactsOpen] = useState(false);
  // «Заявки» go with the journal of the temperatures: their requests are opened by its readings.
  const store = useSelectedStore()?.id, testing = useTestingStore(store), requests = (TEMPERATURE_TASK_SHOWN || testing) && Boolean(store);
  return <>
    <WidgetPanel accent="orange" description="Обращения поддержки" icon="message" title="Сервис-деск">
      <div className="space-y-3">
      {requests && <ServiceRequests key={store} storeID={store!} />}
      {(SUPPLY_TILE_SHOWN || testing) && <SupplyTile />}
      {can("contacts") && <button type="button" aria-haspopup="dialog" className="flex w-full items-center gap-3 rounded-xl border app-border app-surface-muted px-3 py-3 text-left text-sm font-semibold app-text transition hover:border-orange-400 focus:outline-none focus:ring-2 focus:ring-orange-400" onClick={() => setContactsOpen(true)}>
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-orange-100 text-orange-700"><ContactsIcon /></span>
        <span>Контакты</span>
      </button>}
      {can("documents") && <Documents />}
      </div>
    </WidgetPanel>
    {can("contacts") && contactsOpen ? <ContactsDialog onClose={() => setContactsOpen(false)} /> : null}
  </>;
}
