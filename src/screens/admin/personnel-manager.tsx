"use client";
import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { authenticatedFetch } from "@/shared/api/auth";
import { HIDDEN_APPS, OFFICE_APP_NAMES, OFFICE_APPS, PICKING_APP, PICKING_APP_NAME, STORE_APP, TECHNICIAN_APP, TECHNICIAN_APP_NAME, type OfficeApp } from "@/shared/lib/permissions";
import { AdminDialog as Dialog, RefreshButton, SaveActions, shouldCloseAfterSave } from "./admin-controls";
import { OfficeAppIcon } from "./manager-shell";
import { loadOwners } from "@/entities/store-directory/api";
import type { StoreOwner } from "@/entities/store-directory/model";
import { credentialsText, loginLink, newPin, newToken } from "./user-credentials";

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
// (but the hidden ones), «Сборка хозтоваров» — the page of the pickers of the warehouse.
type RoleApp = typeof STORE_APP | OfficeApp | typeof PICKING_APP | typeof TECHNICIAN_APP;
const ROLE_APPS: readonly RoleApp[] = [STORE_APP, ...OFFICE_APPS.filter(a => !HIDDEN_APPS.includes(a)), PICKING_APP, TECHNICIAN_APP];
const ROLE_APP_NAMES: Record<RoleApp, string> = { [STORE_APP]: "Магазин", ...OFFICE_APP_NAMES, [PICKING_APP]: PICKING_APP_NAME, [TECHNICIAN_APP]: TECHNICIAN_APP_NAME };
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
 // Users filters: by the position and by the franchise owner ("" — all, "none" — not set).
 const [positionFilter,setPositionFilter] = useState("");
 const [ownerFilter,setOwnerFilter] = useState("");
 const [owners,setOwners] = useState<StoreOwner[]>([]);
 useEffect(()=>{ if(kind!=="users")return; let active=true; loadOwners().then(v=>{if(active)setOwners(v);},()=>{}); return ()=>{active=false;}; },[kind,version]);
 // The PINs loaded (null — unknown) and the ones shown; a regeneration asked (of the token or of the PIN) and its result
 // to hand over.
 const [pins,setPins] = useState<Record<number, string | null>>({});
 const [shown,setShown] = useState<number[]>([]);
 const [regen,setRegen] = useState<{ user: User; what: Regen } | null>(null);
 const [issued,setIssued] = useState<{ user: User; what: Regen; token: string; pin: string | null; copied: string } | null>(null);
 const [notice,setNotice] = useState("");
 useEffect(()=>{ if(!notice)return; const t=setTimeout(()=>setNotice(""),3000); return ()=>clearTimeout(t); },[notice]);
 async function pinOf(u: User) {
  if (u.id in pins) return pins[u.id];
  const pin = (await request<{ pin: string }>(`users/${u.id}/pin`)).pin || null;
  setPins(p => ({ ...p, [u.id]: pin }));
  return pin;
 }
 async function togglePin(u: User) {
  if (shown.includes(u.id)) { setShown(v => v.filter(x => x !== u.id)); return; }
  setError("");
  try { await pinOf(u); setShown(v => [...v, u.id]); } catch (e) { setError((e as Error).message); }
 }
 async function copyCredentials(u: User) {
  setError("");
  try {
   const pin = await pinOf(u);
   await navigator.clipboard.writeText(credentialsText(window.location.origin, u.user_token, pin));
   setNotice(pin ? `Ссылка и ПИН «${u.name}» скопированы` : `Скопирована только ссылка: ПИН «${u.name}» неизвестен — перегенерируйте или задайте новый`);
  } catch (e) { setError((e as Error).message || "Не удалось скопировать"); }
 }
 // A new token or a new PIN; RMS returns both as they are now (the PIN "" — unknown), copied to send to the user.
 async function regenerate() {
  if (!regen) return; const { user, what } = regen; setBusy(true); setError("");
  try {
   const v = await request<{ user_token: string; pin: string }>(`users/${user.id}/credentials`, "POST", { [what]: true });
   const pin = v.pin || null;
   setUsers(list => list.map(x => x.id === user.id ? { ...x, user_token: v.user_token } : x));
   setPins(p => ({ ...p, [user.id]: pin }));
   let copied = "Скопируйте и отправьте пользователю";
   try { await navigator.clipboard.writeText(credentialsText(window.location.origin, v.user_token, pin)); copied = pin ? "Ссылка и ПИН уже в буфере обмена" : "Ссылка уже в буфере обмена (ПИН неизвестен — его можно перегенерировать)"; } catch { /* the dialog has the button */ }
   setIssued({ user, what, token: v.user_token, pin, copied }); setRegen(null);
  } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
 }
 const reload = useCallback(() => {setLoading(true);setVersion(v=>v+1);},[]);
 useEffect(()=>{
  let active=true;
  Promise.all([list<Role>("roles"),list<Position>("positions"),list<User>("users")]).then(([r,p,u])=>{if(active){setRoles(r);setPositions(p);setUsers(u);setError("");}}).catch(e=>{if(active)setError(e.message);}).finally(()=>{if(active)setLoading(false);});
  return ()=>{active=false;};
 },[version]);
 // The users found by the name.
 const q = query.trim().toLocaleLowerCase("ru");
 const matches = (filter: string, value: number | null | undefined) => !filter || (filter==="none" ? value==null : value===Number(filter));
 const filtered = q || positionFilter || ownerFilter;
 const entries: Entry[] = kind==="roles" ? roles : kind==="positions" ? positions : filtered ? users.filter(u=>(!q || u.name.toLocaleLowerCase("ru").includes(q)) && matches(positionFilter,u.position) && matches(ownerFilter,u.owner_id)) : users;
 const ownerName = (id: number | null | undefined) => id==null ? "" : owners.find(o=>o.id===id)?.name ?? `Владелец #${id}`;
 // Owners to filter by: the franchise ones and any other a user is bound to.
 const ownerOptions = owners.filter(o=>o.franchise || users.some(u=>u.owner_id===o.id));
 async function edit(entry:Entry) {
  setBusy(true); setError("");
  try {setEditor({kind,entry:await request<Entry>(`${kind}/${entry.id}`)});} catch(e){setError((e as Error).message);} finally{setBusy(false);}
 }
 async function remove() {
  if(!removing)return; setBusy(true); setError("");
  try{await request(`${kind}/${removing.id}`,"DELETE");setRemoving(null);reload();}catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 return <div className="admin-panel"><header className="admin-section-header"><h2 className="admin-section-title">{labels[kind]}</h2><div className="admin-actions"><button className="primary" disabled={loading || busy} onClick={()=>setEditor({kind})}>Создать</button><RefreshButton disabled={loading} onClick={reload} /></div></header>
 
 {kind==="users" && <div className="personnel-search"><input type="search" aria-label="Поиск пользователя по имени" placeholder="Поиск по имени" value={query} onChange={e=>setQuery(e.target.value)} /><select aria-label="Фильтр по должности" value={positionFilter} onChange={e=>setPositionFilter(e.target.value)}><option value="">Все должности</option>{positions.map(p=><option key={p.id} value={p.id}>{titleOf(p)}</option>)}<option value="none">Без должности</option></select>{!HIDDEN_APPS.includes("franchise") && <select aria-label="Фильтр по владельцу франшизы" value={ownerFilter} onChange={e=>setOwnerFilter(e.target.value)}><option value="">Все владельцы</option>{ownerOptions.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}<option value="none">Без франшизы</option></select>}{filtered && <><span>Найдено: {entries.length} из {users.length}</span><button type="button" className="personnel-reset" onClick={()=>{setQuery("");setPositionFilter("");setOwnerFilter("");}}>Сбросить</button></>}</div>}
 {error && <p role="alert" className="admin-error">{error}</p>}
 {loading ? <p role="status">Загрузка…</p> : <div className="files-table-wrap admin-scroll-table" role="region" aria-label={`Список: ${labels[kind]}`} tabIndex={0}><table className={`files-table personnel-table ${kind === "users" ? "personnel-users" : kind === "roles" ? "personnel-roles" : ""}`}><thead><tr><th>Идентификатор</th><th>{kind==="users" ? "Имя" : "Название"}</th>{kind==="roles" && <><th>Код</th><th>Приложения</th><th>В должностях</th></>}{kind==="positions" && <><th>Код</th><th>Роли</th><th>Доступен выбор продавца</th><th>Доступен выбор магазина</th><th>Выбор магазина обязателен</th></>}{kind==="users" && <><th>Токен</th><th>ПИН</th><th>Админ</th><th>Должность</th></>}<th>Действия</th></tr></thead><tbody>{entries.map(entry=><tr key={entry.id}><td>{entry.id}</td><td><button type="button" className="personnel-name-link" disabled={busy} onClick={()=>void edit(entry)}>{kind==="users" ? entry.name : titleOf(entry)}</button>{kind==="users" && <UserBadges user={entry as User} owner={ownerName((entry as User).owner_id)} />}</td>{kind==="roles" && <><td><code>{entry.name}</code></td><td><RoleApps role={entry as Role} /></td><td>{positions.filter(p=>p.roles.some(r=>r.id===entry.id)).map(titleOf).join(", ") || "—"}</td></>}{kind==="positions" && <><td><code>{entry.name}</code></td><td>{(entry as Position).roles.map(r=>roles.find(v=>v.id===r.id)?.title || r.name).join(", ")}</td><td><input type="checkbox" aria-label="Доступен выбор продавца" checked={(entry as Position).seller_selection_available} disabled /></td><td><input type="checkbox" aria-label="Доступен выбор магазина" checked={(entry as Position).store_selection_available} disabled /></td><td><input type="checkbox" aria-label="Выбор магазина обязателен" checked={(entry as Position).store_selection_required} disabled /></td></>}{kind==="users" && <><td className="personnel-token">{(entry as User).user_token}</td><td className="personnel-pin"><span className="num">{shown.includes(entry.id) ? pins[entry.id] ?? <span className="muted" title="ПИН задан раньше, чем RMS стала его хранить — перегенерируйте или задайте новый">неизвестен</span> : "•••••"}</span><button type="button" className="row-action" aria-label={`${shown.includes(entry.id) ? "Скрыть" : "Показать"} ПИН: ${entry.name}`} title={shown.includes(entry.id) ? "Скрыть ПИН" : "Показать ПИН"} disabled={busy} onClick={()=>void togglePin(entry as User)}>{shown.includes(entry.id) ? eyeOff : eye}</button></td><td><input type="checkbox" aria-label={`Админ: ${entry.name}`} checked={(entry as User).isAdmin} disabled /></td><td>{(entry as User).position_name ?? "—"}</td></>}<td><div className="admin-actions">{kind==="users" && <><button className="row-action" aria-label={`Скопировать ссылку и ПИН: ${entry.name}`} title="Скопировать ссылку и ПИН" disabled={busy} onClick={()=>void copyCredentials(entry as User)}>{copyIcon}</button><button className="row-action" aria-label={`Новый токен: ${entry.name}`} title="Перегенерировать токен (ссылку входа)" disabled={busy} onClick={()=>{setError("");setRegen({ user: entry as User, what: "token" });}}>{tokenIcon}</button><button className="row-action" aria-label={`Новый ПИН: ${entry.name}`} title="Перегенерировать ПИН" disabled={busy} onClick={()=>{setError("");setRegen({ user: entry as User, what: "pin" });}}>{pinIcon}</button></>}{kind==="users" && <button className="row-action" aria-label={`Получить ссылку: ${entry.name}`} title="Получить ссылку" disabled={busy} onClick={()=>setLink(entry as User)}><svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1" /><path d="M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1" /></svg></button>}<button className="row-action" aria-label={`Изменить ${kind==="users" ? entry.name : titleOf(entry)}`} title="Изменить" disabled={busy} onClick={()=>void edit(entry)}><svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m15 5 4 4M4 20l5-1L20 8a2.8 2.8 0 0 0-4-4L5 15z" /></svg></button><button className="row-action danger" aria-label={`Удалить ${kind==="users" ? entry.name : titleOf(entry)}`} title="Удалить" disabled={busy} onClick={()=>{setError("");setRemoving(entry);}}><svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="m6 6 12 12M18 6 6 18" /></svg></button></div></td></tr>)}</tbody></table>{!entries.length && <p>{filtered && kind==="users" ? "Никого не нашли" : "Нет записей"}</p>}</div>}
 {editor && <PersonnelEditor key={`${editor.kind}-${editor.entry?.id ?? "new"}`} {...editor} roles={roles} positions={positions} onClose={()=>setEditor(null)} onSaved={close=>{if(close)setEditor(null);setPins({});setShown([]);reload();}} />}
 {link && <LoginLinkDialog user={link} pinOf={pinOf} onClose={()=>setLink(null)} />}
 {regen && <Dialog actions={<button className="primary" disabled={busy} onClick={()=>void regenerate()}>Перегенерировать</button>} closeDisabled={busy} title={<>{regenTitles[regen.what]}: {regen.user.name}</>} ariaLabel={regenTitles[regen.what]} className="admin-dialog" onClose={()=>{if(!busy)setRegen(null);}}><p>{regen.what === "token" ? "Старая ссылка входа перестанет работать — пользователю нужно будет отправить новую. ПИН-код не изменится." : "Старый ПИН-код перестанет работать — пользователю нужно будет сообщить новый. Ссылка входа не изменится."}</p>{error && <p role="alert" className="admin-error">{error}</p>}</Dialog>}
 {issued && <IssuedDialog {...issued} onClose={()=>setIssued(null)} />}
 {notice && <p role="status" className="personnel-notice">{notice}</p>}
 {removing && <Dialog actions={<button className="danger" disabled={busy} onClick={()=>void remove()}>Удалить</button>} closeDisabled={busy} title={<>Удалить «{kind==="users" ? removing.name : titleOf(removing)}»?</>} ariaLabel="Удаление записи" className="admin-dialog" onClose={()=>{if(!busy)setRemoving(null);}}><p>Удаление необратимо. Если запись используется в базе, RMS запретит удаление.</p>{error && <p role="alert" className="admin-error">{error}</p>}</Dialog>}
 </div>;
}
// Under the user name: the franchise the user belongs to and, when set, until when the login is blocked.
function UserBadges({ user, owner }: { user: User; owner: string }) {
 if (!owner && !user.login_blocked_until) return null;
 const until = user.login_blocked_until ? new Date(user.login_blocked_until) : null;
 return <div className="personnel-badges">{owner && <span className="personnel-owner" title="Франшиза">{owner}</span>}{until && <span className="personnel-blocked" title="Вход заблокирован до этого времени">Заблокирован до {until.toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })}</span>}</div>;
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
   if(kind==="users" && password && !new RegExp(`^\\d{${PIN_LENGTH}}$`).test(password))throw new Error(`ПИН-код — ${PIN_LENGTH} цифр`);
   const body=kind==="roles" ? {name:name.trim(),title:roleName,description,apps:ROLE_APPS.filter(a=>apps.includes(a))} : kind==="positions" ? {name:name.trim(),title:positionTitle.trim(),role_ids:roleIDs,seller_selection_available:sellerAvailable,store_selection_available:storeAvailable,store_selection_required:storeRequired} : {name,user_token:token,is_admin:admin,position,login_blocked_until:blocked ? new Date(blocked).toISOString() : null,owner_id:owner,...(password ? {password} : {})};
   const saved=await request<Entry>(`${kind}${entry ? `/${entry.id}` : ""}`,entry ? "PUT" : "POST",body);
   setEntry(saved);setPassword("");onSaved(close);
  }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 const title = entry ? `${kind==="users" ? entry.name : titleOf(entry)} (ID: ${entry.id})` : "Новый";
 // The form is in two columns (one on a phone): the main fields first, the rarely changed ones below; the buttons stay
 // at the bottom of the dialog.
 const codeLabel = (hint: string, input: ReactNode) => <label>Код{input}<small>{hint}</small></label>;
 return <><Dialog closeDisabled={busy} ariaLabel={title} footer={<SaveActions form={formID} busy={busy} />} className="admin-dialog pe-dialog" onClose={()=>{if(!busy)onClose();}}><form id={formID} onSubmit={save}><fieldset disabled={busy} className="pe-grid">
 {kind==="roles" ? <>
  <label>Название<input maxLength={100} value={roleName} onChange={e=>setRoleName(e.target.value)} placeholder="Например, Территориальный управляющий" /></label>
  {codeLabel(`Код, по которому роль знают сайт и RMS: ${ROLE_NAMES.join(", ")} — работают как раньше; новая роль — свой код.`, <input required maxLength={50} list={`${formID}-codes`} autoComplete="off" spellCheck={false} value={name} onChange={e=>setName(e.target.value)} placeholder="latin-code" />)}
  <datalist id={`${formID}-codes`}>{ROLE_NAMES.filter(value=>!roles.some(r=>r.name===value && r.id!==entry?.id)).map(value=><option key={value} value={value} />)}</datalist>
  <div className="role-apps pe-wide"><p>Доступ к приложениям</p>
   {name.trim()==="admin" ? <p className="role-apps-note">Роль admin даёт права администратора: все приложения и Администрирование.</p> : <>
    <div className="pe-checks">{ROLE_APPS.map(app=><label key={app}><input type="checkbox" checked={apps.includes(app)} onChange={e=>setApps(e.target.checked ? [...apps,app] : apps.filter(a=>a!==app))} /><OfficeAppIcon app={app} /><span className="pe-text">{ROLE_APP_NAMES[app]}</span></label>)}</div>
    <p className="role-apps-note">Приложение откроется целиком у всех, чья должность включает эту роль. Администрирование — только для администраторов (флажок «Админ» у пользователя).</p>
   </>}
  </div>
  <label className="pe-wide">Описание<textarea maxLength={500} rows={2} value={description} onChange={e=>setDescription(e.target.value)} /></label>
 </> : kind==="positions" ? <>
  <label>Название<input maxLength={100} value={positionTitle} onChange={e=>setPositionTitle(e.target.value)} placeholder="Например, Продавец" /></label>
  {codeLabel("Код должности: по коду admin RMS узнаёт должность администратора, поэтому коды существующих должностей лучше не менять.", <input required maxLength={255} autoComplete="off" spellCheck={false} value={name} onChange={e=>setName(e.target.value)} />)}
  <section className="pe-card pe-wide"><h3>Роли <small>{selected.length ? " · выбрано " + selected.length : ""}</small></h3>
   <div className="pe-tiles">{roles.map(r=><label key={r.id} className="pe-tile"><input type="checkbox" checked={selected.includes(r.id)} onChange={e=>setSelected(e.target.checked ? r.name==="admin" ? [r.id] : [...selected.filter(id=>roles.find(v=>v.id===id)?.name!=="admin"),r.id] : selected.filter(id=>id!==r.id))} /><span className="pe-text"><b>{titleOf(r)}</b><RoleApps role={r} short /></span></label>)}</div>
   <p className="pe-hint">Роль admin даёт все приложения и Администрирование — с ней другие роли не нужны.</p>
  </section>
  <section className="pe-card pe-wide"><h3>Магазин и продавец</h3>
   <div className="pe-tiles pe-tiles3">
    <label className="pe-tile"><input type="checkbox" checked={sellerAvailable} onChange={e=>setSellerAvailable(e.target.checked)} /><span className="pe-text"><b>Выбор продавца</b><small>доступен</small></span></label>
    <label className="pe-tile"><input type="checkbox" checked={storeAvailable} onChange={e=>{setStoreAvailable(e.target.checked);if(!e.target.checked)setStoreRequired(false);}} /><span className="pe-text"><b>Выбор магазина</b><small>доступен</small></span></label>
    <label className="pe-tile"><input type="checkbox" checked={storeRequired} onChange={e=>{setStoreRequired(e.target.checked);if(e.target.checked)setStoreAvailable(true);}} /><span className="pe-text"><b>Выбор магазина</b><small>обязателен</small></span></label>
   </div>
  </section>
 </> : <>
  <label className="pe-wide">Имя<input required maxLength={255} value={name} onChange={e=>setName(e.target.value)} /></label>
  <section className="pe-card pe-wide"><h3>Вход</h3><div className="pe-cols">
   <label>Токен<span className="personnel-gen"><input required maxLength={255} autoComplete="off" value={token} onChange={e=>setToken(e.target.value)} /><button type="button" onClick={()=>setToken(newToken())}>Сгенерировать</button></span></label>
   <PinField userID={u?.id} value={password} onChange={setPassword} />
  </div></section>
  <section className="pe-card pe-wide"><h3>Доступ</h3><div className="pe-cols">
   <label>Должность<select value={position ?? ""} onChange={e=>{const id=e.target.value ? Number(e.target.value) : null;setPosition(id);setAdmin(positions.find(p=>p.id===id)?.name==="admin");}}><option value="">Не назначена</option>{positions.map(p=><option key={p.id} value={p.id}>{titleOf(p)}</option>)}</select></label>
   {!HIDDEN_APPS.includes("franchise") && <label>Франшиза<select value={owner ?? ""} disabled={owners===null} onChange={e=>setOwner(e.target.value ? Number(e.target.value) : null)}><option value="">{owners===null ? "Загрузка…" : "Не назначен"}</option>{(owners ?? []).filter(o=>o.franchise || o.id===owner).map(o=><option key={o.id} value={o.id}>{o.name}{o.franchise ? "" : " (не франшиза)"}</option>)}</select><small title="Владельцев ведут в «Магазины» → «Владельцы»">Чьи магазины пользователь видит в «АРМ УФ»</small></label>}
   <div className="pe-wide pe-position" title="Из должности: меняются в карточке должности">
    {selectedPosition ? <>
     <span className="pe-roles">{selectedPosition.roles.length ? selectedPosition.roles.map(r=>{const role=roles.find(v=>v.id===r.id) ?? r;return <span key={r.id} className="pe-role">{titleOf(role)}<RoleApps role={role} short /></span>;}) : <span className="pe-muted">у должности нет ролей</span>}</span>
     <span className="pe-pills">{([["Выбор продавца", selectedPosition.seller_selection_available], ["Выбор магазина", selectedPosition.store_selection_available], ["Магазин обязателен", selectedPosition.store_selection_required]] as const).map(([l, on])=><span key={l} className={"pe-pill" + (on ? " on" : "")}>{on ? "✓" : "✕"} {l}</span>)}</span>
    </> : <span className="pe-muted">Без должности у пользователя нет ролей и приложений.</span>}
   </div>
   <label className="pe-check pe-admin"><input type="checkbox" checked={admin} onChange={e=>changeAdmin(e.target.checked)} /><span className="pe-text"><b>Администратор</b><small>все приложения и Администрирование (должность admin)</small></span></label>
   <label>Заблокирован до<input type="datetime-local" value={blocked} onChange={e=>setBlocked(e.target.value)} /></label>
  </div></section>
 </>}
 {error && <p role="alert" className="admin-error pe-wide">{error}</p>}</fieldset></form></Dialog>
 </>;
}
const svg = { "aria-hidden": true, width: 17, height: 17, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
const eye = <svg {...svg}><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>;
const eyeOff = <svg {...svg}><path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6A17 17 0 0 0 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2" /></svg>;
const copyIcon = <svg {...svg}><rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" /></svg>;
const tokenIcon = <svg {...svg}><circle cx="7.5" cy="15.5" r="4.5" /><path d="M10.7 12.3 20 3M16 7l3 3M14 9l2 2" /></svg>;
const pinIcon = <svg {...svg}><rect x="2" y="6" width="20" height="12" rx="2" /><path d="M7 10v4M5.3 11l3.4 2M5.3 13l3.4-2M12 10v4M10.3 11l3.4 2M10.3 13l3.4-2M17 10v4M15.3 11l3.4 2M15.3 13l3.4-2" /></svg>;
// What is regenerated: the token (the login link) or the PIN.
type Regen = "token" | "pin";
const regenTitles: Record<Regen, string> = { token: "Новый токен", pin: "Новый ПИН" };

// The PIN of a user: 5 digits (the login screen of the store takes nothing else; RMS checks it too), typed once and
// seen by the eye, or generated. For a user saved before — empty keeps the PIN; the eye shows the current one.
const PIN_LENGTH = 5;
function PinField({ userID, value, onChange }: { userID?: number; value: string; onChange: (v: string) => void }) {
 const [visible, setVisible] = useState(false);
 const [current, setCurrent] = useState<string | null | undefined>(undefined);
 const [error, setError] = useState("");
 async function showCurrent() {
  if (current !== undefined || !userID) return;
  try { setCurrent((await request<{ pin: string }>(`users/${userID}/pin`)).pin || null); } catch (e) { setError((e as Error).message); }
 }
 return <div className="personnel-pin-field">
  <label>{userID ? "Новый ПИН-код" : "ПИН-код"}<span className="personnel-gen">
   <input type={visible ? "text" : "password"} inputMode="numeric" autoComplete="new-password" required={!userID} minLength={PIN_LENGTH} maxLength={PIN_LENGTH} pattern={`[0-9]{${PIN_LENGTH}}`} title={`${PIN_LENGTH} цифр`} placeholder={userID ? "не менять" : `${PIN_LENGTH} цифр`} value={value} onChange={e => onChange(e.target.value.replace(/\D/g, "").slice(0, PIN_LENGTH))} />
   <button type="button" className="row-action" aria-label={visible ? "Скрыть ПИН" : "Показать ПИН"} title={visible ? "Скрыть" : "Показать"} onClick={() => { setVisible(v => !v); void showCurrent(); }}>{visible ? eyeOff : eye}</button>
   <button type="button" onClick={() => { onChange(newPin()); setVisible(true); void showCurrent(); }}>Сгенерировать</button>
  </span></label>
  {userID && visible && <small>Текущий ПИН: {current === undefined ? "…" : current ?? "неизвестен (задан раньше, чем RMS стала его хранить)"}</small>}
  {value && <small>Новый ПИН-код будет установлен при сохранении.</small>}
  {error && <small className="admin-error">{error}</small>}
 </div>;
}

// A new token or PIN just issued: the link with the PIN shown once more to copy and send to the user.
function IssuedDialog({ user, what, token, pin, copied, onClose }: { user: User; what: Regen; token: string; pin: string | null; copied: string; onClose: () => void }) {
 const text = credentialsText(window.location.origin, token, pin);
 const [status, setStatus] = useState(copied);
 async function copy() { try { await navigator.clipboard.writeText(text); setStatus("Скопировано"); } catch { setStatus("Выделите текст и скопируйте его вручную"); } }
 return <Dialog title={<>{regenTitles[what]}: {user.name}</>} ariaLabel={regenTitles[what]} className="admin-dialog" onClose={onClose}>
  <label>Для пользователя<textarea readOnly rows={2} value={text} onFocus={e => e.currentTarget.select()} /></label>
  {status && <p role="status">{status}</p>}
  <div className="admin-actions"><button type="button" className="primary" onClick={() => void copy()}>Скопировать</button><button type="button" onClick={onClose}>Закрыть</button></div>
 </Dialog>;
}

function LoginLinkDialog({user,pinOf,onClose}:{user:User;pinOf:(u:User)=>Promise<string | null>;onClose:()=>void}) {
 const value = loginLink(window.location.origin, user.user_token);
 const [copied,setCopied] = useState("");
 async function copy(input: HTMLInputElement | null, withPin: boolean) {
  try {
   const pin = withPin ? await pinOf(user) : null;
   await navigator.clipboard.writeText(withPin ? credentialsText(window.location.origin, user.user_token, pin) : value);
   setCopied(!withPin ? "Ссылка скопирована" : pin ? "Ссылка и ПИН скопированы" : "Скопирована только ссылка: ПИН неизвестен");
  }
  catch { input?.select(); setCopied("Выделите ссылку и скопируйте её вручную"); }
 }
 const field = useRef<HTMLInputElement>(null);
 return <Dialog title={<>Ссылка для входа: {user.name}</>} ariaLabel="Ссылка для входа" className="admin-dialog" onClose={onClose}>
  <p>По ссылке откроется вход под токеном пользователя «{user.user_token}». ПИН-код всё равно нужно ввести.</p>
  <label>Ссылка<input readOnly value={value} ref={field} onFocus={e=>e.currentTarget.select()} /></label>
  {copied && <p role="status">{copied}</p>}
  <div className="admin-actions"><button type="button" className="primary" onClick={()=>void copy(field.current, true)}>Скопировать ссылку и ПИН</button><button type="button" onClick={()=>void copy(field.current, false)}>Только ссылку</button><button type="button" onClick={onClose}>Закрыть</button></div>
 </Dialog>;
}
