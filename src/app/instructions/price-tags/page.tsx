import type { Metadata } from "next";
import { PriceTagsGuide } from "@/features/store-guides";

export const metadata: Metadata = { title: "Инструкция: печать ценников — Личный кабинет магазина", description: "Печать ценников по заданию «Ценники»" };

// The guide of the task «Ценники» on a page of its own, as the printed original.
export default function PriceTags() {
  return <PriceTagsGuide />;
}
