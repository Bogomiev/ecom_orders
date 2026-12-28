"use client";

import { useState } from "react";
import { depths, type GoodsRequest } from "@/entities/goods-request/model";
import { plural } from "@/entities/markdown/model";
import { Drawer } from "../equipment/drawer";
import { Help } from "../equipment/equipment-ui";
import type { RequestsData } from "./use-requests";
import { Icon, Sec, dayWord } from "./request-ui";

// «Настройки»: «Общие» — the days of the finished ones and the automatic approval; «Магазины и менеджеры» — the
// assignment of the stores (shared) and the favourite ones (personal).
export type SettingsTab = "rules" | "stores";
export function SettingsPanel({ tab, data, requests, onTab, onClose }: { tab: SettingsTab; data: RequestsData; requests: GoodsRequest[]; onTab: (t: SettingsTab) => void; onClose: () => void }) {
 const { stores, favorites, settings, managers, me } = data;
 const [who, setWho] = useState<string>("all");
 const [q, setQ] = useState("");
 const [saving, setSaving] = useState("");
 const list = stores?.stores ?? [];
 const of = (k: string) => list.filter(s => k === "all" || (k === "fav" ? favorites.has(s.id) : k === "none" ? s.merchandiser_id === null : s.merchandiser_id === Number(k.slice(1))));
 const chip = (k: string, label: string, cls = "") => <button key={k} type="button" className={`mr-fc${who === k ? " on" : ""}${cls}`} aria-pressed={who === k} onClick={() => setWho(k)}>{label}<span className="n">{of(k).length}</span></button>;
 const needle = q.trim().toLowerCase();
 const shown = of(who).filter(s => !needle || `${s.name} ${s.code}`.toLowerCase().includes(needle));
 const waiting = (id: string) => requests.filter(r => r.store_id === id && r.status === "pending").length;
 const mine = list.filter(s => s.merchandiser_id === me && me > 0).length;
 return <Drawer label="Настройки" onClose={onClose} footer={<button type="button" className="eq-btn" onClick={onClose}>Закрыть</button>}
  title={<>Настройки <Help>{tab === "rules" ? <><p><b>Глубина просмотра</b> — за сколько дней показывать завершённые заявки. Остальные статусы показываются всегда.</p><p><b>Автосогласование</b> — какие заявки RMS согласует сама, настраивается в разделе «Правила и сроки».</p></>
   : <><p>Каждый магазин закрепляется за менеджером отдела — он разбирает заявки этого магазина. Закрепление общее для всех пользователей АРМ.</p><ul><li><b>Менеджер</b> — выберите в списке; магазин без менеджера подсвечен.</li><li><b>Звезда</b> — ваши избранные: магазины, которые вы смотрите вместе со своими, например на время отпуска коллеги. Список избранных личный, другим не виден.</li><li>В заявках в списке магазинов «Мои магазины» — закреплённые за вами и избранные, «Все магазины» — заявки всех магазинов.</li></ul></>}</Help></>}
  head={<div className="eq-seg" role="tablist" aria-label="Раздел настроек"><button type="button" role="tab" aria-selected={tab === "rules"} className={tab === "rules" ? "on" : ""} onClick={() => onTab("rules")}>Общие</button><button type="button" role="tab" aria-selected={tab === "stores"} className={tab === "stores" ? "on" : ""} onClick={() => onTab("stores")}>Магазины и менеджеры</button></div>}>
  {tab === "rules" ? <div className="mr-body">
   <Sec title="Просмотр"><div className="mr-dec box"><div className="mr-row"><span className="mr-lab">Завершённые заявки показывать за последние</span>
    <div className="eq-seg" role="radiogroup" aria-label="Глубина просмотра завершённых">{depths.map(d => <button key={d} type="button" role="radio" aria-checked={settings.depth === d} className={settings.depth === d ? "on" : ""} onClick={() => data.change({ depth: d })}>{d} {dayWord(d)}</button>)}</div></div>
    <span className="mr-note">Более старые завершённые заявки не показываются в списке, но находятся поиском по номеру заявки или документа.</span></div></Sec>
   <Sec title="Автосогласование"><div className="mr-dec box"><span>{data.rules?.on ? "Заявки согласуются по правилам: RMS сама согласует те, у которых подошли причина и условия, остальные решает товаровед." : "Уценку, которую никто не решил за 20 минут, RMS согласует автоматически — она сразу попадает в «Согласованы», проверять её не требуется. Возвраты и списания автоматически не согласуются."}</span>
    <div className="mr-row"><span>Типовые причины, правила автосогласования, варианты уценки и сроки — в разделе «Правила и сроки».</span><span className="sp" /><a className="eq-btn pri" href="?section=shelf-life">Открыть «Правила и сроки»</a></div></div></Sec>
  </div> : <div className="mr-body">
   <Sec title="Закрепление магазинов">
    <div className="mr-fchips">{chip("all", "Все")}{managers.map(m => chip(`m${m.id}`, `${m.name}${m.id === me ? " (вы)" : ""}`))}{chip("none", "Не закреплены", of("none").length ? " wn" : "")}{chip("fav", "★ Избранные")}</div>
    <input type="search" className="eq-inp" placeholder="Найти магазин: название или код" aria-label="Найти магазин" value={q} onChange={e => setQ(e.target.value)} />
    {!stores ? <p role="status" className="dim small">Загрузка…</p> : <div className="eq-tw mr-stt"><table className="eq-t mr-t"><thead><tr><th className="ck" title="Избранные"><Icon name="star" className="mr-sti" /></th><th>Магазин</th><th>Менеджер</th><th className="r">Ждут решения</th></tr></thead>
     <tbody>{shown.length ? shown.map(s => { const f = favorites.has(s.id), w = waiting(s.id); return <tr key={s.id} className={s.merchandiser_id === me ? "mine" : ""}>
      <td className="ck"><button type="button" className={`mr-starb${f ? " on" : ""}`} aria-pressed={f} aria-label={`${f ? "Убрать из избранных" : "Добавить в избранные"}: ${s.name}`} title={f ? "В избранном" : "Добавить в избранные"} onClick={() => data.toggleFavorite(s.id, s.name)}><Icon name="star" /></button></td>
      <td className="nm"><b>{s.name}</b><small>{s.code}{s.merchandiser_id === me && me > 0 ? " · мой" : ""}</small></td>
      <td><select className={`eq-inp mr-sel${s.merchandiser_id === null ? " warnb" : ""}`} aria-label={`Менеджер магазина ${s.name}`} disabled={saving === s.id} value={s.merchandiser_id ?? ""}
       onChange={async e => { setSaving(s.id); await data.assign(s, e.target.value ? Number(e.target.value) : null); setSaving(""); }}>
       <option value="">— не закреплён</option>{managers.map(m => <option key={m.id} value={m.id}>{m.name}{m.id === me ? " (вы)" : ""}</option>)}</select></td>
      <td className="r num">{w || <span className="dim">—</span>}</td></tr>; }) : <tr><td colSpan={4} className="dim">Магазинов нет</td></tr>}</tbody></table></div>}
    <span className="mr-note">За вами — {mine} {plural(mine, "магазин", "магазина", "магазинов")}, в избранном — {favorites.size}. В заявках «Мои магазины» — закреплённые за вами и избранные. Менеджеры — пользователи, которым выдан «АРМ товароведа».</span>
   </Sec>
  </div>}
 </Drawer>;
}
