import { describe, expect, it } from "vitest";
import { credentialsText, loginLink, newPin, newToken } from "./user-credentials";

describe("user credentials", () => {
 it("makes a token and a PIN", () => {
  expect(newToken(a => a.fill(171))).toBe("ab".repeat(16));
  expect(newToken()).toMatch(/^[0-9a-f]{32}$/);
  let call = 0;
  expect(newPin(a => { a.set(call++ ? [3, 4, 5, 6, 7, 8, 9, 0] : [255, 251, 12, 249, 0, 255, 250, 251]); return a; })).toBe("29034");
  expect(newPin()).toMatch(/^\d{5}$/);
 });
 it("puts the link and the PIN on two lines", () => {
  expect(loginLink("https://shop.test", "a b")).toBe("https://shop.test/?user_token=a+b");
  expect(credentialsText("https://shop.test", "tok", "01234")).toBe("https://shop.test/?user_token=tok\nПИН: 01234");
  expect(credentialsText("https://shop.test", "tok", null)).toBe("https://shop.test/?user_token=tok");
 });
});
