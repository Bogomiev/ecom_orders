// The pictures of «С начала месяца» and «Рейтинг магазинов» from the «Виджет продаж» prototype, as SVG markup made of
// numbers only (no data of the user goes into it).

// The seller of the small picture of the place: walking up or down the stairs.
function seller(x: number, y: number, walk: boolean) {
 const leg = (a: string, b: string) => `<path d="${a}">${walk ? `<animate attributeName="d" values="${a};${b};${a}" dur=".8s" repeatCount="indefinite"/>` : ""}</path>`;
 return `<g transform="translate(${x},${y})" class="${walk ? "sw-walker" : ""}">
  <g class="sw-lg">${leg("M0 -8 L-2.6 0", "M0 -8 L2.6 0")}${leg("M0 -8 L2.6 0", "M0 -8 L-2.6 0")}</g>
  <path d="M-3.6 -15 h7.2 l.8 8 h-8.8z" fill="#fff" stroke="#c9d3cc" stroke-width=".6"/>
  <path d="M-2.6 -14.5 h5.2 l.6 7 h-6.4z" fill="#009444"/>
  <path d="M3.4 -14 l3.2 3.6" stroke="#f6d2b3" stroke-width="1.8" stroke-linecap="round"/>
  <circle cx="0" cy="-18.6" r="3.6" fill="#f6d2b3"/>
  <path d="M-3.7 -19.4 q0 -4 3.7 -4 q3.7 0 3.7 4z" fill="#009444"/><path d="M1.5 -19.6 h4.4" stroke="#0d3b26" stroke-width="1.2" stroke-linecap="round"/>
  <rect x="-3.7" y="-20.4" width="7.4" height="1" fill="#EF3E2D"/>
  <circle cx="1.4" cy="-18.2" r=".55" fill="#15241b"/>
 </g>`;
}

// The small picture of the place: three stands; in the top three — the podium 2·1·3, below — the stairs of the near
// places, up when the place rose or held, down when it fell; the seller stands on the place of the store.
export function placeArt(place: number, was: number) {
 const stands = place <= 3 ? [{ n: 2, h: 16 }, { n: 1, h: 24 }, { n: 3, h: 10 }]
  : place <= was ? [{ n: place + 1, h: 9 }, { n: place, h: 17 }, { n: place - 1, h: 25 }]
  : [{ n: place - 1, h: 25 }, { n: place, h: 17 }, { n: place + 1, h: 9 }];
 const placed = stands.map((b, i) => ({ ...b, x: 4 + i * 22 }));
 const me = placed.find(b => b.n === place) ?? placed[1];
 return placed.map(b => `<rect x="${b.x}" y="${50 - b.h}" width="20" height="${b.h}" rx="2" class="${b.n === place ? "st on" : "st"}"/><text x="${b.x + 10}" y="${50 - b.h + (b.h > 12 ? 10 : b.h - 2)}" text-anchor="middle" class="sn">${b.n}</text>`).join("")
  + seller(me.x + 10, 50 - me.h, place > 3);
}

