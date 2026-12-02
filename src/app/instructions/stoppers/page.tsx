import type { Metadata } from "next";
import { StoppersGuide } from "@/features/store-guides";

export const metadata: Metadata = { title: "Инструкция: стопперы — Личный кабинет магазина", description: "Стопперы на акционные товары: проверить и снять" };

// The guide of the task «Стопперы» on a page of its own, as the printed original.
export default function Stoppers() {
  return <StoppersGuide />;
}
