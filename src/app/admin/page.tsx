import { Suspense } from "react";
import { AdminPage } from "@/screens/admin/admin-page";

// Rendered on request: the router of Next keys a prerendered page without its ?query, so a link to another section
// (or to the page itself) went back to the section the page was first opened on.
export const dynamic = "force-dynamic";

// The section comes from ?section=, read on the client.
export default function Admin() {
  return <Suspense><AdminPage /></Suspense>;
}
