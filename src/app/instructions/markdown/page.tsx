import type { Metadata } from "next";
import { MarkdownMemo } from "@/features/store-guides";

export const metadata: Metadata = { title: "Памятка: заявка на уценку — Личный кабинет магазина", description: "Уценка товара: отправить на согласование" };

// The memo «Уценка» (one A5 sheet) on a page of its own, as the printed original.
export default function Markdown() {
  return <MarkdownMemo />;
}
