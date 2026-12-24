"use client";

import { useState } from "react";
import { deleteSupplyCategory, deleteSupplyItem, moveSupplyCategory, saveSupplyCategory, saveSupplyItem, setSupplyItem } from "@/entities/supply/api";
import { byCategory, positions, type SupplyCategory, type SupplyIcon, type SupplyItem, type SupplySetup } from "@/entities/supply/model";
import { SupplyGlyph, supplyIcons, SupplyIconView, SupplyThumb } from "@/entities/supply/ui";
import { Help } from "../equipment/equipment-ui";
import { Search, SupplyDialog } from "./parts";
import type { SupplyData } from "./use-supplies";

// «Позиции»: what the stores may order, by the categories; kept by hand, not tied to the catalog of the goods.
export function SupplyItems({ data, setup }: { data: SupplyData; setup: SupplySetup }) {
 const [chosen, setChosen] = useState(0);
 const [query, setQuery] = useState("");
 const [item, setItem] = useState<SupplyItem | "new" | null>(null);
 const [category, setCategory] = useState<number | "new" | null>(null);
 const current = setup.categories.find(c => c.id === chosen), q = query.trim().toLowerCase();
 const shown = setup.items.filter(i => (!current || i.category_id === current.id) && (!q || `${i.name} ${i.note}`.toLowerCase().includes(q)));
 const edited = typeof category === "number" ? setup.categories.find(c => c.id === category) ?? null : null;
 async function set(i: SupplyItem, v: { active?: boolean; rest_required?: boolean }, done: string) {
  data.patchItem(i.id, v);
  try { await setSupplyItem(i.id, v); data.say(done); } catch (e) { data.say((e as Error).message); data.reloadSetup(); }
 }
 return <>
  <div className="eq-head"><h1>Позиции<Help>
   <p>Список того, что магазины могут заказать. Он ведётся здесь вручную и не связан с товарным справочником.</p>
   <p>«Кратно» — сколько штук в упаковке, меньше заказать нельзя. «Не больше» — лимит на одну заявку магазина.</p>
   <p>Если позицию временно не возим, выключите «В бланке»: магазины её не увидят, старые заявки не изменятся.</p>
   <p>«Остаток обязателен» — магазин не сможет оформить заявку, пока не укажет текущий остаток этой позиции. Если выключено, остаток можно не указывать.</p>
  </Help></h1><span className="sp" /><button type="button" className="eq-btn pri" onClick={() => { if (setup.categories.length) setItem("new"); else data.say("Сначала добавьте категорию"); }}><SupplyGlyph name="plus" />Новая позиция</button></div>
  <div className="sp-two">
   <div className="eq-card sp-cats">
    <button type="button" className={current ? "" : "on"} aria-pressed={!current} onClick={() => setChosen(0)}><SupplyGlyph name="grid" />Все позиции<i>{setup.items.length}</i></button>
    {setup.categories.map(c => <button key={c.id} type="button" className={current?.id === c.id ? "on" : ""} aria-pressed={current?.id === c.id} onClick={() => setChosen(c.id)}><SupplyIconView icon={c.icon} />{c.name}<i>{setup.items.filter(i => i.category_id === c.id).length}</i></button>)}
    <button type="button" className="add" onClick={() => setCategory("new")}><SupplyGlyph name="plus" />Новая категория</button>
   </div>
   <div className="sp-col">
    <div className="eq-toolbar"><Search value={query} placeholder="Найти позицию" onChange={setQuery} /><span className="sp" />{current && <button type="button" className="eq-btn" onClick={() => setCategory(current.id)}><SupplyGlyph name="edit" />Настроить категорию</button>}</div>
    {!shown.length ? <div className="eq-card eq-empty">{q ? "Ничего не найдено" : !setup.categories.length ? "Начните с категории, например «Канцелярия», затем добавьте в неё позиции" : "Позиций пока нет"}</div>
     : <div className="eq-card eq-tw"><table className="eq-t sp-t"><thead><tr><th>Позиция</th><th>Ед.</th><th className="r">Кратно</th><th className="r">Не больше</th><th>Остаток обязателен</th><th>В бланке</th></tr></thead>
      <tbody>{byCategory(shown, setup, i => i).map(({ category: c, list }) => [!current && <tr key={`c${c.id}`} className="sp-grp"><td colSpan={6}>{c.name}</td></tr>, ...list.map(i => <tr key={i.id} className={`row${i.active ? "" : " off"}`} tabIndex={0} onClick={() => setItem(i)} onKeyDown={e => { if (e.key === "Enter" && e.target === e.currentTarget) setItem(i); }}>
       <td className="nm"><div className="sp-item"><SupplyThumb item={i} catalog={setup} /><span><b>{i.name}</b>{i.note && <small>{i.note}</small>}</span></div></td><td>{i.unit}</td><td className="r num">{i.pack}</td><td className="r num">{i.max || "—"}</td>
       <td onClick={e => e.stopPropagation()}><Switch on={i.rest_required} label={`Остаток обязателен: ${i.name}`} onChange={v => void set(i, { rest_required: v }, v ? "Магазин обязан указать остаток" : "Остаток можно не указывать")} /></td>
       <td onClick={e => e.stopPropagation()}><Switch on={i.active} label={`В бланке: ${i.name}`} onChange={v => void set(i, { active: v }, v ? "Позиция появилась в бланке" : "Позиция убрана из бланка")} /></td>
      </tr>)])}</tbody></table></div>}
   </div>
  </div>
  {item && <ItemDialog item={item === "new" ? null : item} category={current?.id ?? setup.categories[0]?.id ?? 0} setup={setup} onClose={() => setItem(null)} onDone={(text, c) => { setItem(null); if (current && c) setChosen(c); data.reloadSetup(); data.say(text); }} />}
  {(category === "new" || edited) && <CategoryDialog key={edited?.id ?? 0} category={edited} setup={setup} onClose={() => setCategory(null)} onMoved={data.reloadSetup} onDone={(text, id) => { setCategory(null); setChosen(id); data.reloadSetup(); data.say(text); }} />}
 </>;
}

