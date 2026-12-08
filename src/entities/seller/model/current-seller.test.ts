import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  CURRENT_SELLER_TTL_HOURS,
  isSellerActivityDue,
  markSellerActivitySent,
  sellerExpiresAt,
  getStoredCurrentSeller,
  getStoredSellerSelection,
  isSellerSelectionReported,
  markSellerSelectionReported,
  setStoredCurrentSeller
} from "./current-seller";

const seller = { id: "1", name: "Соколов А.В.", userId: "seller-1" };
const values = new Map<string, string>();
Object.defineProperty(globalThis, "window", {
  configurable: true,
  value: {
    dispatchEvent: () => true,
    localStorage: {
      clear: () => values.clear(),
      getItem: (key: string) => values.get(key) ?? null,
      removeItem: (key: string) => values.delete(key),
      setItem: (key: string, value: string) => values.set(key, value)
    }
  }
});

describe("current seller storage", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.useRealTimers();
  });

  it("возвращает выбранного продавца до истечения TTL", () => {
    expect(CURRENT_SELLER_TTL_HOURS).toBe(16);
    setStoredCurrentSeller(seller);
    expect(getStoredCurrentSeller()).toEqual(seller);
  });

  it("удаляет продавца после истечения TTL", () => {
    vi.useFakeTimers();
    setStoredCurrentSeller(seller);
    vi.advanceTimersByTime((CURRENT_SELLER_TTL_HOURS + 1) * 60 * 60 * 1000);
    expect(getStoredCurrentSeller()).toBeNull();
  });

  it("сбрасывает продавца в 23:30 дня скана", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 8, 18, 0));
    setStoredCurrentSeller(seller);
    vi.setSystemTime(new Date(2026, 11, 8, 23, 29));
    expect(getStoredCurrentSeller()).toEqual(seller);
    vi.setSystemTime(new Date(2026, 11, 8, 23, 31));
    expect(getStoredCurrentSeller()).toBeNull();
    // A scan after 23:30 lasts till 23:30 of the next day, at most 16 hours.
    expect(sellerExpiresAt(new Date(2026, 11, 8, 23, 40).getTime())).toBe(new Date(2026, 11, 9, 15, 40).getTime());
    expect(sellerExpiresAt(new Date(2026, 11, 9, 8, 0).getTime())).toBe(new Date(2026, 11, 9, 23, 30).getTime());
  });

  it("отправляет активность продавца не чаще раза в 5 минут", () => {
    const at = Date.parse("2026-12-08T10:00:00Z");
    expect(isSellerActivityDue("1", at)).toBe(true);
    markSellerActivitySent("1", at);
    expect([isSellerActivityDue("1", at + 60_000), isSellerActivityDue("1", at + 5 * 60_000), isSellerActivityDue("2", at + 60_000)]).toEqual([false, true, true]);
  });

  it("помнит, что выбор продавца уже отправлен, и новый выбор отправляет снова", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-07T09:48:00Z"));
    setStoredCurrentSeller(seller);
    const selection = getStoredSellerSelection()!;
    expect(selection).toEqual({ seller, selectedAt: "2026-12-07T09:48:00.000Z" });
    expect(isSellerSelectionReported(selection)).toBe(false);
    markSellerSelectionReported(selection);
    expect(isSellerSelectionReported(getStoredSellerSelection()!)).toBe(true);
    vi.setSystemTime(new Date("2026-12-07T12:00:00Z"));
    setStoredCurrentSeller(seller);
    expect(isSellerSelectionReported(getStoredSellerSelection()!)).toBe(false);
  });
});
