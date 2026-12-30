"use client";

import { motivationFileURL } from "./api";
import { autoSub, dayWord, daysBetween, isDark, payText, rub, shortDate, type MotCard, type MotFile } from "./model";
import "./motivation.css";

const award = "<circle cx=\"12\" cy=\"9\" r=\"6\"/><path d=\"M8.5 14 7 22l5-3 5 3-1.5-8\"/>";
// The icon of the actions.
export function AwardIcon() {
 // The markup is a constant.
 return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: award }} />;
}

// The chip of a card: «итоги ›» (opens the results), «с 01.12» before the start or «ещё N дней».
function Chip({ card, today, onResults }: { card: MotCard; today: string; onResults?: () => void }) {
 if (card.state === "results") return <button type="button" className="mw-c res" title="Открыть итоги" onClick={onResults}>итоги ›</button>;
 if (!card.show.left) return null;
 if (card.from > today) return <span className="mw-c">с {shortDate(card.from)}</span>;
 return <span className="mw-c">ещё {dayWord(daysBetween(today, card.to) + 1)}</span>;
}

// An action on the screen of the seller (the widget «Мотивационные акции»): the picture or the name, the line under it,
// the result of the seller, «Подробнее» and the dots of the other actions.
export function MotCardView({ card, today, count = 1, index = 0, onPick, onMore, onResults }: {
 card: MotCard; today: string; count?: number; index?: number; onPick?: (i: number) => void; onMore?: () => void; onResults?: () => void;
}) {
 const tone = isDark(card.background) ? " mdk" : card.background ? " mlt" : "";
 const sub = card.sub.trim() || autoSub(card.items.map(i => ({ unit: i.unit, pays: [i.pay] })));
 const chip = <Chip card={card} today={today} onResults={onResults} />;
 return <div className={`mw${tone}`} style={card.background ? { background: card.background } : undefined}>
  {card.image && <div className="mw-img">
   {/* The picture of the action is a file of RMS (no optimization of Next for it). */}
   {/* eslint-disable-next-line @next/next/no-img-element */}
   <img src={motivationFileURL(card.image)} alt={card.name} />
   {!card.show.name && chip}
  </div>}
  {card.show.name ? <div className="mw-h"><span className="mw-i"><AwardIcon /></span><b className="mw-n" title={card.name}>{card.name}</b>{chip}</div>
   : !card.image ? <div className="mw-h"><span className="mw-sp" />{chip}</div> : null}
  {card.show.pay && <div className="mw-s" title={sub}>{sub}</div>}
  {card.show.my && card.mine && (card.state === "results"
   ? <div className="mw-me">Ваша доплата <b className="g">{rub(card.mine.earn)} ₽</b></div>
   : <div className="mw-me">Вы продали на <b>{rub(card.mine.sum)} ₽</b> · доплата <b className="g">{rub(card.mine.earn)} ₽</b></div>)}
  <div className="mw-f">
   <button type="button" className="mw-more" onClick={onMore}>Подробнее ›</button>
   {count > 1 && <span className="mw-dots">{Array.from({ length: count }, (_, i) => <button key={i} type="button" className={i === index ? "on" : ""} aria-label={`Акция ${i + 1} из ${count}`} onClick={() => onPick?.(i)} />)}</span>}
  </div>
 </div>;
}

// A file of an action: a picture, a PDF or an HTML page (in a sandbox, no scripts); anything else — a link.
export function MotFileView({ file, className = "" }: { file: MotFile; className?: string }) {
 const url = motivationFileURL(file);
 // eslint-disable-next-line @next/next/no-img-element
 if (file.type.startsWith("image/")) return <img className={`mf-img ${className}`} src={url} alt={file.name} />;
 if (file.type === "application/pdf") return <iframe className={`mf-frame ${className}`} src={url} title={file.name} />;
 if (file.type === "text/html") return <iframe className={`mf-frame ${className}`} src={url} title={file.name} sandbox="" />;
 return <a className="mf-link" href={url} target="_blank" rel="noreferrer">{file.name}</a>;
}

// «Подробнее»: the picture, the note and the products with the pay of the group of the store, or the file of the action.
export function MotDetailsBody({ card }: { card: MotCard }) {
 if (card.details === "file") return card.details_file ? <MotFileView file={card.details_file} /> : <div className="mf-empty">Файл не загружен</div>;
 return <>
  {/* eslint-disable-next-line @next/next/no-img-element */}
  {card.image && <div className="md-ban" style={card.background ? { background: card.background } : undefined}><img src={motivationFileURL(card.image)} alt="" /></div>}
  {card.note.trim() && <p className="md-txt">{card.note}</p>}
  {card.items.length ? <table className="md-tab"><thead><tr><th>Товар</th><th className="r">Доплата продавцу</th></tr></thead>
   <tbody>{card.items.map(i => <tr key={i.code + i.name}><td><span className="a">{i.code}</span>{i.name}</td><td className="r"><b>{payText(i.pay, i.unit)}{i.unit === "pct" && i.pay > 0 && " от суммы"}</b></td></tr>)}</tbody></table>
   : <div className="mf-empty">Товаров пока нет</div>}
  {card.mine && <div className="md-me">Ваш результат: продано на <b>{rub(card.mine.sum)} ₽</b>, доплата <b>{rub(card.mine.earn)} ₽</b></div>}
 </>;
}