const looks = [{ skin: "#f6d2b3", hair: "#6b3e1f" }, { skin: "#e8b48f", hair: "#2b1b12" }, { skin: "#f9dcc4", hair: "#c9772f" }];
// A winner on the podium: the cup up for the 1st, a wave for the 2nd, thumbs up for the 3rd.
function person(x: number, y: number, look: { skin: string; hair: string }, place: number) {
 const medal = place === 1 ? ["#f2b705", "#c58f00"] : place === 2 ? ["#d3dae0", "#8a96a1"] : ["#d4884a", "#a7612a"];
 const arms = place === 1
  ? `<path d="M-24 -86 Q-36 -118 -18 -150" stroke="#fff" stroke-width="11" fill="none" stroke-linecap="round"/>
   <path d="M24 -86 Q36 -118 18 -150" stroke="#fff" stroke-width="11" fill="none" stroke-linecap="round"/>
   <circle cx="-18" cy="-151" r="6" fill="${look.skin}"/><circle cx="18" cy="-151" r="6" fill="${look.skin}"/>
   <g transform="translate(0,-170)"><path d="M-22 -4 h44 l-4 22 h-36z" fill="#f2b705" stroke="#c58f00" stroke-width="2"/><path d="M-22 0 q-12 2 -8 12 q3 4 10 2 M22 0 q12 2 8 12 q-3 4 -10 2" fill="none" stroke="#c58f00" stroke-width="3"/>
    <path d="M-30 -14 l-6 -6 M30 -14 l6 -6 M0 -16 v-8" stroke="#f2b705" stroke-width="3" stroke-linecap="round"/></g>`
  : place === 2
   ? `<path d="M-24 -86 Q-34 -66 -26 -46" stroke="#fff" stroke-width="11" fill="none" stroke-linecap="round"/><circle cx="-26" cy="-44" r="6" fill="${look.skin}"/>
   <g class="sw-wave"><path d="M24 -86 Q44 -100 44 -132" stroke="#fff" stroke-width="11" fill="none" stroke-linecap="round"/><circle cx="44" cy="-136" r="7" fill="${look.skin}"/></g>`
   : `<path d="M24 -86 Q34 -66 26 -46" stroke="#fff" stroke-width="11" fill="none" stroke-linecap="round"/><circle cx="26" cy="-44" r="6" fill="${look.skin}"/>
   <path d="M-24 -86 Q-44 -78 -40 -98" stroke="#fff" stroke-width="11" fill="none" stroke-linecap="round"/>
   <g transform="translate(-40,-104)"><rect x="-6" y="-4" width="12" height="11" rx="4" fill="${look.skin}"/><rect x="-3" y="-15" width="6" height="12" rx="3" fill="${look.skin}"/></g>`;
 return `<g transform="translate(${x},${y}) scale(1.3)"><g class="sw-bob d${place}">
  <ellipse cx="0" cy="1" rx="30" ry="5" fill="rgba(0,0,0,.18)"/>
  <rect x="-15" y="-42" width="11" height="40" rx="5" fill="#2b3a31"/><rect x="4" y="-42" width="11" height="40" rx="5" fill="#2b3a31"/>
  <ellipse cx="-10" cy="-2" rx="10" ry="5" fill="#15241b"/><ellipse cx="10" cy="-2" rx="10" ry="5" fill="#15241b"/>
  <path d="M-26 -38 L-22 -92 Q0 -100 22 -92 L26 -38 Z" fill="#fff" stroke="#d3e0d6" stroke-width="1.5"/>
  <path d="M-18 -36 L-17 -84 Q0 -88 17 -84 L18 -36 Z" fill="#009444"/>
  <path d="M-12 -84 L-8 -96 M12 -84 L8 -96" stroke="#009444" stroke-width="3"/>
  <rect x="-9" y="-56" width="18" height="11" rx="3" fill="#0f7a3d"/>
  ${arms}
  <path d="M-7 -95 L0 -74 M7 -95 L0 -74" stroke="#EF3E2D" stroke-width="4"/>
  <circle cx="0" cy="-70" r="8" fill="${medal[0]}" stroke="${medal[1]}" stroke-width="2"/>
  <text x="0" y="-66.5" text-anchor="middle" font-family="Arial Black,Arial" font-size="9" font-weight="700" fill="${place === 3 ? "#fff" : "#3d2e00"}">${place}</text>
  <rect x="-6" y="-104" width="12" height="10" fill="${look.skin}"/>
  <circle cx="0" cy="-122" r="22" fill="${look.skin}"/>
  <path d="M-22 -124 Q-24 -108 -16 -104 L-15 -122 Z M22 -124 Q24 -108 16 -104 L15 -122 Z" fill="${look.hair}"/>
  <path d="M-23 -128 Q-22 -152 0 -152 Q22 -152 23 -128 Z" fill="#009444"/>
  <rect x="-23" y="-133" width="46" height="6" fill="#EF3E2D"/>
  <path d="M10 -129 Q30 -130 34 -125 Q22 -123 10 -125 Z" fill="#0d3b26"/>
  <ellipse cx="-8" cy="-120" rx="2.6" ry="3.2" fill="#15241b"/><ellipse cx="8" cy="-120" rx="2.6" ry="3.2" fill="#15241b"/>
  <circle cx="-14" cy="-112" r="4" fill="#f59a8b" opacity=".55"/><circle cx="14" cy="-112" r="4" fill="#f59a8b" opacity=".55"/>
  <path d="M-8 -111 Q0 ${place === 1 ? "-101" : "-104"} 8 -111" fill="${place === 1 ? "#8b2a1f" : "none"}" stroke="#8b2a1f" stroke-width="2.4" stroke-linecap="round"/>
 </g></g>`;
}

// The podium of the three best stores with confetti (viewBox 0 -40 600 370).
export function podiumArt() {
 const cols = [{ x: 120, h: 84, p: 2, c: "#0f7a3d" }, { x: 300, h: 112, p: 1, c: "#009444" }, { x: 480, h: 62, p: 3, c: "#0d6b38" }], base = 330;
 const colors = ["#EF3E2D", "#f2b705", "#009444", "#7fe0a6", "#ffffff", "#EF3E2D"];
 let confetti = "", blocks = "", people = "";
 for (let i = 0; i < 34; i++) {
  const x = (i * 97) % 600, dur = (4 + (i * 37) % 50 / 10).toFixed(1), delay = (-(i * 53) % 60 / 10).toFixed(1);
  confetti += `<rect class="sw-conf" x="${x}" y="-40" width="${4 + i % 4}" height="${7 + i % 3}" rx="1.5" fill="${colors[i % 6]}" style="animation-duration:${dur}s;animation-delay:${delay}s;transform-box:fill-box;transform-origin:center" opacity=".85"/>`;
 }
 for (const c of cols) {
  const top = base - c.h;
  blocks += `<rect x="${c.x - 85}" y="${top}" width="170" height="${c.h}" rx="6" fill="${c.c}"/><rect x="${c.x - 85}" y="${top}" width="170" height="10" rx="5" fill="rgba(255,255,255,.18)"/>
   <text x="${c.x}" y="${top + Math.min(c.h - 14, 72)}" text-anchor="middle" font-family="Arial Black,Arial" font-weight="700" font-size="${c.p === 1 ? 54 : 44}" fill="#fff" opacity=".95">${c.p}</text>`;
  people += person(c.x, top, looks[c.p - 1], c.p);
 }
 return `<defs><radialGradient id="sw-spot" cx="50%" cy="20%" r="70%"><stop offset="0" stop-color="#fff6cc"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient></defs>
  <ellipse cx="300" cy="120" rx="260" ry="150" fill="url(#sw-spot)"/><g>${confetti}</g><rect x="0" y="${base - 2}" width="600" height="4" fill="#d3e0d6"/>${blocks}${people}`;
}
