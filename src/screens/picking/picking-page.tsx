"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { clearStoredCurrentSeller, normalizeSellerBarcode, setStoredCurrentSeller, useCurrentSeller } from "@/entities/seller";
import { findPicker, findPicking, loadPicking, markPicking, shipPicking, undoPicking } from "@/entities/supply/api";
import {
 byCategory, byDue, deliverText, findRequests, kindNames, leaving, needOf, numberOf, numberQuery, pastDue, pickRows, positions, refusal, S, shortDay, withMark,
 type SupplyRequest, type SupplyRow, type SupplyView,
} from "@/entities/supply/model";
import { SupplyGlyph, SupplyIconView, SupplyThumb } from "@/entities/supply/ui";
import { StoreSelector } from "@/features/store-selector";
import { logout } from "@/shared/api/auth";
import { canPick, needsBadge } from "@/shared/lib/permissions";
import { useOpened } from "@/shared/lib/use-opened";
import { useSignedUser } from "@/shared/lib/use-signed-user";
import { useTheme } from "@/shared/lib/use-theme";
import { Dialog } from "@/shared/ui/dialog";
import "@/entities/supply/supply.css";
import "./picking.css";

const REFRESH_MS = 30_000;
// A scanner types faster than a person: the digits of its code come closer than this.
const SCAN_GAP_MS = 80;
const CODE = /^\d{8}$/;

// The device leaves the user of the warehouse: the picker goes out too.
const signOut = () => { clearStoredCurrentSeller(); void logout(); };
// The page of the pickers of the warehouse (/picking), out of the office panel. A device signs in once by the link and the
// PIN of the user of the warehouse (the position «Сборщик»), as a store does; then every picker comes in by the badge. The
// pickers and their badges are kept in «Администрирование» → «Исполнители». For
// the roles given «Сборка хозтоваров» and the admins (RMS checks it).
export function PickingPage() {
 useTheme();
 const user = useSignedUser(), seller = useCurrentSeller(), badge = needsBadge(user);
 // The one who came in by the badge is kept as the seller of a store is, under the id of the user.
 const picker = badge && seller && /^[1-9]\d*$/.test(seller.id) ? { id: Number(seller.id), name: seller.name } : null;
 return <div className="sup pk">
  {user && canPick(user) ? badge && !picker ? <Badge onSignOut={signOut} />
   : <Picking name={picker?.name ?? user.name ?? ""} picker={picker?.id ?? 0} onLeave={badge ? clearStoredCurrentSeller : signOut} /> : <main className="pk-in"><span className="pk-logo"><SupplyIconView icon="box" /></span><h1>Сборка заявок</h1>
   <p>{user ? "У вашей должности нет доступа к сборке. Его даёт администратор: должность «Сборщик» или роль с приложением «Сборка хозтоваров»." : "Откройте ссылку склада и введите PIN. Ссылку и PIN выдаёт администратор."}</p>
   {user && <button type="button" className="pk-btn" onClick={signOut}>Выйти</button>}</main>}
  {/* The sign-in by a link with a token and the PIN is the one of the whole site. */}
  <StoreSelector hideTrigger />
 </div>;
}

