export const SMS_SINGLE_PAGE = 160;
export const SMS_MULTI_PAGE = 153;
export const SMS_MAX_CHARACTERS = 1600;
export const SMS_BLOCKED_NOTE = "Emojis and special characters are not allowed in SMS";

const EXTENDED_CHARACTERS = new Set(["[", "]", "{", "}", "\\", "^", "|", "~"]);

/** Mirrors the backend: curly quotes, long dashes, the ellipsis character and GH₵/₵ become plain text. */
export const convertSmsCharacters = (value: string): string =>
  value
    .replace(/[\u2018\u2019\u201A\u201B\u2032]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F\u2033]/g, '"')
    .replace(/[\u2013\u2014\u2015\u2212]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/GH\u20B5/gi, "GHS")
    .replace(/\u20B5/g, "GHS")
    .replace(/\r\n?/g, "\n")
    .replace(/\t/g, " ")
    .replace(/\u00A0/g, " ");

const isAllowedCharacter = (character: string) => character === "\n" || (character >= " " && character <= "~");

/** Converts what can be converted, then strips everything that is not plain text. */
export const sanitizeSmsText = (value: string): { text: string; removed: string[] } => {
  const converted = convertSmsCharacters(value);
  const removed: string[] = [];
  let text = "";
  for (const character of Array.from(converted)) {
    if (isAllowedCharacter(character)) text += character;
    else if (!removed.includes(character)) removed.push(character);
  }
  return { text, removed };
};

/** Characters as the SMS network counts them: [ ] { } \ ^ | ~ use 2. */
export const countSmsCharacters = (value: string): number =>
  Array.from(value).reduce((total, character) => total + (EXTENDED_CHARACTERS.has(character) ? 2 : 1), 0);

export const countSmsPages = (characters: number): number =>
  characters <= SMS_SINGLE_PAGE ? 1 : Math.ceil(characters / SMS_MULTI_PAGE);

export type SmsQuote = {
  message: string;
  characters: number;
  pages: number;
  max_single_page: number;
  allowed: boolean;
  blocked_characters: string[];
  error: string | null;
  recipient_count: number;
  charge: number;
  one_page_charge: number;
  extra_cost: number;
  warning: string | null;
};
