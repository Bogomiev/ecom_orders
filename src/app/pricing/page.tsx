import { Suspense } from "react";
import { PricingPage } from "@/screens/pricing/pricing-page";

// Rendered on request: the router of Next keys a prerendered page without its ?query, so a link to another section
// (or to the page itself) went back to the section the page was first opened on.
export const dynamic = "force-dynamic";

// «АРМ ценообразователя»: the prices of 1C by the pricing models and the stores.
export default function Pricing() {
  return <Suspense><PricingPage /></Suspense>;
}
