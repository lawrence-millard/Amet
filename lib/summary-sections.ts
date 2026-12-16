import type { Citation } from "./services/citations";

export interface LegacySummarySection {
  heading: string;
  content: string;
}

export interface SummaryClaim {
  text: string;
  citations: Citation[];
}

export interface CitedSummarySection {
  heading: string;
  claims: SummaryClaim[];
}

export type SummarySection = LegacySummarySection | CitedSummarySection;

export function isCitedSummarySection(
  section: SummarySection,
): section is CitedSummarySection {
  return Array.isArray((section as CitedSummarySection).claims);
}

export function summarySectionText(section: SummarySection): string {
  return isCitedSummarySection(section)
    ? section.claims.map((claim) => claim.text).join("\n")
    : section.content;
}

export function summaryRawText(sections: readonly SummarySection[]): string {
  return sections
    .map((section) => `## ${section.heading}\n${summarySectionText(section)}`)
    .join("\n\n");
}
