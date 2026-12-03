import { describe, expect, it } from "vitest";
import { isClosedStore, openStores } from "./closed-store";

describe("closed stores", () => {
 it("are the stores whose names start with «ЯЯЯ»", () => {
  expect(["ЯЯЯ_8061_Куусинена", " яяя_старый", "56_Астраханский", "Магазин ЯЯЯ"].map(isClosedStore)).toEqual([true, true, false, false]);
  expect(openStores([{ name: "ЯЯЯ_1" }, { name: "02_Первая" }])).toEqual([{ name: "02_Первая" }]);
 });
});
