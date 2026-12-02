"use client";

import { useTheme } from "@/shared/lib/use-theme";

// One theme for the whole site (the home page, the office services, the instructions): the root layout applies the
// stored theme on every page, whichever page switched it.
export function ThemeSync() {
  useTheme();
  return null;
}
