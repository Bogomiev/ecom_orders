"use client";

import { useState, type ReactNode } from "react";
import { deletePerson, executorCredentials, reissueBadge, savePerson } from "@/entities/executor/api";
import { badgeSvg } from "@/entities/executor/badge";
import { emptyPerson, inNow, maxBadgeLength, personCode, personError, personInput, placeTime, storeTitle, typeName, typesFor, type People, type Person, type PersonInput, type PersonType } from "@/entities/executor/model";
import { normalizeSellerBarcode } from "@/entities/seller";
import { credentialsText } from "./user-credentials";

const dayText = (day: string) => `${day.slice(8)}.${day.slice(5, 7)}.${day.slice(0, 4)}`;

export const StoreGlyph = () => <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M4 9.5V20h16V9.5M3 9l1.8-5h14.4L21 9a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0zM10 20v-5.5h4V20" /></svg>;

// The card of an executor on the whole page: who it is, the badge (the link and the PIN of a technician), the stores where the
// person came in. person undefined — a new one.
export function ExecutorCard({ data, person: p, error: outer, onClose, onSaved, onPrint }: { data: People; person?: Person; error: string; onClose: () => void; onSaved: (id: number) => Promise<void>; onPrint: (p: Person) => void }) {
 const [draft, setDraft] = useState<PersonInput>(() => p ? personInput(p) : emptyPerson()), [dirty, setDirty] = useState(false);
 const [busy, setBusy] = useState(false), [error, setError] = useState(""), [done, setDone] = useState("");
 const [asked, setAsked] = useState<"" | "delete" | "leave" | "reissue">(""), [own, setOwn] = useState<string | null>(null), [access, setAccess] = useState("");
 const set = (v: Partial<PersonInput>) => { setDraft(d => ({ ...d, ...v })); setDirty(true); setDone(""); };
 const stores = new Map(data.stores.map(s => [s.id, s.name])), users = new Map(data.users.map(u => [u.id, u]));
 const others = data.executors.filter(o => o.id !== p?.id), linked = new Set(others.map(o => o.user_id));
 const manager = data.stores.find(s => s.id === draft.store_id)?.tu_id ?? null, technician = draft.type === "technician";
 const wrong = personError(draft, others), code = p ? personCode(p) : "";
 async function run(step: () => Promise<void>) {
  if (busy) return;
  setBusy(true); setError(""); setAsked("");
  try { await step(); } catch (e) { setError((e as Error).message); }
  setBusy(false);
 }
 const save = () => run(async () => {
  const made = await savePerson(p?.id ?? 0, personInput(draft));
  setDirty(false);
  if (made?.user_token) { setAccess(credentialsText(window.location.origin, made.user_token, made.pin ?? null)); return; }
  await onSaved(made?.id ?? 0);
  setDone("Сохранено");
 });
 const badge = (value: string) => run(async () => { await reissueBadge(p!.id, value); setOwn(null); await onSaved(0); setDone(value ? "Штрихкод сохранён" : "Выпущен новый штрихкод, старый больше не работает"); });
 const leave = () => { if (dirty) setAsked("leave"); else onClose(); };
 const field = (label: string, control: ReactNode, note?: ReactNode) => <label className="rq-f"><span className="rq-lbl">{label}</span>{control}{note && <span className="dim small">{note}</span>}</label>;
 const personOption = (id: number) => { const u = users.get(id); return u ? `${u.name}${u.position ? ` — ${u.position}` : ""}` : "удалённый пользователь"; };

 // A new technician: the link and the PIN to hand over.
 if (!p && access) return <><div className="eq-head"><h1>Мастер добавлен: {draft.name.trim()}</h1></div><div className="eq-card ex-pad"><p>Отправьте мастеру ссылку и ПИН. По ссылке откроется страница его заявок, лучше на телефоне.</p><Access value={access} /><div><button type="button" className="eq-btn pri" onClick={() => void run(async () => { await onSaved(0); onClose(); })}>Готово</button></div></div></>;
 return <>
  <div className="eq-head"><div><button type="button" className="eq-btn ghost ex-back" onClick={leave}>← Исполнители</button><h1>{p?.name ?? "Новый исполнитель"}</h1></div><span className="sp" />
   {p && <button type="button" className="eq-btn danger" disabled={busy} onClick={() => setAsked("delete")}>Удалить</button>}
   <button type="submit" form="ex-form" className="eq-btn pri" disabled={busy || !dirty || Boolean(wrong)} title={dirty && wrong ? wrong : undefined}>{p ? "Сохранить" : "Создать"}</button></div>
  {asked === "leave" && <Ask text="Изменения в карточке не сохранены и пропадут." yes="Уйти без сохранения" onYes={onClose} onNo={() => setAsked("")} />}
  {asked === "delete" && <Ask text={`${p!.name}: удалить? ${p!.type === "technician" ? "Ссылка и ПИН перестанут работать." : "Бейдж перестанет работать, график и табели исполнителя удалятся."} Если сотрудник уволился, лучше заблокировать: история сохранится.`} yes="Удалить" onYes={() => void run(async () => { await deletePerson(p!.id); await onSaved(0); onClose(); })} onNo={() => setAsked("")} />}
  {(error || outer) && <p role="alert" className="eq-error">{error || outer}</p>}
  {done && !error && <p role="status" className="eq-note">{done}</p>}
  {p && inNow(p) && p.places.filter(v => v.now).map(v => <div key={v.store_id} className="eq-card ex-live"><i className="ex-now" /><span><b>Сейчас в системе</b> — {stores.get(v.store_id) ?? "закрытый магазин"}, вошёл {placeTime(v.at, data.today)}</span></div>)}
  <form id="ex-form" className="eq-card" onSubmit={e => { e.preventDefault(); if (dirty && !wrong) void save(); }}><h2 className="ex-h">Исполнитель</h2><div className="ex-form">
   <div className="rq-f ex-w"><span className="rq-lbl">Статус</span><div className="eq-seg ex-status" role="radiogroup" aria-label="Статус">{([[false, "Работает"], [true, "Заблокирован"]] as const).map(([v, l]) => <button key={l} type="button" role="radio" aria-checked={draft.blocked === v} className={draft.blocked === v ? "on" : ""} disabled={busy || !p} onClick={() => set({ blocked: v })}>{l}</button>)}</div>{p?.blocked && p.blocked_on && <span className="dim small">с {dayText(p.blocked_on)}</span>}</div>
   {field("ФИО", <input className="eq-inp" maxLength={200} autoComplete="off" value={draft.name} disabled={busy} onChange={e => set({ name: e.target.value })} />, p && draft.type === "picker" ? "Собранные заявки считаются по имени: после смены прошлые останутся под старым." : undefined)}
   {field("Тип исполнителя", <select className="eq-inp" value={draft.type} disabled={busy || p?.type === "technician"} onChange={e => set({ type: e.target.value as PersonType, user_id: null, region_ids: [] })}>{typesFor(p).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>, p ? undefined : "Продавцов здесь не создают: они появляются сами после первого входа в магазине по бейджу из 1С.")}
   {field("Базовый магазин", <select className="eq-inp" value={draft.store_id} disabled={busy} onChange={e => set({ store_id: e.target.value })}><option value="">— не выбран —</option>{draft.store_id && !stores.has(draft.store_id) && <option value={draft.store_id}>закрытый магазин</option>}{data.stores.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select>)}
   {technician ? field("Пользователь системы", <input className="eq-inp" readOnly value={p?.user_id ? personOption(p.user_id) : "создаётся вместе с мастером"} />)
    : field("Пользователь системы", <select className="eq-inp" value={draft.user_id ?? ""} disabled={busy} onChange={e => set({ user_id: Number(e.target.value) || null })}><option value="">— нет, только исполнитель —</option>{data.users.map(u => <option key={u.id} value={u.id} disabled={linked.has(u.id)}>{personOption(u.id)}{linked.has(u.id) ? " (уже исполнитель)" : ""}</option>)}</select>)}
   {field("Табельный номер", <input className="eq-inp num" maxLength={20} autoComplete="off" value={draft.tab_no} disabled={busy} onChange={e => set({ tab_no: e.target.value })} />)}
   {field("Должность в магазине", <input className="eq-inp" maxLength={100} autoComplete="off" list="ex-posts" value={draft.post} disabled={busy} onChange={e => set({ post: e.target.value })} />)}
   <datalist id="ex-posts">{[...new Set(["Директор магазина", "Администратор", "Старший продавец", "Продавец-консультант", "Кассир", ...data.executors.map(o => o.post).filter(Boolean)])].map(v => <option key={v} value={v} />)}</datalist>
   {field("Телефон", <input className="eq-inp" type="tel" maxLength={40} autoComplete="off" value={draft.phone} disabled={busy} onChange={e => set({ phone: e.target.value })} />)}
   {field("Руководитель", <select className="eq-inp" value={draft.boss_id ?? ""} disabled={busy} onChange={e => set({ boss_id: Number(e.target.value) || null })}><option value="">{manager ? `— ТУ магазина: ${users.get(manager)?.name ?? ""} —` : "— не указан —"}</option>{data.users.filter(u => u.id !== draft.user_id).map(u => <option key={u.id} value={u.id}>{personOption(u.id)}</option>)}</select>)}
   {technician && <div className="rq-f ex-w"><span className="rq-lbl">Регионы · {draft.region_ids.length ? `выбрано ${draft.region_ids.length}` : "все"}</span><span className="dim small">Мастер видит свободные заявки своих регионов. Если ничего не выбрано, он видит заявки всей сети.</span>
    <div className="rq-stores ex-regions">{data.regions.map(r => <label key={r.id}><input type="checkbox" checked={draft.region_ids.includes(r.id)} disabled={busy} onChange={e => set({ region_ids: e.target.checked ? [...draft.region_ids, r.id] : draft.region_ids.filter(id => id !== r.id) })} /><span>{r.name}</span></label>)}</div></div>}
  </div>{dirty && wrong && <p className="ex-warn ex-wrong">{wrong}</p>}</form>

  {technician ? p?.user_id && <section className="eq-card"><h2 className="ex-h">Вход</h2><div className="ex-pad">{access ? <Access value={access} /> : <><span className="dim">Мастер входит по личной ссылке и ПИН.</span><div><button type="button" className="eq-btn" disabled={busy} onClick={() => void run(async () => { const v = await executorCredentials(p.user_id!); setAccess(credentialsText(window.location.origin, v.user_token, v.pin)); })}>Показать ссылку и ПИН</button></div></>}</div></section>
   : <section className="eq-card"><h2 className="ex-h">Вход на терминалах</h2><div className="ex-badge">
    <div className="ex-prev" dangerouslySetInnerHTML={{ __html: badgeSvg({ store: storeTitle(stores.get(draft.store_id) ?? "") || typeName(draft.type), name: draft.name || "Фамилия Имя", code }) }} />
    <div className="ex-props">
     <div><span>Штрихкод<small>{p?.badge ? `выпущен ${p.badge_at ? dayText(p.badge_at) : ""}` : p?.onec ? "из 1С" : p ? "не выпущен" : "выпустится при создании"}</small></span><span className="num">{code || (p?.onec ? "станет известен после следующего входа" : "—")}</span></div>
     <div><span>Бейдж<small>{p?.printed_at ? `напечатан ${dayText(p.printed_at)}` : "ещё не печатали"}</small></span>{p ? <span className="ex-acts"><button type="button" className="eq-btn" disabled={busy || !code || dirty} title={dirty ? "Сначала сохраните карточку" : undefined} onClick={() => onPrint(p)}>Печать бейджа</button><button type="button" className="eq-btn" disabled={busy || dirty} title={dirty ? "Сначала сохраните карточку" : undefined} onClick={() => setAsked("reissue")}>{p.badge || p.onec ? "Перевыпустить" : "Выпустить"}</button><button type="button" className="eq-btn" disabled={busy || dirty} title={dirty ? "Сначала сохраните карточку" : undefined} onClick={() => setOwn(own === null ? "" : null)}>Указать свой штрихкод</button></span> : <span className="dim">после создания</span>}</div>
     {asked === "reissue" && <Ask text="Штрихкод станет новым, старый бейдж сразу перестанет работать. Новый нужно напечатать." yes="Выпустить новый" onYes={() => void badge("")} onNo={() => setAsked("")} />}
     {own !== null && <form className="ex-own" onSubmit={e => { e.preventDefault(); if (own.trim()) void badge(own.trim()); }}><input autoFocus className="eq-inp num" maxLength={maxBadgeLength} lang="en" autoCapitalize="none" autoComplete="off" spellCheck={false} placeholder="Отсканируйте бейдж, который уже есть" aria-label="Штрихкод бейджа" value={own} disabled={busy} onChange={e => setOwn(normalizeSellerBarcode(e.target.value))} /><button type="submit" className="eq-btn pri" disabled={busy || !own.trim()}>Сохранить</button></form>}
     {p && draft.type === "seller" && !p.onec && <p className="eq-note">Продавец заведён без 1С: он войдёт по этому бейджу, но документы, где 1С нужен её пользователь (сборка заказов, приёмка), от его имени не проведутся. Когда он впервые войдёт по бейджу 1С, карточки соединятся.</p>}
    </div></div></section>}
  {p && !technician && <section className="eq-card"><h2 className="ex-h">Места авторизации <span className="eq-chip num">{p.places.length}</span></h2>{p.places.length ? <div className="eq-tw"><table className="eq-t"><thead><tr><th>Магазин</th><th>Как вошёл</th><th>Последний вход</th></tr></thead><tbody>{p.places.map(v => <tr key={v.store_id}><td><span className="ex-svt"><span className={`ex-dev big${v.now ? " live" : ""}`}><StoreGlyph /></span>{stores.get(v.store_id) ?? "закрытый магазин"}</span></td><td>бейдж</td><td>{v.now ? <><i className="ex-now" /><b className="ex-good">сейчас</b></> : <span className="dim">{placeTime(v.at, data.today)}</span>}</td></tr>)}</tbody></table></div> : <div className="ex-pad"><div className="eq-note">За последние 90 дней не входил ни в одном магазине.</div></div>}</section>}
 </>;
}
function Ask({ text, yes, onYes, onNo }: { text: string; yes: string; onYes: () => void; onNo: () => void }) {
 return <div className="eq-card ex-ask"><div className="eq-confirm" role="alert"><span>{text}</span><button type="button" className="eq-btn danger" onClick={onYes}>{yes}</button><button type="button" className="eq-btn" onClick={onNo}>Отмена</button></div></div>;
}
function Access({ value }: { value: string }) {
 const [copied, setCopied] = useState(false);
 async function copy() { try { await navigator.clipboard.writeText(value); setCopied(true); } catch { setCopied(false); } }
 return <div className="rq-f"><label className="rq-f"><span className="rq-lbl">Ссылка и ПИН для мастера</span><textarea className="eq-inp" readOnly rows={3} value={value} onFocus={e => e.currentTarget.select()} /></label><button type="button" className="eq-btn ex-copy" onClick={() => void copy()}>{copied ? "Скопировано" : "Скопировать"}</button></div>;
}
