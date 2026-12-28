import type { Metadata } from "next";
import { PickingPage } from "@/screens/picking/picking-page";

export const metadata: Metadata = { title: "Сборка заявок" };

// The picking of the requests for stationery and household goods: a page of its own for the warehouse, opened by the
// link of the user of the warehouse, every picker comes in by the badge.
export default function Picking() {
  return <PickingPage />;
}
