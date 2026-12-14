const US_PUNCTUATION = new Map([
  ["Backquote", "`~"],
  ["Minus", "-_"],
  ["Equal", "=+"],
  ["BracketLeft", "[{"],
  ["BracketRight", "]}"],
  ["Backslash", "\\|"],
  ["Semicolon", ";:"],
  ["Quote", "'\""],
  ["Comma", ",<"],
  ["Period", ".>"],
  ["Slash", "/?"]
]);

const US_SHIFTED_DIGITS = ")!@#$%^&*(";

type ScannerKey = Pick<KeyboardEvent, "key" | "code" | "shiftKey" | "ctrlKey" | "altKey" | "metaKey">;

export function decodeScannerKey(event: ScannerKey): string | undefined {
  const { key, code, shiftKey, ctrlKey, altKey, metaKey } = event;
  if (altKey || metaKey) return undefined;
  if (ctrlKey) return code === "BracketRight" && !shiftKey ? "\x1d" : undefined;
  if (key.length !== 1) return undefined;

  if (/^Key[A-Z]$/.test(code)) {
    const letter = code[3];
    return shiftKey ? letter : letter.toLowerCase();
  }
  if (/^Digit[0-9]$/.test(code)) {
    const digit = code[5];
    return shiftKey ? US_SHIFTED_DIGITS[Number(digit)] : digit;
  }

  return US_PUNCTUATION.get(code)?.[Number(shiftKey)] ?? key;
}
