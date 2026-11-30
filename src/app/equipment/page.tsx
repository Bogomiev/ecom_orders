import { Suspense } from "react";
import { EquipmentPage } from "@/screens/equipment/equipment-page";

// The section comes from ?section=, read on the client.
export default function Equipment() {
  return <Suspense><EquipmentPage /></Suspense>;
}
