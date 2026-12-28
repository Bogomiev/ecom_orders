"use client";

import { useEffect, useState, type ReactNode } from "react";
import { deleteExecutor, executorCredentials, loadExecutors, savePicker, saveTechnician } from "@/entities/executor/api";
import { hoursText, lastMonth, maxBadgeLength, periodError, personMatches, sortBy, thisMonth, type ExecutorKind, type Executors, type Period, type Picker, type TechnicianResults } from "@/entities/executor/model";
import { callLink } from "@/entities/equipment-request/model";
import { normalizeSellerBarcode } from "@/entities/seller";
import { shortDay } from "@/entities/temperature/model";
import { Drawer } from "@/screens/equipment/drawer";
import { Help } from "@/screens/equipment/equipment-ui";
import "@/screens/equipment/requests.css";
import { credentialsText } from "./user-credentials";
import "./executors.css";

const kinds: [ExecutorKind, string][] = [["sellers", "Продавцы"], ["pickers", "Сборщики"], ["technicians", "Мастера"]];
const PAGE = 100;
const whole = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });
const storesText = (list: string[]) => list.length > 2 ? `${list.slice(0, 2).join(", ")} и ещё ${list.length - 2}` : list.join(", ") || "—";

// «Исполнители» of the administration: what the sellers, the pickers of the warehouse and the technicians did for a period.
// The sellers come from 1C, the pickers (with their badges) and the technicians (with the phone and the regions) are made and
// changed here: RMS keeps them as users with the positions «Сборщик» and «Мастер».
export function ExecutorsSection() {
 const [kind, setKind] = useState<ExecutorKind>("sellers"), [period, setPeriod] = useState<Period | null>(null), [query, setQuery] = useState("");
 const [data, setData] = useState<Executors | null>(null), [error, setError] = useState(""), [version, setVersion] = useState(0);
 // The picker or the technician opened, 0 — a new one.
 const [opened, setOpened] = useState<number | null>(null);
 const wrong = period ? periodError(period) : "";
 useEffect(() => {
  if (wrong) return;
  let active = true;
  loadExecutors(period).then(v => { if (active) { setData(v); setError(""); } }, (e: Error) => { if (active) setError(e.message); });
  return () => { active = false; };
 }, [period, wrong, version]);
 const shown = period ?? (data ? { from: data.from, to: data.to } : { from: "", to: "" });
 const close = () => setOpened(null), saved = () => setVersion(v => v + 1);
 // The counts and the rows are of the period loaded last: till the new one comes they are dimmed.
 const stale = data !== null && (data.from !== shown.from || data.to !== shown.to) && !error;
 const quick = (label: string, p: Period) => { const on = shown.from === p.from && shown.to === p.to; return <button type="button" className={on ? "on" : ""} aria-pressed={on} onClick={() => setPeriod(p)}>{label}</button>; };
 const pick = (k: ExecutorKind) => { setKind(k); setQuery(""); setOpened(null); };
 return <>
  <div className="eq-head"><div><h1>Исполнители <Help>
   <p><b>Продавцы</b> приходят из 1С: по бейджу и чекам. Здесь те, кто работал в выбранные дни. Смена — день, когда сотрудник работал под своим бейджем в магазине или пробивал чеки. Замеры — сданные журналы температур.</p>
   <p><b>Сборщики</b> — заявки «Хозснабжения», которые сотрудник склада собрал и отгрузил. Сборщика заводят здесь: по бейджу он входит на странице сборки. Устройство склада остаётся подключённым под отдельным пользователем.</p>
   <p><b>Мастера</b> — заявки на ремонт оборудования. «В работе» и «Просрочено» — на сейчас, закрытые и среднее время — за период. Мастера заводят здесь, он получает личную ссылку и ПИН.</p></Help></h1></div><span className="sp" />
   {data && kind !== "sellers" && <button type="button" className="eq-btn pri" onClick={() => setOpened(0)}>{kind === "pickers" ? "+ Добавить сборщика" : "+ Добавить мастера"}</button>}</div>
  <div className="eq-toolbar"><div className="eq-seg" role="group" aria-label="Кого показать">{kinds.map(([k, l]) => <button key={k} type="button" className={kind === k ? "on" : ""} aria-pressed={kind === k} onClick={() => pick(k)}>{l}{data && <span className="num">{data[k].length}</span>}</button>)}</div>
   {data && <div className="eq-seg" role="group" aria-label="Период">{quick("Этот месяц", thisMonth(data.today))}{quick("Прошлый месяц", lastMonth(data.today))}</div>}
   <label className="eq-rlab">с <input type="date" className="eq-inp" value={shown.from} max={data?.today} onChange={e => setPeriod({ ...shown, from: e.target.value })} /></label>
   <label className="eq-rlab">по <input type="date" className="eq-inp" value={shown.to} max={data?.today} onChange={e => setPeriod({ ...shown, to: e.target.value })} /></label>
   <input type="search" className="eq-inp eq-search" placeholder={kind === "sellers" ? "Имя или магазин" : kind === "technicians" ? "Имя или регион" : "Имя или бейдж"} aria-label="Найти исполнителя" value={query} onChange={e => setQuery(e.target.value)} /></div>
  {(wrong || error) && <p role="alert" className="eq-error">{wrong || error}</p>}
  {!data && !error && <p role="status" className="eq-empty">Загрузка…</p>}
  {data && <div className={stale ? "ex-old" : ""} aria-busy={stale}>
   {kind === "sellers" ? <Table key="s" list={data.sellers} query={query} text={v => `${v.name} ${v.stores.join(" ")}`} first="amount" empty="Продаж и смен за период нет."
     columns={[["name", "Продавец", v => <b>{v.name}</b>], [null, "Магазины", v => <span title={v.stores.join(", ")}>{storesText(v.stores)}</span>], ["shifts", "Смены", v => v.shifts], ["receipts", "Чеки", v => whole.format(v.receipts)], ["amount", "Сумма чеков, ₽", v => whole.format(v.amount)], ["checks", "Замеры температур", v => v.checks || "—"], ["last", "Последний день", v => shortDay(v.last)]]} />
    : kind === "pickers" ? <Table key="p" list={data.pickers} query={query} text={v => `${v.name} ${v.badge}`} first="requests" onOpen={v => setOpened(v.id)} empty="Сборщиков пока нет. Нажмите «+ Добавить сборщика»."
     columns={[["name", "Сборщик", v => <><b>{v.name}</b>{!v.id && <small>нет в списке сборщиков</small>}</>], [null, "Бейдж", v => v.badge ? <span className="num">{v.badge}</span> : <span className="dim">{v.id ? "нет" : "—"}</span>], ["requests", "Собрано заявок", v => v.requests || "—"], ["positions", "Позиций", v => v.positions ? whole.format(v.positions) : "—"], ["pieces", "Единиц товара", v => v.pieces ? whole.format(v.pieces) : "—"], ["last", "Последний день", v => v.last ? shortDay(v.last) : "—"]]} />
    : <Table key="t" list={data.technicians} query={query} text={v => `${v.name} ${v.regions.join(" ")}`} first="name" onOpen={v => setOpened(v.id)} empty="Мастеров пока нет. Нажмите «+ Добавить мастера»."
     columns={[["name", "Мастер", v => <><b>{v.name}</b>{v.phone && <small className="num">{v.phone}</small>}</>], [null, "Регионы", v => v.regions.join(", ") || "все регионы"], ["work", "В работе", v => v.work || "—"], ["ext", "У подрядчиков", v => v.ext || "—"], ["late", "Просрочено", v => v.late ? <span className="eq-chip c num">{v.late}</span> : "—"], ["closed", "Закрыто", v => v.closed || "—"], ["hours", "Среднее время", v => hoursText(v.hours)], ["last", "Последняя закрыта", v => v.last ? shortDay(v.last) : "—"]]} />}</div>}
  {data && opened !== null && kind === "pickers" && <PickerDrawer key={opened} picker={data.pickers.find(p => p.id === opened && opened > 0)} onClose={close} onSaved={saved} />}
  {data && opened !== null && kind === "technicians" && <TechnicianDrawer key={opened} technician={data.technicians.find(t => t.id === opened)} regions={data.regions} onClose={close} onSaved={saved} />}
 </>;
}

