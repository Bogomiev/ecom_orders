import type { MetadataRoute } from "next";

// The site added to the home screen of a phone opens as an app: without the address bar of the browser
// (display «standalone»; «fullscreen» would hide the clock and the battery of the phone too).
export default function manifest(): MetadataRoute.Manifest {
 return {
  name: "МОЙ МАГАЗИН",
  short_name: "Мой магазин",
  start_url: "/",
  scope: "/",
  display: "standalone",
  background_color: "#eef1f6",
  theme_color: "#eef1f6",
  icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
 };
}
