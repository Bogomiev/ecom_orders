import type { Metadata } from "next";
import { AppVersionUpdater } from "@/shared/ui/app-version-updater";
import { BitrixAssistant } from "@/shared/ui/bitrix-assistant";
import { THEME_BOOT_SCRIPT } from "@/shared/lib/theme-storage";
import { ThemeSync } from "@/shared/ui/theme-sync";
import "./globals.css";

export const metadata: Metadata = {
  referrer: "no-referrer",
  title: "МОЙ МАГАЗИН",
  description: "Order management dashboard for ecommerce teams"
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ru" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body>
        <ThemeSync />
        <AppVersionUpdater />
        {children}
        <BitrixAssistant />
      </body>
    </html>
  );
}
