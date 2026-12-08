import { Suspense } from "react";
import { MonitorPage } from "@/screens/territory/monitor-page";

// «АРМ ТУ»: the monitoring of the stores and the tasks of the stores (?section=tasks, read on the client).
export default function Territory() {
  return <Suspense><MonitorPage /></Suspense>;
}
