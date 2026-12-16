import { Suspense } from "react";
import { MonitorPage } from "@/screens/territory/monitor-page";

// Rendered on request: the router of Next keys a prerendered page without its ?query, so a link to another section
// (or to the page itself) went back to the section the page was first opened on.
export const dynamic = "force-dynamic";

// «АРМ ТУ»: the monitoring of the stores and the tasks of the stores (?section=tasks, read on the client).
export default function Territory() {
  return <Suspense><MonitorPage /></Suspense>;
}