// The badge of a picker, given in «Исполнители». The picker stays in till «Выйти» or the end of the
// day (23:30).
function Badge({ onSignOut }: { onSignOut: () => void }) {
 const [barcode, setBarcode] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
 const field = useRef<HTMLInputElement>(null);
 // A scan with the cursor out of the field goes into the field.
 useEffect(() => {
  field.current?.focus();
  const key = (e: KeyboardEvent) => { if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey && !(e.target instanceof HTMLInputElement)) field.current?.focus(); };
  window.addEventListener("keydown", key, true);
  return () => window.removeEventListener("keydown", key, true);
 }, []);
 async function find(e: FormEvent) {
  e.preventDefault();
  const code = barcode.trim();
  if (!code || busy) return;
  setBusy(true); setError("");
  let why = "Бейдж не найден. Сборщиков и их бейджи заводит администратор в разделе «Исполнители»";
  try {
   const picker = await findPicker(code);
   if (picker) { setStoredCurrentSeller({ id: String(picker.id), name: picker.name, userId: String(picker.id) }); return; }
  } catch { why = "Не удалось проверить бейдж. Попробуйте ещё раз"; }
  // The next scan replaces the wrong one.
  setBarcode(""); setError(why); setBusy(false); field.current?.focus();
 }
 return <main className="pk-in"><span className="pk-logo"><SupplyIconView icon="box" /></span><h1>Сборка заявок</h1><p>Отсканируйте свой бейдж, чтобы начать сборку.</p>
  <form className="pk-badge" onSubmit={e => void find(e)}><label className="pk-scan"><SupplyGlyph name="qr" /><input ref={field} lang="en" autoCapitalize="none" autoComplete="off" spellCheck={false} readOnly={busy} enterKeyHint="go" placeholder="Штрихкод на бейдже" aria-label="Штрихкод на бейдже" value={barcode} onChange={e => { setBarcode(normalizeSellerBarcode(e.target.value)); setError(""); }} /></label>
   <p role={error ? "alert" : "status"} className={error ? "bad" : ""}>{error || (busy ? "Проверяем бейдж…" : "")}</p>
   <button type="submit" className="pk-btn go" disabled={busy || !barcode.trim()}>Начать</button></form>
  <button type="button" className="pk-off" onClick={onSignOut}>Отключить устройство</button></main>;
}

// name — who gathers, picker — who came in by the badge (0 — the user signed in).
function Picking({ name, picker, onLeave }: { name: string; picker: number; onLeave: () => void }) {
 const [view, setView] = useState<SupplyView | null>(null);
 const [error, setError] = useState("");
 const [query, setQuery] = useState("");
 const [toast, setToast] = useState("");
 const [version, setVersion] = useState(0);
 const [hash, setOpened] = useOpened(), opened = /^\d{1,9}$/.test(hash) ? Number(hash) : 0;
 const open = useCallback((id: number) => setOpened(id ? String(id) : ""), [setOpened]);
 // The changes are sent one after another; while some are under way the answers of the older ones are not shown over the
 // newer marks.
 const chain = useRef<Promise<void>>(Promise.resolve()), pending = useRef(0);
 const reload = useCallback(() => setVersion(v => v + 1), []);
 useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 3200); return () => clearTimeout(t); }, [toast]);
 useEffect(() => {
  let alive = true;
  loadPicking().then(v => { if (alive && !pending.current) { setView(v); setError(""); } }).catch((e: Error) => { if (alive) setError(e.message); });
  return () => { alive = false; };
 }, [version]);
 useEffect(() => {
  const refresh = () => { if (document.visibilityState === "visible" && !pending.current) reload(); };
  const t = setInterval(refresh, REFRESH_MS);
  document.addEventListener("visibilitychange", refresh);
  return () => { clearInterval(t); document.removeEventListener("visibilitychange", refresh); };
 }, [reload]);

 const replace = useCallback((r: SupplyRequest) => setView(v => v && { ...v, requests: v.requests.map(x => x.id === r.id ? r : x) }), []);
 function send(step: () => Promise<SupplyRequest>) {
  pending.current++;
  const next = chain.current.then(async () => {
   try { const r = await step(); if (pending.current === 1) replace(r); return true; }
   catch (e) { setToast((e as Error).message); reload(); return false; }
   finally { pending.current--; }
  });
  chain.current = next.then(() => {});
  return next;
 }
 const current = view?.requests.find(r => r.id === opened);

 // A scan: the request of the queue opens; otherwise the picker is told why not.
 const enterAfter = useRef(0);
 async function scan(code: string) {
  // «Enter» the scanner sends after the digits must not press the button just focused.
  enterAfter.current = Date.now() + 400;
  const id = Number(code);
  setQuery("");
  if (view?.requests.some(r => r.id === id)) { open(id); return; }
  try {
   const { status } = await findPicking(id);
   // Filled by the store a moment ago: the queue does not have it yet.
   const fresh = status === S.submitted || status === S.picking ? await loadPicking() : null;
   if (fresh?.requests.some(r => r.id === id)) { setView(fresh); open(id); } else setToast(refusal(id, status));
  } catch (e) { setToast((e as { status?: number }).status === 404 ? refusal(id, null) : (e as Error).message); }
 }
 const scanned = useRef(scan);
 useEffect(() => { scanned.current = scan; });
 // The scanner works with the cursor anywhere on the page.
 useEffect(() => {
  let digits = "", last = 0;
  const key = (e: KeyboardEvent) => {
   if (e.key === "Enter" && Date.now() < enterAfter.current) { e.preventDefault(); e.stopPropagation(); return; }
   if (e.target instanceof HTMLInputElement || !/^\d$/.test(e.key)) return;
   const now = Date.now();
   digits = now - last < SCAN_GAP_MS ? digits + e.key : e.key; last = now;
   if (digits.length === 8) { const code = digits; digits = ""; void scanned.current(code); }
  };
  window.addEventListener("keydown", key, true);
  return () => window.removeEventListener("keydown", key, true);
 }, []);
 // Escape in a request returns to the list (the window over it closes itself first).
 useEffect(() => {
  if (!current) return;
  const key = (e: KeyboardEvent) => { if (e.key === "Escape") open(0); };
  document.addEventListener("keydown", key);
  return () => document.removeEventListener("keydown", key);
 }, [current, open]);

 if (!view) return <main className="pk-in">{error ? <><p role="alert">{error}</p><button type="button" className="pk-btn" onClick={reload}>Повторить</button></> : <p role="status">Загружаем заявки…</p>}</main>;
 return <>
  {current ? <Order key={current.id} request={current} view={view} say={setToast} onBack={() => open(0)}
    onMark={(item, picked, amount) => { replace(withMark(current, item, picked, amount)); void send(() => markPicking(current.id, item, picked, amount, picker)); }}
    onShip={() => send(() => shipPicking(current.id, picker))} onUndo={() => send(() => undoPicking(current.id, picker))} />
   : <Queue view={view} name={name} onLeave={onLeave} query={query} error={error} onQuery={v => { if (CODE.test(v.trim())) void scan(v.trim()); else setQuery(v); }} onOpen={open} onScan={code => void scan(code)} />}
  {toast && <div className="pk-toast" role="status">{toast}</div>}
 </>;
}

