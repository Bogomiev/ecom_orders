const RUSSIAN_KEYBOARD_CHARS =
  "ёйцукенгшщзхъфывапролджэячсмитьбюЁЙЦУКЕНГШЩЗХЪФЫВАПРОЛДЖЭЯЧСМИТЬБЮ";
const ENGLISH_KEYBOARD_CHARS =
  "`qwertyuiop[]asdfghjkl;'zxcvbnm,.~QWERTYUIOP{}ASDFGHJKL:\"ZXCVBNM<>";

const englishCharByRussianChar = new Map(
  Array.from(RUSSIAN_KEYBOARD_CHARS, (char, index) => [
    char,
    ENGLISH_KEYBOARD_CHARS[index]
  ])
);

const englishMarkSymbolByRussianSymbol = new Map([
  [".", "/"],
  [",", "?"],
  ['"', "@"],
  ["№", "#"],
  [";", "$"],
  [":", "^"],
  ["?", "&"],
  ["/", "|"]
]);

export function normalizeScannerLayout(value: string, { isMark = false } = {}) {
  let hasCyrillic = false;
  let normalized = "";

  for (const char of value) {
    const englishChar = englishCharByRussianChar.get(char);
    if (englishChar !== undefined || (isMark && /\p{Script=Cyrillic}/u.test(char))) {
      hasCyrillic = true;
    }
    const englishSymbol = isMark ? englishMarkSymbolByRussianSymbol.get(char) : undefined;
    normalized += englishChar ?? englishSymbol ?? char;
  }

  // Знаки меняются только при наличии кириллицы в исходной марке.
  return hasCyrillic ? normalized : value;
}
