import { Suspense } from "react";
import { SalesPlansPage } from "@/screens/sales-plans/sales-plans-page";

// Rendered on request: the router of Next keys a prerendered page without its ?query, so a link to another section
// (or to the page itself) went back to the section the page was first opened on.
export const dynamic = "force-dynamic";

// The section comes from ?section=, read on the client.
export default function SalesPlans() {
  return <Suspense><SalesPlansPage /></Suspense>;
}