/* ---------- the queue ---------- */
const initials = (name = "") => name.split(/\s+/).filter(Boolean).slice(0, 2).map(v => v[0].toUpperCase()).join("") || "?";
function Queue({ view, name, onLeave, query, error, onQuery, onOpen, onScan }: { view: SupplyView; name: string; onLeave: () => void; query: string; error: string; onQuery: (v: string) => void; onOpen: (id: number) => void; onScan: (code: string) => void }) {
 const field = useRef<HTMLInputElement>(null);
 // The cursor waits for a scan; on a phone it would open the keyboard.
 useEffect(() => { if (window.matchMedia("(pointer:fine)").matches) field.current?.focus({ preventScroll: true }); }, []);
 const list = findRequests(view.requests.toSorted(byDue), query).map(r => { const rows = pickRows(r, view); return { r, total: rows.length, done: rows.filter(v => v.line.picked).length }; });
 const groups = [
  { name: "В работе", list: list.filter(v => v.r.status !== S.shipped && v.done > 0) },
  { name: "Нужно собрать", list: list.filter(v => v.r.status !== S.shipped && !v.done) },
  { name: "Отгружены сегодня", list: list.filter(v => v.r.status === S.shipped) },
 ].filter(g => g.list.length);
 function enter() {
  if (list.length === 1) onOpen(list[0].r.id);
  else if (numberQuery(query).length >= 3) onScan(numberQuery(query));
 }
 return <>
  <header className="pk-head"><span className="pk-logo"><SupplyIconView icon="box" /></span><div className="ttl"><b>Сборка заявок</b><small>Канцелярия и хозтовары</small></div>
   <details className="pk-help"><summary aria-label="Пояснение">?</summary><div><p>Отсканируйте QR на накладной или маркере либо выберите магазин в списке.</p><p>Отмечайте позиции по мере сборки. Если нужного количества нет, нажмите «Не хватает» и укажите, сколько есть.</p><p>Когда всё собрано, нажмите «Собрано, отгрузить» и прикрепите маркер к коробке или пакету. Магазин увидит, что заявка отгружена.</p></div></details>
   <div className="pk-me"><span>{initials(name)}</span><div><b>{name}</b><button type="button" onClick={onLeave}>Выйти</button></div></div></header>
  <main className="pk-main">
   {error && <div className="pk-note c" role="alert">{error}</div>}
   <label className="pk-scan"><SupplyGlyph name="qr" /><input ref={field} autoComplete="off" enterKeyHint="search" placeholder="Сканируйте QR или найдите магазин" aria-label="Сканируйте QR или найдите магазин" value={query} onChange={e => onQuery(e.target.value)} onKeyDown={e => { if (e.key === "Enter") enter(); }} /></label>
   {groups.map(g => <section key={g.name}><h2>{g.name}<span>{g.list.length}</span></h2>{g.list.map(({ r, total, done }) => <button key={r.id} type="button" className="pk-card" onClick={() => onOpen(r.id)}>
    <span className="who"><b>{r.store}</b><small>{numberOf(r)}{r.kind && ` · ${kindNames[r.kind]}`} · {positions(total)}</small></span>
    <span className="how">{r.status === S.shipped ? <i className="g">Отгружена</i> : done > 0 && <i className="w">{done} из {total}</i>}<small className={r.status !== S.shipped && pastDue(r, view.today) ? "bad" : ""}>{r.deliver ? `до ${shortDay(r.deliver)}` : "ближайшая поставка"}</small></span></button>)}</section>)}
   {!groups.length && <p className="pk-empty">{query ? "Ничего не найдено" : "Заявок на сборку нет"}</p>}
  </main>
 </>;
}

