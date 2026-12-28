"use client";

import { useMemo, useSyncExternalStore } from "react";
import { AUTH_CHANGED_EVENT, getCurrentUser, USER_STORAGE_KEY } from "@/shared/api/auth";

function subscribe(changed: () => void) {
 window.addEventListener(AUTH_CHANGED_EVENT, changed); window.addEventListener("storage", changed);
 return () => { window.removeEventListener(AUTH_CHANGED_EVENT, changed); window.removeEventListener("storage", changed); };
}
// The user signed in on the device, null — nobody.
export function useSignedUser() {
 const stored = useSyncExternalStore(subscribe, () => localStorage.getItem(USER_STORAGE_KEY), () => null);
 return useMemo(() => stored === null ? null : getCurrentUser(), [stored]);
}
