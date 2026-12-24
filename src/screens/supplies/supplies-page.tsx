"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { loadSupplyPrint } from "@/entities/supply/api";
import { numberOf, S, type SupplyKind, type SupplyRequest } from "@/entities/supply/model";
import { ManagerShell } from "../admin/manager-shell";
import { SupplyItems } from "./items";
import { SupplyKit } from "./kit";
import { NewRequest } from "./new-request";
import { SupplyPrint } from "./print";
import { SupplyRequests } from "./requests";
import { SupplyCard } from "./request-card";
import { SupplySchedule } from "./schedule";
import { useSupplies } from "./use-supplies";
import "@/entities/supply/supply.css";
import "./supplies.css";

// «Хозснабжение» (from the prototype of the requests for stationery and household goods): «Заявки магазинов», «Позиции»,
// «Типовой комплект» of a new store and «График заявок» of the groups of stores. The stores fill the requests in their
// «Сервис-деск», the pickers of the warehouse gather them on /picking. For the roles given the application and the admins
// (RMS checks it too).
type Section = "supplyRequests" | "supplyItems" | "supplyKit" | "supplySchedule";
const sections: Record<string, Section> = { items: "supplyItems", kit: "supplyKit", schedule: "supplySchedule" };

export function SuppliesPage() {
 const [waiting, setWaiting] = useState<number>();
 const section = sections[useSearchParams().get("section") ?? ""] ?? "supplyRequests";
 return <ManagerShell active={section} title="Хозснабжение" counts={waiting ? { supplyRequests: waiting } : {}}>{() => <Sections section={section} onWaiting={setWaiting} />}</ManagerShell>;
}

// The menu counts the requests filled by the stores and waiting for the office.
function Sections({ section, onWaiting }: { section: Section; onWaiting: (v: number) => void }) {
 const data = useSupplies();
 const router = useRouter();
 const [opened, setOpened] = useState<number | null>(null);
 const [creating, setCreating] = useState<SupplyKind | null>(null);
 const [printing, setPrinting] = useState<SupplyRequest[] | null>(null);
 // The filters of the list start over when a request is made: it must be seen in the list.
 const [listKey, setListKey] = useState(0);
 const waiting = data.list?.requests.filter(r => r.status === S.submitted).length;
 useEffect(() => { if (waiting !== undefined) onWaiting(waiting); }, [waiting, onWaiting]);
 async function print(ids: number[]) {
  try { setPrinting(await loadSupplyPrint(ids)); } catch (e) { data.say((e as Error).message); }
 }
 if (!data.setup || !data.list) return data.error
  ? <div className="eq-error" role="alert">{data.error} <button type="button" className="eq-btn" onClick={data.retry}>Повторить</button></div>
  : <p className="eq-empty" role="status">Загружаем…</p>;
 const setup = data.setup;
 return <>
  {data.error && <div className="eq-error" role="alert">{data.error}</div>}
  {section === "supplyItems" ? <SupplyItems data={data} setup={setup} />
   : section === "supplyKit" ? <SupplyKit data={data} setup={setup} onCreate={() => setCreating("new")} />
   : section === "supplySchedule" ? <SupplySchedule data={data} setup={setup} />
   : <SupplyRequests key={listKey} data={data} list={data.list} setup={setup} onOpen={setOpened} onCreate={() => setCreating("add")} onPrint={ids => void print(ids)} />}
  {opened !== null && <SupplyCard key={opened} id={opened} data={data} setup={setup} onClose={() => setOpened(null)} onPrint={id => void print([id])} />}
  {creating && <NewRequest kind={creating} data={data} setup={setup} onClose={() => setCreating(null)} onCreated={r => {
   setCreating(null); setOpened(r.id); setListKey(v => v + 1); data.setMonth(""); data.reload(); data.reloadSetup(); data.say(`Заявка ${numberOf(r)} создана`);
   if (section !== "supplyRequests") router.push("/supplies");
  }} />}
  {printing && <SupplyPrint requests={printing} catalog={setup} today={data.today} onClose={() => setPrinting(null)} />}
  {data.toast && <div className="eq-toast" role="status">{data.toast}</div>}
 </>;
}
