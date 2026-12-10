import { Suspense } from "react";
import { MerchandiserPage } from "@/screens/merchandiser/merchandiser-page";

// «АРМ товароведа»: the requests of the stores for approval.
export default function Merchandiser() {
  return <Suspense><MerchandiserPage /></Suspense>;
}
