"use client";

import { useEffect, useRef, useState } from "react";
import { loadMotivationCards } from "@/entities/motivation/api";
import { byEarn, period, rub, sameSeller, type MotCard, type MotCards } from "@/entities/motivation/model";
import { AwardIcon, MotCardView, MotDetailsBody, MotFileView } from "@/entities/motivation/ui";
import { useCurrentSeller } from "@/entities/seller";
import { Dialog } from "@/shared/ui/dialog";
import { podiumArt } from "./month-art";
import "./rating.css";
import "./motivation-widget.css";

// The actions change seldom: asked again every 10 minutes and on coming back to the tab; the cards turn every 6 seconds.
const refreshEvery = 600_000;
const turnEvery = 6_000;

// «Мотивационные акции» (from the «Виджет продаж» prototype): the actions of the office for this store under the sales —
// a card each, they turn by themselves (not under the mouse or with a window open); «Подробнее» — the conditions and the
// products with the pay of the store's group, «итоги» — the best sellers after the action. «Мой результат» — by the
// receipts of the current seller.
export function MotivationWidget({ storeId }: { storeId: string }) {
 const seller = useCurrentSeller();
 const name = seller?.name ?? "";
 const [data, setData] = useState<MotCards | null>(null);
 const [index, setIndex] = useState(0);
 const [open, setOpen] = useState<{ card: MotCard; what: "more" | "results" } | null>(null);
 const hover = useRef(false);
 useEffect(() => {
  let active = true;
  let asked = 0;
  // A failed refresh keeps the cards shown: the widget is not worth an error on the dashboard.
  const load = () => { asked = Date.now(); loadMotivationCards(storeId, name).then(v => { if (active) setData(v); }, () => undefined); };
  load();
  const timer = setInterval(load, refreshEvery);
  const visible = () => { if (document.visibilityState === "visible" && Date.now() - asked > 60_000) load(); };
  document.addEventListener("visibilitychange", visible);
  return () => { active = false; clearInterval(timer); document.removeEventListener("visibilitychange", visible); };
 }, [storeId, name]);
 const count = data?.cards.length ?? 0;
 useEffect(() => {
  if (count < 2 || open) return;
  const timer = setInterval(() => { if (!hover.current && document.visibilityState === "visible") setIndex(i => (i + 1) % count); }, turnEvery);
  return () => clearInterval(timer);
 }, [count, open, index]);
 if (!data || !count) return null;
 const k = index % count;
 const card = data.cards[k];
 return <div className="mwg" aria-label="Мотивационные акции" onMouseEnter={() => { hover.current = true; }} onMouseLeave={() => { hover.current = false; }}>
  <MotCardView key={card.id} card={card} today={data.today} count={count} index={k} onPick={setIndex}
   onMore={() => setOpen({ card, what: "more" })} onResults={() => setOpen({ card, what: "results" })} />
  {open && (open.what === "more" ? <DetailsDialog card={open.card} onClose={() => setOpen(null)} /> : <ResultsDialog card={open.card} seller={name} onClose={() => setOpen(null)} />)}
 </div>;
}

function Head({ card, sub, onClose }: { card: MotCard; sub: string; onClose: () => void }) {
 return <div className="sw-rt-head">
  <div className="sw-rt-ic" aria-hidden="true"><AwardIcon /></div>
  <div className="sw-rt-tt" id="mwd-title">{card.name}<small>{sub}</small></div>
  <button type="button" className="sw-rt-x" aria-label="Закрыть" onClick={onClose}>×</button>
 </div>;
}

// «Подробнее»: the conditions of the action for this store.
function DetailsDialog({ card, onClose }: { card: MotCard; onClose: () => void }) {
 return <Dialog ariaLabelledBy="mwd-title" onClose={onClose} className="sw-rt mwd">
  <Head card={card} sub={`${period(card.from, card.to)}${card.group ? ` · группа «${card.group}»` : ""}`} onClose={onClose} />
  <div className="sw-rt-body mwd-body"><MotDetailsBody card={card} /></div>
 </Dialog>;
}

// «Итоги»: the podium of the three best sellers and the list (or the top 10), the seller's own row marked; or the file of
// the office.
function ResultsDialog({ card, seller, onClose }: { card: MotCard; seller: string; onClose: () => void }) {
 const r = card.results;
 const rows = r?.rows.slice().sort(byEarn) ?? [];
 const top = r?.template === "top";
 const list = top ? rows.slice(0, 10) : rows;
 const me = rows.findIndex(v => sameSeller(v.seller, seller));
 const max = rows[0]?.earn || 1;
 const listRef = useRef<HTMLDivElement>(null);
 return <Dialog ariaLabelledBy="mwd-title" onClose={onClose} className="sw-rt">
  <Head card={card} sub={`Итоги · ${period(card.from, card.to)}`} onClose={onClose} />
  <div className="sw-rt-body">
   {!r ? <p className="sw-rt-empty">Итогов пока нет.</p>
    : r.mode === "file" ? r.file ? <div className="mwd-file"><MotFileView file={r.file} /></div> : <p className="sw-rt-empty">Итогов пока нет.</p>
    : !rows.length ? <p className="sw-rt-empty">Итогов пока нет.</p> : <>
     {!top && <div className="sw-rt-stage"><div className="sw-rt-stage-t">Лучшие продавцы акции</div>
      <div className="sw-rt-pod"><svg className="sw-rt-podium" viewBox="0 -40 600 370" role="img" aria-label="Пьедестал: три лучших продавца" dangerouslySetInnerHTML={{ __html: podiumArt() }} /></div>
      <div className="sw-rt-names">{[1, 0, 2].map(i => { const v = rows[i]; return <div key={i} className={`sw-rt-nm p${i + 1}`}>
       <div className="pl">{i + 1} место</div><div className="who">{v?.seller ?? "—"}</div><div className="pc">{v ? `+${rub(v.earn)} ₽` : ""}</div><div className="where">{v?.store ?? ""}</div></div>; })}</div>
     </div>}
     {me >= 0 && <button type="button" className="sw-rt-mine" onClick={() => listRef.current?.querySelector(".me")?.scrollIntoView({ block: "center", behavior: "smooth" })}>
      Вы — <b>{me + 1} место</b> из {rows.length}, доплата {rub(rows[me].earn)} ₽{(!top || me < 10) && <> <u>Показать в списке</u></>}</button>}
     {top && <div className="sw-rt-count">Топ-10 продавцов из {rows.length}</div>}
     <div className="sw-rt-list" ref={listRef}>{list.map((v, i) => { const mine = i === me; return <div key={i} className={`sw-rt-row${mine ? " me" : ""}`}>
      <span className={`sw-rt-rk${i < 3 ? ` g${i + 1}` : ""}`}>{i + 1}</span>
      <span className="sw-rt-main"><span className="sw-rt-n">{v.seller}{mine && <span className="sw-rt-you">вы</span>}</span><span className="sw-rt-bar"><i style={{ width: `${Math.max(3, v.earn / max * 100).toFixed(1)}%` }} /></span></span>
      <span className="sw-rt-val"><b>+{rub(v.earn)} ₽</b><small>{v.store}</small></span>
     </div>; })}</div>
    </>}
  </div>
 </Dialog>;
}