function Switch({ on, label, onChange }: { on: boolean; label: string; onChange: (v: boolean) => void }) {
 return <label className="sp-sw"><input type="checkbox" role="switch" aria-label={label} checked={on} onChange={e => onChange(e.target.checked)} /><i /></label>;
}

// The photo is cut to a small square in the browser: RMS keeps it in the database.
const PHOTO_SIZE = 160;
async function squarePhoto(file: File) {
 const image = await createImageBitmap(file, { imageOrientation: "from-image" });
 const canvas = document.createElement("canvas");
 canvas.width = canvas.height = PHOTO_SIZE;
 const k = Math.max(PHOTO_SIZE / image.width, PHOTO_SIZE / image.height), context = canvas.getContext("2d")!;
 context.fillStyle = "#fff"; context.fillRect(0, 0, PHOTO_SIZE, PHOTO_SIZE);
 context.imageSmoothingQuality = "high";
 context.drawImage(image, (PHOTO_SIZE - image.width * k) / 2, (PHOTO_SIZE - image.height * k) / 2, image.width * k, image.height * k);
 image.close();
 return canvas.toDataURL("image/jpeg", .85);
}

function ItemDialog({ item, category, setup, onClose, onDone }: { item: SupplyItem | null; category: number; setup: SupplySetup; onClose: () => void; onDone: (text: string, category: number) => void }) {
 const [form, setForm] = useState({
  category_id: item?.category_id ?? category, name: item?.name ?? "", unit: item?.unit ?? "шт", pack: String(item?.pack ?? 1), max: item?.max ? String(item.max) : "",
  note: item?.note ?? "", rest_required: item?.rest_required ?? false, active: item?.active ?? true,
 });
 // null — the photo stays as it is, "" — removed, a data: address — a new one.
 const [photo, setPhoto] = useState<string | null>(null);
 const [error, setError] = useState("");
 const [busy, setBusy] = useState(false);
 const set = (v: Partial<typeof form>) => setForm(f => ({ ...f, ...v }));
 const units = [...new Set(["шт", "уп", "пач", "рул", "кор", "кан", ...setup.items.map(i => i.unit)])];
 const hasPhoto = photo === null ? Boolean(item?.photo) : photo !== "";
 async function save() {
  const name = form.name.trim(), unit = form.unit.trim(), pack = Math.floor(Number(form.pack)), max = Math.floor(Number(form.max || 0));
  if (!name) return setError("Введите название");
  if (!unit) return setError("Укажите единицу");
  if (!(pack >= 1)) return setError("Кратность — не меньше 1");
  if (!(max >= 0)) return setError("Лимит — целое число, пусто — без лимита");
  if (max && max < pack) return setError("Лимит меньше одной упаковки");
  if (setup.items.some(i => i.id !== item?.id && i.name.toLowerCase() === name.toLowerCase())) return setError("Позиция с таким названием уже есть");
  setBusy(true); setError("");
  try {
   await saveSupplyItem(item?.id ?? 0, { ...form, name, unit, pack, max, note: form.note.trim(), photo: photo === null ? null : photo.slice(photo.indexOf(",") + 1) });
   onDone("Позиция сохранена", form.category_id);
  } catch (e) { setError((e as Error).message); setBusy(false); }
 }
 async function remove() {
  if (!item) return;
  setBusy(true); setError("");
  try { await deleteSupplyItem(item.id); onDone("Позиция удалена", 0); } catch (e) { setError((e as Error).message); setBusy(false); }
 }
 async function choose(file: File | undefined) {
  if (!file) return;
  try { setPhoto(await squarePhoto(file)); setError(""); } catch { setError("Не получилось открыть картинку"); }
 }
 return <SupplyDialog title={item ? "Карточка позиции" : "Новая позиция"} error={error} busy={busy} onClose={onClose} onSubmit={() => void save()} footer={<>
  {item && <button type="button" className="eq-btn danger" disabled={busy || item.used} title={item.used ? "Позиция есть в заявках — её можно только убрать из бланка" : undefined} onClick={() => void remove()}>Удалить</button>}
  <span className="sp" /><button type="button" className="eq-btn" disabled={busy} onClick={onClose}>Отмена</button><button type="submit" className="eq-btn pri" disabled={busy}>Сохранить</button></>}>
  <div className="sp-photo full"><SupplyThumb item={{ id: item?.id ?? 0, photo: photo === null ? item?.photo ?? "" : "", category_id: form.category_id }} catalog={setup} src={photo || undefined} />
   <label className="eq-btn">Загрузить фото<input type="file" accept="image/*" onChange={e => { void choose(e.target.files?.[0]); e.target.value = ""; }} /></label>
   {hasPhoto && <button type="button" className="eq-btn" onClick={() => setPhoto("")}>Убрать</button>}</div>
  <label className="full">Название<input data-autofocus className="eq-inp" maxLength={80} value={form.name} onChange={e => set({ name: e.target.value })} /></label>
  <label className="full">Категория<select className="eq-inp" value={form.category_id} onChange={e => set({ category_id: Number(e.target.value) })}>{setup.categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
  <label className="third">Единица<input className="eq-inp" list="sp-units" maxLength={8} value={form.unit} onChange={e => set({ unit: e.target.value })} /><datalist id="sp-units">{units.map(u => <option key={u}>{u}</option>)}</datalist></label>
  <label className="third">Кратно<input className="eq-inp" type="number" min={1} max={100000} value={form.pack} onChange={e => set({ pack: e.target.value })} /></label>
  <label className="third">Не больше на заявку<input className="eq-inp" type="number" min={0} max={1000000} placeholder="без лимита" value={form.max} onChange={e => set({ max: e.target.value })} /></label>
  <label className="full">Примечание для магазина<input className="eq-inp" maxLength={120} value={form.note} onChange={e => set({ note: e.target.value })} /></label>
  <label className="full ck"><input type="checkbox" checked={form.rest_required} onChange={e => set({ rest_required: e.target.checked })} />Магазин обязан указать остаток</label>
  <label className="full ck"><input type="checkbox" checked={form.active} onChange={e => set({ active: e.target.checked })} />Показывать в бланке заявки</label>
 </SupplyDialog>;
}

function CategoryDialog({ category, setup, onClose, onDone, onMoved }: { category: SupplyCategory | null; setup: SupplySetup; onClose: () => void; onDone: (text: string, chosen: number) => void; onMoved: () => void }) {
 const [name, setName] = useState(category?.name ?? "");
 const [icon, setIcon] = useState<SupplyIcon>(category?.icon ?? "box");
 const [error, setError] = useState("");
 const [busy, setBusy] = useState(false);
 const place = category ? setup.categories.findIndex(c => c.id === category.id) : -1, count = category ? setup.items.filter(i => i.category_id === category.id).length : 0;
 async function act(step: () => Promise<void>) {
  setBusy(true); setError("");
  try { await step(); } catch (e) { setError((e as Error).message); }
  setBusy(false);
 }
 function save() {
  const v = name.trim();
  if (!v) return setError("Введите название");
  if (setup.categories.some(c => c.id !== category?.id && c.name.toLowerCase() === v.toLowerCase())) return setError("Такая категория уже есть");
  void act(async () => { const saved = await saveSupplyCategory(category?.id ?? 0, v, icon); onDone("Категория сохранена", saved.id); });
 }
 const move = (by: 1 | -1) => void act(async () => { await moveSupplyCategory(category!.id, by); onMoved(); });
 return <SupplyDialog title={category ? "Категория" : "Новая категория"} error={error} busy={busy} onClose={onClose} onSubmit={save} footer={<>
  {category && <button type="button" className="eq-btn danger" disabled={busy || count > 0} title={count ? `В категории ${positions(count)} — сначала перенесите их` : undefined} onClick={() => void act(async () => { await deleteSupplyCategory(category.id); onDone("Категория удалена", 0); })}>Удалить</button>}
  <span className="sp" /><button type="button" className="eq-btn" disabled={busy} onClick={onClose}>Отмена</button><button type="submit" className="eq-btn pri" disabled={busy}>Сохранить</button></>}>
  <label className="full">Название<input data-autofocus className="eq-inp" maxLength={40} value={name} onChange={e => setName(e.target.value)} /></label>
  <div className="full sp-lab"><span>Значок</span><div className="sp-icons" role="radiogroup" aria-label="Значок">{(Object.keys(supplyIcons) as SupplyIcon[]).map(k => <button key={k} type="button" role="radio" aria-checked={k === icon} className={`eq-btn${k === icon ? " pri" : ""}`} title={supplyIcons[k][0]} aria-label={supplyIcons[k][0]} onClick={() => setIcon(k)}><SupplyIconView icon={k} /></button>)}</div></div>
  {category && <div className="full sp-lab"><span>Место в бланке</span><div className="sp-icons"><button type="button" className="eq-btn" disabled={busy || place <= 0} onClick={() => move(-1)}>Выше</button><button type="button" className="eq-btn" disabled={busy || place >= setup.categories.length - 1} onClick={() => move(1)}>Ниже</button><span>{place + 1} из {setup.categories.length}</span></div></div>}
 </SupplyDialog>;
}
