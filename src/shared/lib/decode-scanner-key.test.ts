import { describe, expect, it } from "vitest";
import { decodeScannerKey } from "./decode-scanner-key";
import { formatScannedMark } from "./format-scanned-mark";

function decode(key: string, code: string, shiftKey = false, ctrlKey = false) {
  return decodeScannerKey({ key, code, shiftKey, ctrlKey, altKey: false, metaKey: false });
}

describe("decodeScannerKey", () => {
  it("uses the key position and Shift to distinguish scanner punctuation", () => {
    expect(decode(".", "Slash")).toBe("/");
    expect(decode(",", "Slash", true)).toBe("?");
    expect(decode("ю", "Period")).toBe(".");
    expect(decode("Ю", "Period", true)).toBe(">");
    expect(decode("+", "Equal", true)).toBe("+");
    expect(decode("=", "Equal")).toBe("=");
    expect(decode("№", "Digit3", true)).toBe("#");
    expect(decode("Ш", "KeyI", true)).toBe("I");
    expect(decode("Control", "ControlLeft", false, true)).toBeUndefined();
    expect(decode("ъ", "BracketRight")).toBe("]");
  });

  it.each(["]", "ъ"])("passes scanner GS through to the formatter with key %s", (key) => {
    const gs = decode(key, "BracketRight", false, true);
    const slash = decode(".", "Slash");
    expect(gs).toBe("\x1d");
    expect(formatScannedMark(`010468109685005021B>Kok${gs}91EE12${gs}92Ab${slash}Cd=`))
      .toBe("(01)04681096850050(21)B>Kok(91)EE12(92)Ab/Cd=");
  });
});
