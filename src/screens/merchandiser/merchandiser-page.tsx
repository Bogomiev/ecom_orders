"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { isLate } from "@/entities/goods-request/model";
import { ManagerShell } from "../admin/manager-shell";
import { Documents } from "./documents";
import { Requests } from "./requests";
import { ShelfLifePage } from "./shelf-life-page";
import { ShelfTasksPage } from "./shelf-tasks-page";
import { useRequestsData } from "./use-requests";
import "./merchandiser.css";

// «АРМ товароведа» (from the «АРМ товароведа» prototype): «Заявки» — the requests of the stores for a markdown, a return
// or a write-off, approved (a markdown — with a discount) or rejected with a reason the store sees; the markdowns nobody
// decided in time are approved by RMS automatically; «Документы» — the documents of 1C of the returns and the write-offs
// (read only); «Результаты заданий» — how the stores do the control of the shelf life; «Правила и сроки». For the roles given the application and the admins (RMS checks it too).
type Section = "requests" | "documents" | "shelfTasks" | "shelfLife";
const sections: Record<string, Section> = { docs: "documents", "shelf-tasks": "shelfTasks", "shelf-life": "shelfLife" };
type Waiting = { count: number; late: boolean };

export function MerchandiserPage() {
 const [waiting, setWaiting] = useState<Waiting>();
 const section = sections[useSearchParams().get("section") ?? ""] ?? "requests";
 return <ManagerShell active={section} title="АРМ товароведа" counts={waiting ? { requests: waiting.count } : {}} overdue={waiting?.late ? "requests" : undefined}>{() => <Sections section={section} onWaiting={setWaiting} />}</ManagerShell>;
}

// The data stay when the section changes. The menu counts the requests waiting for a decision in the stores chosen.
function Sections({ section, onWaiting }: { section: Section; onWaiting: (v: Waiting) => void }) {
 const data = useRequestsData();
 const pending = data.ready ? (data.list ?? []).filter(r => r.status === "pending" && data.scoped(r.store_id)) : null;
 const count = pending?.length, late = pending?.some(r => isLate(r, data.now)) ?? false;
 useEffect(() => { if (count !== undefined) onWaiting({ count, late }); }, [count, late, onWaiting]);
 return <>{section === "shelfLife" ? <ShelfLifePage /> : section === "shelfTasks" ? <ShelfTasksPage /> : section === "documents" ? <Documents data={data} /> : <Requests data={data} />}
  {data.toast && <div className="eq-toast" role="status">{data.toast}</div>}</>;
}
