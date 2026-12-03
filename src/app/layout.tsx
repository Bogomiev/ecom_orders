import type { Metadata } from "next";
import { AppVersionUpdater } from "@/shared/ui/app-version-updater";
import { BitrixAssistant } from "@/shared/ui/bitrix-assistant";
import { THEME_BOOT_SCRIPT } from "@/shared/lib/theme-storage";
import { ThemeSync } from "@/shared/ui/theme-sync";
import "./globals.css";

export const metadata: Metadata = {
  referrer: "no-referrer",
  title: "МОЙ МАГАЗИН",
  description: "Order management dashboard for ecommerce teams",
  // On the home screen of an iPhone the site opens without the browser bar, as the manifest asks on Android.
  appleWebApp: { capable: true, title: "Мой магазин", statusBarStyle: "default" }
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
