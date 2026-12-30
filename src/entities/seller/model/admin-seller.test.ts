import { beforeEach, describe, expect, it } from "vitest";
import { dropAdminSeller, isAdminSeller, sellerProblem } from "./admin-seller";
import { getStoredCurrentSeller, setStoredCurrentSeller } from "./current-seller";

const values = new Map<string, string>();
Object.defineProperty(globalThis, "window", { configurable: true, value: { dispatchEvent: () => true, localStorage: {
  getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => values.set(key, value), removeItem: (key: string) => values.delete(key)
} } });
const signIn = (user: unknown) => values.set("ecom-orders-user", JSON.stringify(user));
const admin = { id: "admin-7", name: "Проверка", userId: "" }, seller = { id: "1", name: "Соколов А.В.", userId: "seller-1" };

describe("admin as a seller", () => {
  beforeEach(() => values.clear());

  it("админ остаётся продавцом, пока сам вошёл на устройстве", () => {
    signIn({ id: 7, role: "admin" });
    setStoredCurrentSeller(admin);
    dropAdminSeller();
    expect(getStoredCurrentSeller()).toEqual(admin);
    for (const user of [{ id: 8, role: "admin" }, { id: 9, role: "seller" }, null]) {
      signIn(user);
      setStoredCurrentSeller(admin);
      dropAdminSeller();
      expect(getStoredCurrentSeller()).toBeNull();
    }
    setStoredCurrentSeller(seller);
    dropAdminSeller();
    expect(getStoredCurrentSeller()).toEqual(seller);
  });

  it("для документов 1С нужен её пользователь", () => {
    expect([isAdminSeller(admin), isAdminSeller(seller), isAdminSeller(null)]).toEqual([true, false, false]);
    expect(sellerProblem(null)?.title).toBe("Не выбран продавец!");
    expect(sellerProblem(seller)).toBeNull();
    expect(sellerProblem(admin)?.text).toContain("Пользователь системы");
    expect(sellerProblem({ ...seller, userId: "" })?.text).toContain("заведён без неё");
    expect(sellerProblem({ ...admin, userId: "user-1c" })).toBeNull();
  });
});
