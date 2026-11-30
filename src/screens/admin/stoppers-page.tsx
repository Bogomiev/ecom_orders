"use client";

import { ManagerShell } from "./manager-shell";
import { StopperManager } from "./stopper-manager";
import "./admin.css";

// Stopper management for the manager role (admins may open it too), in the side menu layout of the equipment.
export function StoppersPage() {
 return <ManagerShell active="stoppers" title="Стопперы">{() => <div className="admin-page manager-content"><StopperManager /></div>}</ManagerShell>;
}
