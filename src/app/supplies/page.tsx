import { Suspense } from "react";
import { SuppliesPage } from "@/screens/supplies/supplies-page";

// Rendered on request: the router of Next keys a prerendered page without its ?query (see /merchandiser).
export const dynamic = "force-dynamic";

// «Хозснабжение»: the requests of the stores for stationery and household goods.
export default function Supplies() {
  return <Suspense><SuppliesPage /></Suspense>;
}
