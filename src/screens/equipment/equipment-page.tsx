"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { loadEquipmentModels, loadEquipmentTypes } from "@/entities/equipment-type/api";
import { sortTypes, type EquipmentModel, type EquipmentType } from "@/entities/equipment-type/model";
import { loadRequests } from "@/entities/equipment-request/api";
import { needsOffice, type RequestOffice } from "@/entities/equipment-request/model";
import { loadStorageGroups } from "@/entities/storage-group/api";
import type { StorageGroup } from "@/entities/storage-group/model";
import { ManagerShell, equipmentSections, type EquipmentSection, type MenuKey } from "../admin/manager-shell";
import { EquipmentModels } from "./equipment-models";
import { EquipmentTypes } from "./equipment-types";
import { Requests } from "./requests";
import { StorageGroups } from "./storage-groups";
import { StoreEquipment } from "./store-equipment";
import { Temperatures } from "./temperatures";

// The books in the order of the page: the types by their storage groups, the models by their types (as they were
// added within one type).
function ordered(groups: StorageGroup[], types: EquipmentType[], models: EquipmentModel[]) {
 const sorted = sortTypes(types, groups), place = new Map(sorted.map((t, i) => [t.id, i]));
 return { groups, types: sorted, models: models.map((m, i) => ({ m, i })).sort((a, b) => (place.get(a.m.type_id) ?? 1e6) - (place.get(b.m.type_id) ?? 1e6) || a.i - b.i).map(v => v.m) };
}
// The reference books shared by the sections: storage groups, equipment types and models (they refer to each other).
function useReferences(enabled: boolean) {
 const [data, setData] = useState<{ groups: StorageGroup[]; types: EquipmentType[]; models: EquipmentModel[] }>({ groups: [], types: [], models: [] });
 const [loading, setLoading] = useState(true);
 const [error, setError] = useState("");
 // Loads the books; a failure is shown on the page and rejects the returned promise.
 const reload = useCallback(() => Promise.all([loadStorageGroups(), loadEquipmentTypes(), loadEquipmentModels()])
  .then(([groups, types, models]) => { setData(ordered(groups, types, models)); setError(""); }, (e: Error) => { setError(e.message); throw e; })
  .finally(() => setLoading(false)), []);
 useEffect(() => {
  if (!enabled) return;
  let active = true;
  Promise.all([loadStorageGroups(), loadEquipmentTypes(), loadEquipmentModels()])
   .then(([groups, types, models]) => { if (active) { setData(ordered(groups, types, models)); setError(""); } }, (e: Error) => { if (active) setError(e.message); })
   .finally(() => { if (active) setLoading(false); });
  return () => { active = false; };
 }, [enabled]);
 return { ...data, loading, error, reload };
}

// Equipment of the stores, for admins only (the shell refuses everyone else, RMS too); the section is ?section= of the page
// (stores, temps, equipmentRequests, types, models or groups; stores by default, a store by ?store=). Cards slide in from the right.
export function EquipmentPage() {
 const params = useSearchParams();
 const param = params.get("section");
 const section: EquipmentSection = equipmentSections.includes(param as EquipmentSection) ? param as EquipmentSection : "stores";
 const store = section === "stores" ? params.get("store") : null;
 const [counts, setCounts] = useState<Partial<Record<MenuKey, number>>>({});
 return <ManagerShell active={section} title="Оборудование" counts={counts} overdue={(["temps", "equipmentRequests"] as const).filter(k => counts[k])}>{() => <EquipmentSections section={section} store={store} onCounts={setCounts} />}</ManagerShell>;
}
// «Заявки» are loaded for any section: the menu tells how many wait for the office. They change while the page is open.
const REFRESH_MS = 60_000;
function useRequests() {
 const [office, setOffice] = useState<RequestOffice | null>(null), [error, setError] = useState(""), [version, setVersion] = useState(0);
 const reload = useCallback(() => setVersion(v => v + 1), []);
 useEffect(() => {
  let active = true;
  const load = () => void loadRequests().then(v => { if (active) { setOffice(v); setError(""); } }, (e: Error) => { if (active) setError(e.message); });
  load();
  const timer = setInterval(load, REFRESH_MS);
  return () => { active = false; clearInterval(timer); };
 }, [version]);
 return { office, error, reload };
}
// The sections render only for a user with access; the numbers of the books go to the menu.
function EquipmentSections({ section, store, onCounts }: { section: EquipmentSection; store: string | null; onCounts: (counts: Partial<Record<MenuKey, number>>) => void }) {
 const references = useReferences(true);
 const { loading, types, models, groups } = references;
 const requests = useRequests(), waiting = requests.office?.requests.filter(needsOffice).length || undefined;
 // The number of stores is known once «Оборудование» has loaded them.
 const [stores, setStores] = useState<number | undefined>(undefined);
 // The units out of order now, once «Журналы температур» has loaded them.
 const [temps, setTemps] = useState<number | undefined>(undefined);
 useEffect(() => { onCounts(loading ? { equipmentRequests: waiting } : { stores, temps, equipmentRequests: waiting, types: types.length, models: models.length, groups: groups.length }); }, [loading, stores, temps, waiting, types.length, models.length, groups.length, onCounts]);
 return <>
  {references.error && <p role="alert" className="eq-error">{references.error}</p>}
  {section === "stores" && <StoreEquipment storeID={store} references={references} onCount={setStores} />}
  {section === "temps" && <Temperatures references={references} office={requests.office} onAssigned={requests.reload} onCount={setTemps} />}
  {section === "equipmentRequests" && <Requests references={references} office={requests.office} error={requests.error} reload={requests.reload} />}
  {section === "types" && <EquipmentTypes types={references.types} models={references.models} groups={references.groups} loading={references.loading} reload={references.reload} />}
  {section === "models" && <EquipmentModels models={references.models} types={references.types} groups={references.groups} loading={references.loading} reload={references.reload} />}
  {section === "groups" && <StorageGroups types={references.types} groups={references.groups} loading={references.loading} reload={references.reload} />}
 </>;
}
