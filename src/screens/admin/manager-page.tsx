"use client";

import { useEffect, useState } from "react";
import { AUTH_CHANGED_EVENT, getCurrentUser, logout, restoreSession } from "@/shared/api/auth";
import { useTheme } from "@/shared/lib/use-theme";
import { userApps } from "@/shared/lib/permissions";
import "./admin.css";

import { officeState, type ManagerState } from "./manager-access";
export type ManagerAccess = ManagerState;
function access(): ManagerAccess { return officeState(getCurrentUser()); }

// Access to the office pages: admins and users whose roles open applications; apps — the applications of the user,
// roleList — the roles of the position.
export function useManagerAccess() {
 useTheme();
 const [state, setState] = useState<ManagerAccess>("loading");
 const [retry, setRetry] = useState(0);
 const [leaving, setLeaving] = useState(false);
 useEffect(() => {
  let active = true;
  const changed = () => { if (active) setState(access()); };
  window.addEventListener(AUTH_CHANGED_EVENT, changed);
  window.addEventListener("storage", changed);
  restoreSession().then(session => { if (active) setState(session ? access() : "denied"); }).catch(() => { if (active) setState("error"); });
  return () => { active = false; window.removeEventListener(AUTH_CHANGED_EVENT, changed); window.removeEventListener("storage", changed); };
 }, [retry]);
 const allowed = state === "staff" || state === "admin";
 async function signOut() {
  setLeaving(true);
  try { await logout(); } finally { setLeaving(false); setState("out"); }
 }
 const roleList = allowed ? getCurrentUser()?.roles ?? [] : [];
 const roles = roleList.map(r => r.name), apps = allowed ? userApps(getCurrentUser()) : [];
 return { state, allowed, roles, roleList, apps, name: allowed ? getCurrentUser()?.name ?? "" : "", leaving, signOut, retry: () => { setState("loading"); setRetry(v => v + 1); } };
}

// What a page shows instead of its content while access is checked or denied.
export function AccessMessage({ access }: { access: ReturnType<typeof useManagerAccess> }) {
 return access.state === "loading" ? <p role="status">Проверяем доступ…</p>
  : access.state === "error" ? <div role="alert">Не удалось проверить сессию. <button onClick={access.retry}>Повторить</button></div>
  : access.state === "out" ? <section className="admin-panel"><h2>Вы вышли из аккаунта</h2><p>Чтобы войти снова, откройте ссылку с токеном и введите PIN.</p></section>
  : <section className="admin-panel"><h2>Доступ ограничен</h2><p>Откройте приложение по ссылке с токеном пользователя, роли которого открыто приложение, и введите PIN.</p></section>;
}
