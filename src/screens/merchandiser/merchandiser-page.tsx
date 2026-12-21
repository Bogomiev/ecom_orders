"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { ManagerShell } from "../admin/manager-shell";
import { ShelfLifePage } from "./shelf-life-page";
import { Requests } from "./requests";
import "./merchandiser.css";

// «АРМ товароведа» (from the «Уценки, возвраты, списания» prototype): the block «Заявки» — the requests of the stores
// for a markdown, a return or a write-off. The office approves a request (a markdown — with a discount) or rejects it
// with a reason the store sees; the markdowns nobody decided in time are approved by RMS automatically and are checked
// here once. The returns of the stores to the suppliers are among the requests too: the store sends them itself, RMS
// keeps them and sends them to 1C — the office only sees them (read only). For the roles given the application and the
// admins (RMS checks it too).
export function MerchandiserPage() {
 const [pending, setPending] = useState<number>();
 const shelfLife = useSearchParams().get("section") === "shelf-life";
 return <ManagerShell active={shelfLife ? "shelfLife" : "requests"} title="АРМ товароведа" counts={pending === undefined ? {} : { requests: pending }}>{() => shelfLife ? <ShelfLifePage /> : <Requests onPending={setPending} />}</ManagerShell>;
}
