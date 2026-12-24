"use client";

import QRCode from "qrcode";
import { supplyPhotoURL } from "./api";
import { S, shortDay, supplyStatuses, type SupplyCatalog, type SupplyIcon, type SupplyItem, type SupplyRequest } from "./model";
import "./supply.css";

// The icons of the categories; the markup is a constant of the icon set.
export const supplyIcons: Record<SupplyIcon, [string, string]> = {
 pen: ["Ручка", "<path d=\"M4 20l1-5L16 4l4 4L9 19z\"/><path d=\"M13.5 6.5l4 4\"/>"],
 paper: ["Лист", "<path d=\"M6 3h8l4 4v14H6z\"/><path d=\"M14 3v4h4M9 12h6M9 16h6\"/>"],
 spray: ["Моющее средство", "<path d=\"M8 21v-9l2-3h4l2 3v9z\"/><path d=\"M11 9V4h5l2 2M11 4H8\"/>"],
 broom: ["Метла", "<path d=\"M19 3l-8 8\"/><path d=\"M8 10l6 6-3 5H4c2-3 2-7 4-11z\"/>"],
 roll: ["Рулон", "<ellipse cx=\"8\" cy=\"9\" rx=\"4\" ry=\"6\"/><path d=\"M8 3h8c2.2 0 4 2.7 4 6v12h-8V9\"/><circle cx=\"8\" cy=\"9\" r=\"1\"/>"],
 wear: ["Одежда", "<path d=\"M8 3L3 7l2 4 2-1v11h10V10l2 1 2-4-5-4c-1 2-7 2-8 0z\"/>"],
 box: ["Коробка", "<path d=\"M3 8l9-5 9 5v8l-9 5-9-5z\"/><path d=\"M3 8l9 5 9-5M12 13v8\"/>"],
};
export function SupplyIconView({ icon }: { icon: SupplyIcon }) {
 return <svg className="sup-ic" viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: (supplyIcons[icon] ?? supplyIcons.box)[1] }} />;
}

const glyphs = {
 search: "<circle cx=\"11\" cy=\"11\" r=\"7\"/><path d=\"M20 20l-3.5-3.5\"/>",
 plus: "<path d=\"M12 5v14M5 12h14\"/>",
 close: "<path d=\"M6 6l12 12M18 6L6 18\"/>",
 print: "<path d=\"M7 8V3h10v5M7 17H4V8h16v9h-3\"/><path d=\"M7 14h10v7H7z\"/>",
 truck: "<path d=\"M2 6h12v11H2zM14 10h4l4 4v3h-8z\"/><circle cx=\"6.5\" cy=\"18\" r=\"2\"/><circle cx=\"17.5\" cy=\"18\" r=\"2\"/>",
 edit: "<path d=\"M4 20l1-5L16 4l4 4L9 19z\"/>",
 grid: "<rect x=\"4\" y=\"4\" width=\"6\" height=\"6\" rx=\"1\"/><rect x=\"14\" y=\"4\" width=\"6\" height=\"6\" rx=\"1\"/><rect x=\"4\" y=\"14\" width=\"6\" height=\"6\" rx=\"1\"/><rect x=\"14\" y=\"14\" width=\"6\" height=\"6\" rx=\"1\"/>",
 qr: "<path d=\"M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM18 14h2M14 18v2\"/>",
 back: "<path d=\"M15 5l-7 7 7 7\"/>",
 check: "<path d=\"M5 12.5l4.5 4.5L19 7.5\"/>",
 chevron: "<path d=\"M9 5l7 7-7 7\"/>",
} as const;
export function SupplyGlyph({ name }: { name: keyof typeof glyphs }) {
 return <svg className="sup-ic" viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: glyphs[name] }} />;
}

// The photo of a position or, without one, the icon of its category. src — a photo chosen but not saved yet.
export function SupplyThumb({ item, catalog, src }: { item: Pick<SupplyItem, "id" | "photo" | "category_id">; catalog: SupplyCatalog; src?: string }) {
 const url = src ?? (item.photo ? supplyPhotoURL(item) : "");
 // The photos are small squares of RMS, no optimization of Next for them.
 // eslint-disable-next-line @next/next/no-img-element
 return <span className="sup-th">{url ? <img src={url} alt="" loading="lazy" /> : <SupplyIconView icon={catalog.categories.find(c => c.id === item.category_id)?.icon ?? "box"} />}</span>;
}

// The way of a request by its statuses with their days.
export function SupplyPath({ request }: { request: SupplyRequest }) {
 return <ol className="sup-path">{supplyStatuses.map((name, i) => <li key={name} className={i < request.status ? "ok" : i === request.status ? "cur" : ""} aria-current={i === request.status ? "step" : undefined}>
  {name}<small>{i <= request.status && request.dates[i] ? shortDay(request.dates[i]) : "\u00a0"}</small></li>)}</ol>;
}
export function SupplyStatus({ request }: { request: SupplyRequest }) {
 return <span className={`sup-st s${request.gone ? "x" : request.status}`}>{request.gone && request.status === S.new ? "Не оформлена" : supplyStatuses[request.status]}</span>;
}

// The QR of a number: version 1, the highest correction (a marker on a box gets scuffed), digits only.
export function SupplyQR({ code }: { code: string }) {
 const { size, data } = QRCode.create(code, { errorCorrectionLevel: "H" }).modules;
 let path = "";
 for (let i = 0; i < data.length; i++) if (data[i]) path += `M${i % size + 4} ${Math.floor(i / size) + 4}h1v1h-1z`;
 return <svg className="qr" viewBox={`0 0 ${size + 8} ${size + 8}`} shapeRendering="crispEdges" role="img" aria-label={`QR ${code}`}><path d={path} /></svg>;
}
