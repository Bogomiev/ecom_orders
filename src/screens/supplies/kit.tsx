"use client";

import { useState } from "react";
import { setSupplyItem } from "@/entities/supply/api";
import { byCategory, positions, quantity, type SupplyItem, type SupplySetup } from "@/entities/supply/model";
import { SupplyGlyph, SupplyThumb } from "@/entities/supply/ui";
import { Help } from "../equipment/equipment-ui";
import { Quantity, Search } from "./parts";
import type { SupplyData } from "./use-supplies";

// «Типовой комплект»: what a new store gets before it opens; the first request of a new store is filled with it.
export function SupplyKit({ data, setup, onCreate }: { data: SupplyData; setup: SupplySetup; onCreate: () => void }) {
 const [query, setQuery] = useState("");
 const [only, setOnly] = useState(false);
 const q = query.trim().toLowerCase();
 const shown = setup.items.filter(i => i.active && (!only || i.kit > 0) && (!q || i.name.toLowerCase().includes(q)));
 async function save(i: SupplyItem, v: number) {
  const kit = quantity(i, v, true);
  data.patchItem(i.id, { kit });
  try { await setSupplyItem(i.id, { kit }); if (kit !== v) data.say(`Кратно ${i.pack} ${i.unit} — поставили ${kit}`); }
  catch (e) { data.say((e as Error).message); data.reloadSetup(); }
 }
 return <>
  <div className="eq-head"><h1>Типовой комплект<Help>
   <p>Что отправляем новому магазину перед открытием. Поставьте количество у нужных позиций, у остальных оставьте 0.</p>
   <p>Когда вы создаёте заявку «Новый магазин», она сразу заполнена этим комплектом. Изменения комплекта не затрагивают уже созданные заявки.</p>
   <p>Лимит «Не больше» здесь не действует, кратность упаковки — действует.</p>
  </Help></h1><span className="sp" /><button type="button" className="eq-btn" onClick={onCreate}><SupplyGlyph name="plus" />Заявка новому магазину</button></div>
  <div className="eq-toolbar"><Search value={query} placeholder="Найти позицию" onChange={setQuery} />
   <div className="eq-seg" role="group" aria-label="Показать"><button type="button" className={only ? "" : "on"} aria-pressed={!only} onClick={() => setOnly(false)}>Все позиции</button><button type="button" className={only ? "on" : ""} aria-pressed={only} onClick={() => setOnly(true)}>Только в комплекте</button></div>
   <span className="sp" /><span>В комплекте: <b>{positions(setup.items.filter(i => i.active && i.kit > 0).length)}</b></span></div>
  {!shown.length ? <div className="eq-card eq-empty">{q ? "Ничего не найдено" : only ? "Комплект пуст" : "Позиций пока нет: добавьте их в разделе «Позиции»"}</div>
   : <div className="eq-card eq-tw"><table className="eq-t sp-t"><thead><tr><th>Позиция</th><th>Ед.</th><th className="r">Кратно</th><th className="r">В комплекте</th></tr></thead>
    <tbody>{byCategory(shown, setup, i => i).map(({ category, list }) => [<tr key={`c${category.id}`} className="sp-grp"><td colSpan={4}>{category.name}</td></tr>, ...list.map(i => <tr key={i.id} className={i.kit ? "" : "zero"}>
     <td className="nm"><div className="sp-item"><SupplyThumb item={i} catalog={setup} /><span><b>{i.name}</b></span></div></td><td>{i.unit}</td><td className="r num">{i.pack}</td>
     <td className="r"><Quantity value={i.kit} step={i.pack} label={`В комплекте: ${i.name}`} onSave={v => void save(i, v)} /></td></tr>)])}</tbody></table></div>}
 </>;
}