// A column: what to sort by (null — nothing), the title, the cell.
type Column<T> = [Extract<keyof T, string> | null, string, (v: T) => ReactNode];
const words = ["name", "stores", "regions"];
function Table<T extends { name: string; id?: number }>({ list, columns, query, text, first, empty, onOpen }: { list: T[]; columns: Column<T>[]; query: string; text: (v: T) => string; first: Extract<keyof T, string>; empty: string; onOpen?: (v: T) => void }) {
 const [sort, setSort] = useState<{ key: Extract<keyof T, string>; back: boolean }>({ key: first, back: false }), [size, setSize] = useState(PAGE);
 const found = sortBy(list.filter(v => personMatches(text(v), query)), sort.key, sort.back);
 const left = (key: string | null) => key === null || words.includes(key);
 return <div className="eq-card"><div className="eq-tw"><table className="eq-t"><thead><tr>{columns.map(([key, title]) => <th key={title} className={left(key) ? "" : "r"} aria-sort={key && sort.key === key ? (key === "name") !== sort.back ? "ascending" : "descending" : undefined}>
   {key ? <button type="button" className="ex-sort" onClick={() => setSort({ key, back: sort.key === key && !sort.back })}>{title}{sort.key === key && <span aria-hidden="true"> {(key === "name") !== sort.back ? "↑" : "↓"}</span>}</button> : title}</th>)}</tr></thead>
  <tbody>{found.slice(0, size).map(v => <tr key={v.id || v.name} {...(onOpen && v.id ? { className: "row", tabIndex: 0, onClick: () => onOpen(v), onKeyDown: e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(v); } } } : {})}>
   {columns.map(([key, title, cell]) => <td key={title} className={key === "name" ? "nm" : left(key) ? "" : "r num"}>{cell(v)}</td>)}</tr>)}</tbody></table>
  {!found.length && <p className="eq-empty">{list.length ? "Никого не нашлось." : empty}</p>}</div>
  <div className="eq-pager"><span>Показано {Math.min(size, found.length)} из {found.length}</span>{found.length > size && <button type="button" className="eq-btn" onClick={() => setSize(n => n + PAGE)}>Показать ещё</button>}</div></div>;
}

