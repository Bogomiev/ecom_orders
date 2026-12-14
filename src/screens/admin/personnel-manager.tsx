"use client";
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { authenticatedFetch } from "@/shared/api/auth";
import { HIDDEN_APPS, OFFICE_APP_NAMES, OFFICE_APPS, STORE_APP, type OfficeApp } from "@/shared/lib/permissions";
import { AdminDialog as Dialog, RefreshButton, SaveActions, shouldCloseAfterSave } from "./admin-controls";
import { OfficeAppIcon } from "./manager-shell";
import { loadOwners } from "@/entities/store-directory/api";
import type { StoreOwner } from "@/entities/store-directory/model";

// A role: name — its code (the site and RMS know it by the code); title, description — for people; apps — the
// office applications it opens (the administration is for the admins, not given by a role).
type Role = { id: number; name: string; title?: string; description?: string; apps?: string[] };
type StoreFlags = { seller_selection_available: boolean; store_selection_available: boolean; store_selection_required: boolean };
// A position: name — its code (RMS knows the admin position by it), title — for people.
type Position = Role & StoreFlags & { roles: Role[] };
type User = Role & StoreFlags & { user_token: string; isAdmin: boolean; position: number | null; position_name: string | null; login_blocked_until: string | null; roles?: Role[]; owner_id?: number | null };
type Kind = "roles" | "positions" | "users";
type Entry = Role | Position | User;
// The codes the site and RMS act on: the administration, the services of the store («Магазин»), the cash collection,
// «Стопперы» (marketing); a new role takes its own code.
const ROLE_NAMES = ["admin", "store", "cash-collection", "marketing"] as const;
const ROLE_CODE = /^[a-z][a-z0-9-]{1,49}$/;
const roleLabel = (r: Role) => r.title ? `${r.title} (${r.name})` : r.name;
// The name of a role or a position for people: its title, else its code.
const titleOf = (r: Role) => r.title?.trim() || r.name;
// The applications a role gives: «Магазин» (the services of the store on the home page) and the office applications
// (but the hidden ones).
type RoleApp = typeof STORE_APP | OfficeApp;
const ROLE_APPS: readonly RoleApp[] = [STORE_APP, ...OFFICE_APPS.filter(a => !HIDDEN_APPS.includes(a))];
const ROLE_APP_NAMES: Record<RoleApp, string> = { [STORE_APP]: "Магазин", ...OFFICE_APP_NAMES };
const appNames = (r: Role) => (r.apps ?? []).map(a => ROLE_APP_NAMES[a as RoleApp] ?? a).join(", ");
const roleApps = (r: Role) => ROLE_APPS.filter(a => r.apps?.includes(a));
// The applications of a role: the icons as in the panel with the names; the admin role opens all of them and the
// administration.
function RoleApps({ role, short }: { role: Role; short?: boolean }) {
 if (role.name === "admin") return <span className="role-app-list" title="Все приложения и Администрирование">{[...ROLE_APPS, "admin" as const].map(a => <OfficeAppIcon key={a} app={a} />)}{!short && <span className="role-app-note">все, с Администрированием</span>}</span>;
 const apps = roleApps(role);
 if (!apps.length) return short ? null : <>—</>;
 return <span className="role-app-list" title={appNames(role)}>{apps.map(a => short ? <OfficeAppIcon key={a} app={a} /> : <span key={a} className="role-app"><OfficeAppIcon app={a} />{ROLE_APP_NAMES[a]}</span>)}</span>;
}
const labels: Record<Kind,string> = { roles: "Роли", positions: "Должности", users: "Пользователи" };
async function request<T>(path: string, method = "GET", body?: unknown): Promise<T> {
 const response = await authenticatedFetch(`/api/rms/${path}`, {method, ...(body === undefined ? {} : {headers: {"Content-Type":"application/json"}, body: JSON.stringify(body)})});
 const data = await response.json();
 if (!response.ok) throw new Error(response.status === 409 ? "Операция невозможна: запись используется в связанных таблицах или такое значение уже существует. Удалите зависимости либо измените значение." : data.messages?.join("\n") || "Ошибка RMS");
 return data.data;
}
async function list<T>(kind: Kind): Promise<T[]> {
 const out: T[] = [];
 for (let offset=0;;offset+=100) {
  const page = await request<T[]>(`${kind}?limit=100&offset=${offset}`);
  out.push(...page); if (page.length<100) return out;
 }
}
// The users, the positions or the roles: a section of its own in the menu of the administration.
export function PersonnelManager({ kind }: { kind: Kind }) {
 const [roles,setRoles] = useState<Role[]>([]);
 const [positions,setPositions] = useState<Position[]>([]);
 const [users,setUsers] = useState<User[]>([]);
 const [error,setError] = useState("");
 const [loading,setLoading] = useState(true);
 const [version,setVersion] = useState(0);
 const [editor,setEditor] = useState<{kind:Kind; entry?:Entry} | null>(null);
 const [removing,setRemoving] = useState<Entry | null>(null);
 const [busy,setBusy] = useState(false);
 const [link,setLink] = useState<User | null>(null);
 const [query,setQuery] = useState("");
 const reload = useCallback(() => {setLoading(true);setVersion(v=>v+1);},[]);
 useEffect(()=>{
  let active=true;
  Promise.all([list<Role>("roles"),list<Position>("positions"),list<User>("users")]).then(([r,p,u])=>{if(active){setRoles(r);setPositions(p);setUsers(u);setError("");}}).catch(e=>{if(active)setError(e.message);}).finally(()=>{if(active)setLoading(false);});
  return ()=>{active=false;};
 },[version]);
 // The users found by the name.
 const q = query.trim().toLocaleLowerCase("ru");
 const entries: Entry[] = kind==="roles" ? roles : kind==="positions" ? positions : q ? users.filter(u=>u.name.toLocaleLowerCase("ru").includes(q)) : users;
 async function edit(entry:Entry) {
  setBusy(true); setError("");
  try {setEditor({kind,entry:await request<Entry>(`${kind}/${entry.id}`)});} catch(e){setError((e as Error).message);} finally{setBusy(false);}
 }
 async function remove() {
  if(!removing)return; setBusy(true); setError("");
  try{await request(`${kind}/${removing.id}`,"DELETE");setRemoving(null);reload();}catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 return <div className="admin-panel"><header className="admin-section-header"><h2 className="admin-section-title">{labels[kind]}</h2><div className="admin-actions"><button className="primary" disabled={loading || busy} onClick={()=>setEditor({kind})}>Создать</button><RefreshButton disabled={loading} onClick={reload} /></div></header>
 
 {kind==="users" && <div className="personnel-search"><input type="search" aria-label="Поиск пользователя по имени" placeholder="Поиск по имени" value={query} onChange={e=>setQuery(e.target.value)} />{q && <span>Найдено: {entries.length} из {users.length}</span>}</div>}
 {error && <p role="alert" className="admin-error">{error}</p>}
 {loading ? <p role="status">Загрузка…</p> : <div className="files-table-wrap admin-scroll-table" role="region" aria-label={`Список: ${labels[kind]}`} tabIndex={0}><table className={`files-table personnel-table ${kind === "users" ? "personnel-users" : kind === "roles" ? "personnel-roles" : ""}`}><thead><tr><th>Идентификатор</th><th>{kind==="users" ? "Имя" : "Название"}</th>{kind==="roles" && <><th>Код</th><th>Приложения</th><th>В должностях</th></>}{kind==="positions" && <><th>Код</th><th>Роли</th><th>Доступен выбор продавца</th><th>Доступен выбор магазина</th><th>Выбор магазина обязателен</th></>}{kind==="users" && <><th>Токен</th><th>Админ</th><th>Должность</th><th>Заблокирован до</th></>}<th>Действия</th></tr></thead><tbody>{entries.map(entry=><tr key={entry.id}><td>{entry.id}</td><td><button type="button" className="personnel-name-link" disabled={busy} onClick={()=>void edit(entry)}>{kind==="users" ? entry.name : titleOf(entry)}</button></td>{kind==="roles" && <><td><code>{entry.name}</code></td><td><RoleApps role={entry as Role} /></td><td>{positions.filter(p=>p.roles.some(r=>r.id===entry.id)).map(titleOf).join(", ") || "—"}</td></>}{kind==="positions" && <><td><code>{entry.name}</code></td><td>{(entry as Position).roles.map(r=>roles.find(v=>v.id===r.id)?.title || r.name).join(", ")}</td><td><input type="checkbox" aria-label="Доступен выбор продавца" checked={(entry as Position).seller_selection_available} disabled /></td><td><input type="checkbox" aria-label="Доступен выбор магазина" checked={(entry as Position).store_selection_available} disabled /></td><td><input type="checkbox" aria-label="Выбор магазина обязателен" checked={(entry as Position).store_selection_required} disabled /></td></>}{kind==="users" && <><td>{(entry as User).user_token}</td><td><input type="checkbox" aria-label={`Админ: ${entry.name}`} checked={(entry as User).isAdmin} disabled /></td><td>{(entry as User).position_name ?? "—"}</td><td>{(entry as User).login_blocked_until ? new Date((entry as User).login_blocked_until!).toLocaleString("ru-RU") : "—"}</td></>}<td><div className="admin-actions">{kind==="users" && <button className="row-action" aria-label={`Получить ссылку: ${entry.name}`} title="Получить ссылку" disabled={busy} onClick={()=>setLink(entry as User)}><svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1" /><path d="M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1" /></svg></button>}<button className="row-action" aria-label={`Изменить ${kind==="users" ? entry.name : titleOf(entry)}`} title="Изменить" disabled={busy} onClick={()=>void edit(entry)}><svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m15 5 4 4M4 20l5-1L20 8a2.8 2.8 0 0 0-4-4L5 15z" /></svg></button><button className="row-action danger" aria-label={`Удалить ${kind==="users" ? entry.name : titleOf(entry)}`} title="Удалить" disabled={busy} onClick={()=>{setError("");setRemoving(entry);}}><svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="m6 6 12 12M18 6 6 18" /></svg></button></div></td></tr>)}</tbody></table>{!entries.length && <p>{q && kind==="users" ? "Никого не нашли" : "Нет записей"}</p>}</div>}
 {editor && <PersonnelEditor key={`${editor.kind}-${editor.entry?.id ?? "new"}`} {...editor} roles={roles} positions={positions} onClose={()=>setEditor(null)} onSaved={close=>{if(close)setEditor(null);reload();}} />}
 {link && <LoginLinkDialog user={link} onClose={()=>setLink(null)} />}
 {removing && <Dialog actions={<button className="danger" disabled={busy} onClick={()=>void remove()}>Удалить</button>} closeDisabled={busy} title={<>Удалить «{kind==="users" ? removing.name : titleOf(removing)}»?</>} ariaLabel="Удаление записи" className="admin-dialog" onClose={()=>{if(!busy)setRemoving(null);}}><p>Удаление необратимо. Если запись используется в базе, RMS запретит удаление.</p>{error && <p role="alert" className="admin-error">{error}</p>}</Dialog>}
 </div>;
}
function localDate(value: string | null | undefined) {
 if(!value)return "";
 const d=new Date(value); if(Number.isNaN(d.getTime()))return "";
 return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
}
function PersonnelEditor({kind,entry:initialEntry,roles,positions,onClose,onSaved}:{kind:Kind;entry?:Entry;roles:Role[];positions:Position[];onClose:()=>void;onSaved:(close:boolean)=>void}) {
 const formID=useId();
 const [entry,setEntry]=useState(initialEntry);
 const u=entry as User | undefined;
 const [sellerAvailable,setSellerAvailable]=useState((entry as Position | undefined)?.seller_selection_available ?? false);
 const [storeAvailable,setStoreAvailable]=useState((entry as Position | undefined)?.store_selection_available ?? false);
 const [storeRequired,setStoreRequired]=useState((entry as Position | undefined)?.store_selection_required ?? false);
 const [name,setName]=useState(entry?.name ?? "");
 const [token,setToken]=useState(u?.user_token ?? "");
 const [admin,setAdmin]=useState(u?.isAdmin ?? false);
 const [position,setPosition]=useState<number | null>(u?.position ?? null);
 const selectedPosition=positions.find(p=>p.id===position);
 const [blocked,setBlocked]=useState(localDate(u?.login_blocked_until));
 // «АРМ УФ»: the owner (franchise) the user manages — chosen from the franchise owners of the stores directory.
 const [owner,setOwner]=useState<number | null>(u?.owner_id ?? null);
 const [owners,setOwners]=useState<StoreOwner[] | null>(null);
 useEffect(()=>{
  if(kind!=="users")return;
  let active=true;
  loadOwners().then(v=>{if(active)setOwners(v);},()=>{if(active)setOwners([]);});
  return ()=>{active=false;};
 },[kind]);
 const [selected,setSelected]=useState<number[]>((entry as Position | undefined)?.roles?.map(r=>r.id) ?? []);
 const [password,setPassword]=useState("");
 const role=entry as Role | undefined;
 const [roleName,setRoleName]=useState(role?.title ?? "");
 const [positionTitle,setPositionTitle]=useState((entry as Position | undefined)?.title ?? "");
 const [description,setDescription]=useState(role?.description ?? "");
 const [apps,setApps]=useState<string[]>(role?.apps ?? []);
 const [passwordOpen,setPasswordOpen]=useState(false);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const adminPosition=positions.find(p=>p.name==="admin");
 function changeAdmin(value:boolean){
  if(value && !adminPosition){setError("Сначала создайте должность с кодом admin");return;}
  setAdmin(value);setPosition(value ? adminPosition!.id : position===adminPosition?.id ? null : position);
 }
 async function save(e:FormEvent){
  e.preventDefault();const close=shouldCloseAfterSave(e);setBusy(true);setError("");
  try{
   if(kind==="roles") {
    if(!ROLE_CODE.test(name.trim()))throw new Error("Код роли: латинские буквы, цифры и дефис, с буквы, от 2 до 50 символов");
    if(roles.some(role=>role.name===name.trim() && role.id!==entry?.id))throw new Error("Роль с таким кодом уже существует");
   }
   const adminRole=roles.find(r=>r.name==="admin");
   const roleIDs=adminRole && selected.includes(adminRole.id) ? [adminRole.id] : selected;
   if(kind==="users" && !entry && !password)throw new Error("Установите ПИН-код нового пользователя");
   const body=kind==="roles" ? {name:name.trim(),title:roleName,description,apps:ROLE_APPS.filter(a=>apps.includes(a))} : kind==="positions" ? {name:name.trim(),title:positionTitle.trim(),role_ids:roleIDs,seller_selection_available:sellerAvailable,store_selection_available:storeAvailable,store_selection_required:storeRequired} : {name,user_token:token,is_admin:admin,position,login_blocked_until:blocked ? new Date(blocked).toISOString() : null,owner_id:owner,...(password ? {password} : {})};
   const saved=await request<Entry>(`${kind}${entry ? `/${entry.id}` : ""}`,entry ? "PUT" : "POST",body);
   setEntry(saved);setPassword("");onSaved(close);
  }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 const title = entry ? `${kind==="users" ? entry.name : titleOf(entry)} (ID: ${entry.id})` : "Новый";
 return <><Dialog closeDisabled={busy} ariaLabel={title} actions={<SaveActions form={formID} busy={busy} />} className="admin-dialog" onClose={()=>{if(!busy)onClose();}}><form id={formID} onSubmit={save}><fieldset disabled={busy}>
 {kind==="roles" ? <>
  <label>Название<input maxLength={100} value={roleName} onChange={e=>setRoleName(e.target.value)} placeholder="Например, Территориальный управляющий" /></label>
  <label>Код<input required maxLength={50} list={`${formID}-codes`} autoComplete="off" spellCheck={false} value={name} onChange={e=>setName(e.target.value)} placeholder="latin-code" /><small>Код, по которому роль знают сайт и RMS: {ROLE_NAMES.join(", ")} — работают как раньше; новая роль — свой код.</small></label>
  <datalist id={`${formID}-codes`}>{ROLE_NAMES.filter(value=>!roles.some(r=>r.name===value && r.id!==entry?.id)).map(value=><option key={value} value={value} />)}</datalist>
  <label>Описание<textarea maxLength={500} rows={2} value={description} onChange={e=>setDescription(e.target.value)} /></label>
  <div className="role-apps"><p>Доступ к приложениям</p>
   {name.trim()==="admin" ? <p className="role-apps-note">Роль admin даёт права администратора: все приложения и Администрирование.</p> : <>
    {ROLE_APPS.map(app=><label key={app}><input type="checkbox" checked={apps.includes(app)} onChange={e=>setApps(e.target.checked ? [...apps,app] : apps.filter(a=>a!==app))} /><OfficeAppIcon app={app} />{ROLE_APP_NAMES[app]}{app===STORE_APP && <small>интернет-заказы, товары, документы, приёмка и распределение</small>}</label>)}
    <p className="role-apps-note">Приложение откроется целиком у всех, чья должность включает эту роль. Администрирование — только для администраторов (флажок «Админ» у пользователя).</p>
   </>}
  </div>
 </> : kind==="positions" ? <>
  <label>Название<input maxLength={100} value={positionTitle} onChange={e=>setPositionTitle(e.target.value)} placeholder="Например, Продавец" /></label>
  <label>Код<input required maxLength={255} autoComplete="off" spellCheck={false} value={name} onChange={e=>setName(e.target.value)} /><small>Код должности: по коду admin RMS узнаёт должность администратора, поэтому коды существующих должностей лучше не менять.</small></label>
 </> : <label>Имя<input required maxLength={255} value={name} onChange={e=>setName(e.target.value)} /></label>}
 {kind==="positions" && <><label><input type="checkbox" checked={sellerAvailable} onChange={e=>setSellerAvailable(e.target.checked)} />Доступен выбор продавца</label><label><input type="checkbox" checked={storeAvailable} onChange={e=>{setStoreAvailable(e.target.checked);if(!e.target.checked)setStoreRequired(false);}} />Доступен выбор магазина</label><label><input type="checkbox" checked={storeRequired} onChange={e=>{setStoreRequired(e.target.checked);if(e.target.checked)setStoreAvailable(true);}} />Выбор магазина обязателен</label></>}
 {kind==="positions" && <div><p>Роли</p>{roles.map(r=><label key={r.id}><input type="checkbox" checked={selected.includes(r.id)} onChange={e=>setSelected(e.target.checked ? r.name==="admin" ? [r.id] : [...selected.filter(id=>roles.find(v=>v.id===id)?.name!=="admin"),r.id] : selected.filter(id=>id!==r.id))} />{roleLabel(r)}<RoleApps role={r} short /></label>)}</div>}
 {kind==="users" && <><label>Токен<input required maxLength={255} autoComplete="off" value={token} onChange={e=>setToken(e.target.value)} /></label><label><input type="checkbox" checked={admin} onChange={e=>changeAdmin(e.target.checked)} />Админ</label><label>Должность<select value={position ?? ""} onChange={e=>{const id=e.target.value ? Number(e.target.value) : null;setPosition(id);setAdmin(positions.find(p=>p.id===id)?.name==="admin");}}><option value="">Не назначена</option>{positions.map(p=><option key={p.id} value={p.id}>{titleOf(p)}</option>)}</select></label><p>Роли: {positions.find(p=>p.id===position)?.roles.map(r=>roleLabel(roles.find(v=>v.id===r.id) ?? r)).join(", ") || "—"}</p><label><input type="checkbox" checked={selectedPosition?.seller_selection_available ?? false} disabled />Доступен выбор продавца</label><label><input type="checkbox" checked={selectedPosition?.store_selection_available ?? false} disabled />Доступен выбор магазина</label><label><input type="checkbox" checked={selectedPosition?.store_selection_required ?? false} disabled />Выбор магазина обязателен</label>{!HIDDEN_APPS.includes("franchise") && <label>Владелец (франшиза)<select value={owner ?? ""} disabled={owners===null} onChange={e=>setOwner(e.target.value ? Number(e.target.value) : null)}><option value="">{owners===null ? "Загрузка…" : "Не назначен"}</option>{(owners ?? []).filter(o=>o.franchise || o.id===owner).map(o=><option key={o.id} value={o.id}>{o.name}{o.franchise ? "" : " (не франшиза)"}</option>)}</select><small>Чьи магазины пользователь видит в «АРМ УФ» — доступ к приложению даёт роль должности. Владельцев ведут в «Магазины» → «Владельцы».</small></label>}<label>Заблокирован до<input type="datetime-local" value={blocked} onChange={e=>setBlocked(e.target.value)} /></label><button type="button" onClick={()=>setPasswordOpen(true)}>Установить ПИН-код</button>{password && <p>Новый ПИН-код будет установлен при сохранении.</p>}</>}
 {error && <p role="alert" className="admin-error">{error}</p>}</fieldset></form></Dialog>
 {passwordOpen && <PasswordDialog onClose={()=>setPasswordOpen(false)} onSet={value=>{setPassword(value);setPasswordOpen(false);}} />}</>;
}
// The PIN of a user: 5 digits, the login screen of the store takes nothing else (RMS checks it too).
const PIN_LENGTH = 5;
const pinError = (pin: string, repeat: string) => !new RegExp(`^\\d{${PIN_LENGTH}}$`).test(pin) ? `ПИН-код — ${PIN_LENGTH} цифр` : pin !== repeat ? "ПИН-коды не совпадают" : "";
function PasswordDialog({onClose,onSet}:{onClose:()=>void;onSet:(value:string)=>void}){
 const formID=useId();
 const [password,setPassword]=useState("");const [repeat,setRepeat]=useState("");const [error,setError]=useState("");
 return <Dialog actions={<button type="submit" form={formID}>Применить</button>} ariaLabel="Установить ПИН-код" className="admin-dialog" onClose={onClose}><form id={formID} onSubmit={e=>{e.preventDefault();const problem=pinError(password,repeat);if(problem){setError(problem);return;}onSet(password);}}><label>Новый ПИН-код<input type="password" inputMode="numeric" autoComplete="new-password" required minLength={PIN_LENGTH} maxLength={PIN_LENGTH} pattern={`[0-9]{${PIN_LENGTH}}`} title={`${PIN_LENGTH} цифр`} value={password} onChange={e=>setPassword(e.target.value.replace(/\D/g,"").slice(0,PIN_LENGTH))} /></label><label>Повторите ПИН-код<input type="password" inputMode="numeric" autoComplete="new-password" required maxLength={PIN_LENGTH} value={repeat} onChange={e=>setRepeat(e.target.value.replace(/\D/g,"").slice(0,PIN_LENGTH))} /></label>{error && <p role="alert" className="admin-error">{error}</p>}</form></Dialog>;
}
// The link opens the service with the user's token; the PIN is still entered on the login screen.
export function loginLink(origin: string, token: string) { return `${origin}/?${new URLSearchParams({ user_token: token })}`; }
function LoginLinkDialog({user,onClose}:{user:User;onClose:()=>void}) {
 const value = loginLink(window.location.origin, user.user_token);
 const [copied,setCopied] = useState("");
 async function copy(input: HTMLInputElement | null) {
  try { await navigator.clipboard.writeText(value); setCopied("Ссылка скопирована"); }
  catch { input?.select(); setCopied("Выделите ссылку и скопируйте её вручную"); }
 }
 const field = useRef<HTMLInputElement>(null);
 return <Dialog title={<>Ссылка для входа: {user.name}</>} ariaLabel="Ссылка для входа" className="admin-dialog" onClose={onClose}>
  <p>По ссылке откроется вход под токеном пользователя «{user.user_token}». ПИН-код всё равно нужно ввести.</p>
  <label>Ссылка<input readOnly value={value} ref={field} onFocus={e=>e.currentTarget.select()} /></label>
  {copied && <p role="status">{copied}</p>}
  <div className="admin-actions"><button type="button" className="primary" onClick={()=>void copy(field.current)}>Скопировать</button><button type="button" onClick={onClose}>Закрыть</button></div>
 </Dialog>;
}
