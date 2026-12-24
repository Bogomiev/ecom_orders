import type { Metadata } from "next";
import { PickingPage } from "@/screens/picking/picking-page";

export const metadata: Metadata = { title: "Сборка заявок" };

// The picking of the requests for stationery and household goods: a page of its own for the warehouse, opened by the
// personal link of a picker.
export default function Picking() {
  return <PickingPage />;
}