// Runs the changes of a card one at a time; the error of the last one is told in the footer.
function useSteps() {
 const [busy, setBusy] = useState(false), [error, setError] = useState("");
 async function run(step: () => Promise<void>) {
  if (busy) return;
  setBusy(true); setError("");
  try { await step(); } catch (e) { setError((e as Error).message); }
  setBusy(false);
 }
 return { busy, error, run };
}
// The footer of a card: deleting asks once more; blocked — why the executor is not deleted now.
function Footer({ id, form, busy, error, ready, blocked, onDelete, onClose }: { id?: number; form: string; busy: boolean; error: string; ready: boolean; blocked?: string; onDelete: () => void; onClose: () => void }) {
 const [asked, setAsked] = useState(false);
 return <>{error && <span role="alert" className="rq-err">{error}</span>}
  {asked ? <div className="eq-confirm" role="alert"><span>Удалить? Войти сотрудник больше не сможет, его прошлые заявки останутся.</span><button type="button" className="eq-btn danger" disabled={busy} onClick={onDelete}>Удалить</button><button type="button" className="eq-btn" disabled={busy} onClick={() => setAsked(false)}>Отмена</button></div>
   : <>{id && <button type="button" className="eq-btn danger" disabled={busy || Boolean(blocked)} title={blocked} onClick={() => setAsked(true)}>Удалить</button>}<span className="sp" /><button type="button" className="eq-btn" disabled={busy} onClick={onClose}>Отмена</button><button type="submit" form={form} className="eq-btn pri" disabled={busy || !ready}>{id ? "Сохранить" : "Добавить"}</button></>}</>;
}

// A picker of the warehouse: the name and the barcode of the badge, scanned into the field or typed.
function PickerDrawer({ picker, onClose, onSaved }: { picker?: Picker; onClose: () => void; onSaved: () => void }) {
 const [name, setName] = useState(picker?.name ?? ""), [badge, setBadge] = useState(picker?.badge ?? ""), { busy, error, run } = useSteps();
 const done = () => { onSaved(); onClose(); };
 return <Drawer label={picker?.name ?? "Новый сборщик"} title={picker?.name ?? "Новый сборщик"} busy={busy} onClose={onClose}
  footer={<Footer id={picker?.id} form="ex-picker" busy={busy} error={error} ready={Boolean(name.trim() && badge.trim())} onClose={onClose} onDelete={() => void run(async () => { await deleteExecutor(picker!.id); done(); })} />}>
  <form id="ex-picker" className="eq-db-form" onSubmit={e => { e.preventDefault(); void run(async () => { await savePicker(picker?.id ?? 0, { name: name.trim(), badge: badge.trim() }); done(); }); }}>
   {picker && !picker.badge && <div className="eq-note">У этого пользователя нет бейджа: под ним подключают устройство склада. Если это сотрудник, отсканируйте его бейдж.</div>}
   <label className="rq-f"><span className="rq-lbl">Фамилия и имя</span><input className="eq-inp" maxLength={200} autoComplete="off" value={name} disabled={busy} onChange={e => setName(e.target.value)} />{picker && picker.requests > 0 && <span className="dim">Собранные заявки считаются по имени: после смены прошлые останутся под старым.</span>}</label>
   {/* A scanner ends the code with Enter: with the name not typed yet it must not send the form. */}
   <label className="rq-f"><span className="rq-lbl">Штрихкод бейджа</span><input className="eq-inp num" maxLength={maxBadgeLength} lang="en" autoCapitalize="none" autoComplete="off" spellCheck={false} placeholder="Отсканируйте бейдж" value={badge} disabled={busy} onChange={e => setBadge(normalizeSellerBarcode(e.target.value))} onKeyDown={e => { if (e.key === "Enter") e.preventDefault(); }} /><span className="dim">По нему сборщик входит на странице сборки.</span></label>
  </form></Drawer>;
}

