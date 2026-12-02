import { Suspense } from "react";
import { SalesPlansPage } from "@/screens/sales-plans/sales-plans-page";

// The section comes from ?section=, read on the client.
export default function SalesPlans() {
  return <Suspense><SalesPlansPage /></Suspense>;
}
