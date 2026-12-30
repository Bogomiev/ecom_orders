import { distanceText, orientNames, type PhotoRule } from "./model";
import "./photo-report.css";

const icons = {
 photo: <><path d="M4 7h3.5L9 4.5h6L16.5 7H20a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z" /><circle cx="12" cy="13" r="3.8" /></>,
 v: <><rect x="7" y="2.5" width="10" height="19" rx="2.2" /><path d="M11 18.5h2" /></>,
 h: <><rect x="2.5" y="7" width="19" height="10" rx="2.2" /><path d="M18.5 11v2" /></>,
 distance: <><path d="M3 6v12M21 6v12M6 12h12" /><path d="M9 9l-3 3 3 3M15 9l3 3-3 3" /></>,
 back: <path d="M15 5l-7 7 7 7" />,
 next: <path d="M9 5l7 7-7 7" />,
 close: <path d="M6 6l12 12M18 6L6 18" />,
 again: <path d="M20 11a8 8 0 1 0-2.3 6M20 5v6h-6" />,
 comment: <path d="M4 5h16v11H9l-5 4z" />,
 alert: <><path d="M12 4l9 16H3z" /><path d="M12 10v5M12 17.6v.1" /></>,
 check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
} as const;
export const PhotoIcon = ({ name }: { name: keyof typeof icons }) => <svg className="ph-ic" viewBox="0 0 24 24" aria-hidden="true">{icons[name]}</svg>;

const Part = ({ icon, title, value }: { icon: keyof typeof icons; title: string; value: string }) => <span title={`${title}: ${value.toLowerCase()}`} aria-label={`${title}: ${value.toLowerCase()}`}><PhotoIcon name={icon} />{value}</span>;
// How to shoot: the number of photos, the position of the phone and the distance.
export function PhotoSpec({ rule, frames, long }: { rule?: Pick<PhotoRule, "orient" | "dist_from" | "dist_to">; frames?: number; long?: boolean }) {
 const distance = rule ? distanceText(rule) : "";
 return <span className="ph-spec">{frames !== undefined && <Part icon="photo" title="Количество фото" value={long ? `${frames} фото` : String(frames)} />}{rule?.orient && <Part icon={rule.orient} title="Положение телефона" value={orientNames[rule.orient]} />}{distance && <Part icon="distance" title="Расстояние" value={distance} />}</span>;
}
// A photo of a report or an example; the lists load what is on the screen.
export function Picture({ src, alt = "", className, lazy }: { src: string; alt?: string; className?: string; lazy?: boolean }) {
 // eslint-disable-next-line @next/next/no-img-element
 return <img src={src} alt={alt} className={className} loading={lazy ? "lazy" : undefined} />;
}