// A technician: the name, the phone and the regions; a new one gets a link and a PIN, shown to hand over.
function TechnicianDrawer({ technician: t, regions, onClose, onSaved }: { technician?: TechnicianResults; regions: Executors["regions"]; onClose: () => void; onSaved: () => void }) {
 const [name, setName] = useState(t?.name ?? ""), [phone, setPhone] = useState(t?.phone ?? ""), [chosen, setChosen] = useState<number[]>(t?.region_ids ?? []), { busy, error, run } = useSteps();
 const [access, setAccess] = useState(""), [copied, setCopied] = useState(false), created = !t && access !== "";
 const show = (v: { user_token: string; pin: string | null }) => setAccess(credentialsText(window.location.origin, v.user_token, v.pin));
 async function save() {
  const made = await saveTechnician(t?.id ?? 0, { name: name.trim(), phone: phone.trim(), region_ids: chosen });
  onSaved();
  if (!t && made) show(made); else onClose();
 }
 async function copy() { try { await navigator.clipboard.writeText(access); setCopied(true); } catch { setCopied(false); } }
 const handover = access && <div className="rq-f"><label className="rq-f"><span className="rq-lbl">Ссылка и ПИН для мастера</span><textarea className="eq-inp" readOnly rows={3} value={access} onFocus={e => e.currentTarget.select()} /></label>
  <button type="button" className="eq-btn ex-copy" onClick={() => void copy()}>{copied ? "Скопировано" : "Скопировать"}</button></div>;
 return <Drawer label={t?.name ?? "Новый мастер"} title={created ? `Мастер добавлен: ${name.trim()}` : t?.name ?? "Новый мастер"} busy={busy} onClose={onClose} head={t && <div className="eq-chips"><span className="eq-chip">Мастер</span>{t.phone && <a className="rq-link" href={callLink(t.phone)}>{t.phone}</a>}</div>}
  footer={created ? <><span className="sp" /><button type="button" className="eq-btn pri" onClick={onClose}>Готово</button></>
   : <Footer id={t?.id} form="ex-technician" busy={busy} error={error} ready={Boolean(name.trim())} blocked={t && t.work + t.ext > 0 ? "Сначала передайте его заявки другому" : undefined} onClose={onClose} onDelete={() => void run(async () => { await deleteExecutor(t!.id); onSaved(); onClose(); })} />}>
  {created ? <><p>Отправьте мастеру ссылку и ПИН. По ссылке откроется страница его заявок, лучше на телефоне.</p>{handover}</>
   : <form id="ex-technician" className="eq-db-form" onSubmit={e => { e.preventDefault(); void run(save); }}>
    <label className="rq-f"><span className="rq-lbl">Фамилия и имя</span><input className="eq-inp" maxLength={200} autoComplete="off" value={name} disabled={busy} onChange={e => setName(e.target.value)} /></label>
    <label className="rq-f"><span className="rq-lbl">Телефон</span><input className="eq-inp" type="tel" maxLength={40} autoComplete="off" value={phone} disabled={busy} onChange={e => setPhone(e.target.value)} /></label>
    {t && (handover || <div><button type="button" className="eq-btn" disabled={busy} onClick={() => void run(async () => show(await executorCredentials(t.id)))}>Показать ссылку и ПИН</button></div>)}
    <div className="rq-f"><span className="rq-sec">Регионы · {chosen.length ? `выбрано ${chosen.length}` : "все"}</span><span className="dim">Мастер видит свободные заявки своих регионов. Если ничего не выбрано, он видит заявки всей сети.</span>
     <div className="rq-stores ex-regions">{regions.map(r => <label key={r.id}><input type="checkbox" checked={chosen.includes(r.id)} disabled={busy} onChange={e => setChosen(all => e.target.checked ? [...all, r.id] : all.filter(id => id !== r.id))} /><span>{r.name}</span></label>)}</div></div></form>}
 </Drawer>;
}
