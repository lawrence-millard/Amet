export const DEFAULT_SUMMARY_HEADINGS = [
  "Key Points",
  "Decisions",
  "Next Steps",
] as const;

export const SUMMARY_LANGUAGES = [
  { value: "match", label: "Match transcript" },
  { value: "en", label: "English" },
  { value: "es", label: "Spanish" },
  { value: "fr", label: "French" },
  { value: "de", label: "German" },
  { value: "pt", label: "Portuguese" },
  { value: "it", label: "Italian" },
  { value: "nl", label: "Dutch" },
  { value: "ja", label: "Japanese" },
] as const;

export type SummaryLanguage = (typeof SUMMARY_LANGUAGES)[number]["value"];

export function isSummaryLanguage(value: unknown): value is SummaryLanguage {
  return SUMMARY_LANGUAGES.some((language) => language.value === value);
}

export function summaryLanguageLabel(value: SummaryLanguage): string {
  return SUMMARY_LANGUAGES.find((language) => language.value === value)?.label ??
    "Match transcript";
}
