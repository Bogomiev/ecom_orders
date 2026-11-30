// Photos are shrunk in the browser before upload: the longer side to 1600 px, JPEG — a phone photo of several MB
// becomes a few hundred KB, enough to read the dates on a package.
const maxSide = 1600;

function loadImage(file: Blob): Promise<HTMLImageElement> {
 return new Promise((resolve, reject) => {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
  img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Не удалось открыть фото")); };
  img.src = url;
 });
}
// The photo as base64 JPEG (without the data: prefix).
export async function preparePhoto(file: Blob): Promise<string> {
 const img = await loadImage(file);
 const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
 const canvas = document.createElement("canvas");
 canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
 canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
 const ctx = canvas.getContext("2d");
 if (!ctx) throw new Error("Не удалось подготовить фото");
 ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
 const data = canvas.toDataURL("image/jpeg", 0.82);
 return data.slice(data.indexOf(",") + 1);
}
// Phones and tablets: the camera is at hand, so a photo is required and a comment optional (as on the prototype).
export function isTouchDevice() { return typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches; }
