import { Suspense } from "react";
import { MerchandiserPage } from "@/screens/merchandiser/merchandiser-page";

// Rendered on request: the router of Next keys a prerendered page without its ?query, so a link to another section
// (or to the page itself) went back to the section the page was first opened on.
export const dynamic = "force-dynamic";

// «АРМ товароведа»: the requests of the stores for approval.
export default function Merchandiser() {
  return <Suspense><MerchandiserPage /></Suspense>;
}