/* ---------- a request ---------- */
function Order({ request: r, view, say, onBack, onMark, onShip, onUndo }: {
 request: SupplyRequest; view: SupplyView; say: (text: string) => void; onBack: () => void; onMark: (item: number, picked: boolean, amount: number) => void; onShip: () => Promise<boolean>; onUndo: () => Promise<boolean>;
}) {
 const [lacking, setLacking] = useState<number | null>(null);
 const [blink, setBlink] = useState(0);
 const [busy, setBusy] = useState(false);
 const main = useRef<HTMLElement>(null);
 useEffect(() => { window.scrollTo(0, 0); }, []);
 const rows = pickRows(r, view), done = rows.filter(v => v.line.picked).length, all = rows.length > 0 && done === rows.length, sent = r.status === S.shipped;
 const lessThanNeeded = ({ line }: SupplyRow) => line.picked && leaving(line) < needOf(line);
 const short = rows.filter(lessThanNeeded).length, asked = rows.find(v => v.item.id === lacking);
 async function ship() {
  const left = rows.find(v => !v.line.picked);
  if (left) {
   main.current?.querySelector(`[data-row="${left.item.id}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" });
   setBlink(left.item.id); setTimeout(() => setBlink(0), 1300);
   return;
  }
  if (!rows.some(({ line }) => leaving(line) > 0)) { say("Отгружать нечего: у всех позиций 0"); return; }
  setBusy(true);
  if (await onShip()) window.scrollTo(0, 0);
  setBusy(false);
 }
 async function undo() { setBusy(true); await onUndo(); setBusy(false); }
 return <>
  <header className="pk-head in"><button type="button" className="pk-back" aria-label="К списку заявок" onClick={onBack}><SupplyGlyph name="back" /></button>
   <div className="ttl"><b>{r.store}</b><small>{numberOf(r)}{r.kind && ` · ${kindNames[r.kind]}`} · <span className={!sent && pastDue(r, view.today) ? "bad" : ""}>{deliverText(r)}</span></small></div>
   <span className="pk-count">{done} из {rows.length}</span><i className="bar" style={{ width: `${rows.length ? done / rows.length * 100 : 0}%` }} /></header>
  <main className="pk-main" ref={main}>
   {sent && <div className="pk-done"><SupplyGlyph name="check" /><div><b>Заявка собрана и отгружена</b><span>Прикрепите маркер {numberOf(r)} к коробке или пакету{short > 0 && `. Не хватает: ${positions(short)}`}</span></div></div>}
   {r.comment && <div className="pk-note">{r.comment}</div>}
   {byCategory(rows, view, v => v.item).map(({ category, list }) => <section key={category.id}><h2>{category.name}<span>{list.filter(v => v.line.picked).length} из {list.length}</span></h2>
    {list.map(row => { const { item: i, line: l } = row, need = needOf(l), less = lessThanNeeded(row); return <div key={i.id} data-row={i.id} className={`pk-row${l.picked ? less ? " less" : " ok" : ""}${blink === i.id ? " blink" : ""}`}><SupplyThumb item={i} catalog={view} />
     <button type="button" className="tick" disabled={sent || busy} aria-pressed={l.picked} onClick={() => onMark(i.id, !l.picked, need)}><b>{i.name}</b><span className="qty">{less ? <>{leaving(l)} <i>из {need}</i></> : need} <small>{i.unit}</small></span><span className="box">{l.picked && <SupplyGlyph name={less && !leaving(l) ? "close" : "check"} />}</span></button>
     {!sent && <button type="button" className="lack" aria-label={`${less ? "Исправить" : "Не хватает"}: ${i.name}`} disabled={busy} onClick={() => setLacking(i.id)}>{less ? "Исправить" : "Не хватает"}</button>}</div>; })}</section>)}
   {!rows.length && <p className="pk-empty">Собирать нечего</p>}
  </main>
  <footer className="pk-foot">{sent ? <><button type="button" className="pk-btn" disabled={busy} onClick={() => void undo()}>Исправить</button><button type="button" className="pk-btn go" onClick={onBack}>К списку заявок</button></>
   : <button type="button" className={`pk-btn${all ? " go" : ""}`} disabled={!rows.length || busy} onClick={() => void ship()}>{all ? "Собрано, отгрузить" : `Осталось: ${positions(rows.length - done)}`}</button>}</footer>
  {asked && <Lack key={asked.item.id} row={asked} onClose={() => setLacking(null)} onSave={amount => { onMark(asked.item.id, true, amount); setLacking(null); }} />}
 </>;
}

// How many there are of a position when the needed quantity is not in the warehouse.
function Lack({ row: { item: i, line: l }, onClose, onSave }: { row: SupplyRow; onClose: () => void; onSave: (amount: number) => void }) {
 const need = needOf(l);
 const [text, setText] = useState(String(l.picked && leaving(l) < need ? leaving(l) : Math.max(0, need - 1)));
 const amount = Math.min(need, Number(text) || 0), set = (v: number) => setText(String(Math.min(need, Math.max(0, v))));
 return <Dialog ariaLabel={`Не хватает: ${i.name}`} className="sup pk-sheet" onClose={onClose}>
  <form onSubmit={e => { e.preventDefault(); onSave(amount); }}>
   <header><div><b>{i.name}</b><small>Нужно {need} {i.unit}</small></div><button type="button" className="pk-x" aria-label="Закрыть" onClick={onClose}><SupplyGlyph name="close" /></button></header>
   <div className="have"><span>Сколько есть</span><div><button type="button" aria-label="Меньше" disabled={amount <= 0} onClick={() => set(amount - 1)}>−</button>
    <input data-autofocus inputMode="numeric" aria-label={`Сколько есть, ${i.unit}`} value={text} onFocus={e => e.currentTarget.select()} onChange={e => { const v = e.target.value.replace(/\D/g, "").slice(0, 7); setText(v === "" ? "" : String(Math.min(need, Number(v)))); }} />
    <button type="button" aria-label="Больше" disabled={amount >= need} onClick={() => set(amount + 1)}>+</button></div></div>
   <footer><button type="button" className="pk-btn no" onClick={() => onSave(0)}>Нет совсем</button><button type="submit" className="pk-btn go">Сохранить</button></footer>
  </form>
 </Dialog>;
}
