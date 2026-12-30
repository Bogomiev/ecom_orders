// Prints a piece of HTML with its own styles in a hidden frame; done(false) when the browser does not open printing. The markup
// is made by the caller, who escapes the data in it.
export function printHtml(html: string, css: string, title: string, done: (ok: boolean) => void = () => {}) {
 const frame = document.createElement("iframe");
 frame.title = title;
 frame.style.cssText = "position:fixed;width:0;height:0;border:0";
 document.body.appendChild(frame);
 const doc = frame.contentDocument, target = frame.contentWindow;
 if (!doc || !target) { frame.remove(); done(false); return; }
 doc.open();
 doc.write(`<!doctype html><html lang="ru"><head><title></title><style>html{background:#fff;color-scheme:light}${css}</style></head><body>${html}</body></html>`);
 doc.close();
 doc.title = title;
 let finished = false;
 const finish = (ok: boolean) => { if (finished) return; finished = true; window.removeEventListener("focus", back); frame.remove(); done(ok); };
 const back = () => finish(true);
 target.addEventListener("afterprint", () => finish(true), { once: true });
 try { target.focus(); target.print(); window.addEventListener("focus", back, { once: true }); } catch { finish(false); }
}
