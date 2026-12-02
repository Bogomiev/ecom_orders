import { Suspense } from "react";
import { AdminPage } from "@/screens/admin/admin-page";

// The section comes from ?section=, read on the client.
export default function Admin() {
  return <Suspense><AdminPage /></Suspense>;
}
