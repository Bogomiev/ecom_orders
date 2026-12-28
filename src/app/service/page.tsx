import type { Metadata } from "next";
import { ServicePage } from "@/screens/service/service-page";

export const metadata: Metadata = { title: "Заявки мастера" };

// The requests of the equipment for a technician: a page of its own for a phone, opened by the personal link and the PIN.
export default function Service() {
  return <ServicePage />;
}
