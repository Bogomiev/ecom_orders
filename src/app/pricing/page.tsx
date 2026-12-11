import { Suspense } from "react";
import { PricingPage } from "@/screens/pricing/pricing-page";

// «АРМ ценообразователя»: the prices of 1C by the pricing models and the stores.
export default function Pricing() {
  return <Suspense><PricingPage /></Suspense>;
}
