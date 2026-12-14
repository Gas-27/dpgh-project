const PROVIDER_NAMES = [
  "korba",
  "hubtel",
  "tsk",
  "maptech",
  "dakazina",
  "cledanet",
  "cleda",
  "datahubnet",
  "hubnet",
  "spendless",
  "fastdeals",
  "ghdataconnect",
];

const PROVIDER_PATTERN = new RegExp(`\\b(?:${PROVIDER_NAMES.join("|")})\\b`, "gi");

export function scrubProviderNames(text: string): string {
  return text.replace(PROVIDER_PATTERN, "provider");
}
