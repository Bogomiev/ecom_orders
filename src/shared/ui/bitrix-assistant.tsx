"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

const LOADER = "https://cdn-ru.bitrix24.ru/b24314144/crm/site_button/loader_6_paxpb9.js";
const SCRIPT_ID = "bitrix24-online-assistant";

// The Bitrix24 consultant lives on the home page only: its loader is added on the first visit of the home page, and on
// the other pages (opened from the home page without a reload) the widget is hidden by data-b24 of the html element.
export function BitrixAssistant() {
  const home = usePathname() === "/";
  useEffect(() => {
    document.documentElement.dataset.b24 = home ? "on" : "off";
    if (!home || document.getElementById(SCRIPT_ID)) return;
    const script = document.createElement("script");
    script.id = SCRIPT_ID;
    script.async = true;
    script.src = `${LOADER}?${Math.floor(Date.now() / 60000)}`;
    document.body.appendChild(script);
  }, [home]);
  return null;
}
