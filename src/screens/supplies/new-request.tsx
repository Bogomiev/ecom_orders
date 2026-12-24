"use client";

import { useState } from "react";
import { createSupplyRequest } from "@/entities/supply/api";
import { addDays, canFill, deadlineOf, numberOf, positions, S, shortDay, type SupplyKind, type SupplyRequest, type SupplySetup } from "@/entities/supply/model";
import { nearestHint, SupplyDialog } from "./parts";
import type { SupplyData } from "./use-supplies";

// A request out of the schedule: an extra one or the first one of a new store, filled with the typical set.
export function NewRequest({ kind: first, data, setup, onClose, onCreated }: { kind: SupplyKind; data: SupplyData; setup: SupplySetup; onClose: () => void; onCreated: (r: SupplyRequest) => void }) {
 const today = data.today;
 const [kind, setKind] = useState(first);
 const [store, setStore] = useState("");
 const [to, setTo] = useState(addDays(today, 2));
 const [deliver, setDeliver] = useState("");
 const [error, setError] = useState("");
 const [busy, setBusy] = useState(false);
 const stores = setup.stores.filter(s => kind === "new" ? !s.requests : s.requests || s.group_id > 0);
 const kit = setup.items.filter(i => i.active && i.kit > 0).length;
 // An unfinished request of any month is in the list: the store may still fill it.
 const open = store ? data.list?.requests.find(r => r.store_id === store && r.status === S.new && canFill(r, today)) : undefined;
 const note = kind === "new" ? kit ? `В заявку попадёт типовой комплект: ${positions(kit)}. Количество можно поправить до оформления.` : "Типовой комплект пуст, заявка будет без позиций. Настройте его в разделе «Типовой комплект»."
  : open ? `У магазина уже открыта заявка ${numberOf(open)}, её ещё можно заполнить до ${shortDay(deadlineOf(open))}.` : "Заявка вне графика. Бланк будет пустым, заполнить его можете вы или магазин.";
 async function create() {
  if (!store) return setError("Выберите магазин");
  if (!to) return setError("Укажите, до какого дня заполнить");
  if (to < today) return setError("Срок заполнения уже прошёл");
  if (deliver && deliver < to) return setError("Доставка раньше срока заполнения");
  setBusy(true); setError("");
  try { onCreated(await createSupplyRequest({ kind, store_id: store, to, deliver })); }
  catch (e) { setError((e as Error).message); setBusy(false); }
 }
 return <SupplyDialog title="Новая заявка" error={error} busy={busy} onClose={onClose} onSubmit={() => void create()} footer={<><span className="sp" /><button type="button" className="eq-btn" disabled={busy} onClick={onClose}>Отмена</button><button type="submit" className="eq-btn pri" disabled={busy}>Создать</button></>}>
  <div className="eq-seg full" role="group" aria-label="Вид заявки">{([["add", "Дозаявка"], ["new", "Новый магазин"]] as const).map(([k, name]) => <button key={k} type="button" className={kind === k ? "on" : ""} aria-pressed={kind === k} onClick={() => { setKind(k); setStore(""); setError(""); }}>{name}</button>)}</div>
  <label className="full">Магазин<select data-autofocus className="eq-inp" value={store} onChange={e => setStore(e.target.value)}><option value="">{stores.length ? "Выберите магазин" : "Нет магазинов без заявок"}</option>{stores.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
  <label>Заполнить до<input type="date" className="eq-inp" min={today} value={to} onChange={e => setTo(e.target.value)} /></label>
  <label>Доставить до<input type="date" className="eq-inp" min={today} value={deliver} onChange={e => setDeliver(e.target.value)} /></label>
  <p className="sp-hnt full">{nearestHint}</p>
  <div className={`eq-note full${open || kind === "new" && !kit ? " sp-w" : ""}`}>{note}</div>
 </SupplyDialog>;
}
