export interface Citation {
  segmentId: string;
  textSnippet: string;
}

export interface CitationSegment {
  id: string;
  text: string;
}

export function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^\p{L}\p{M}\p{N}'"\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function quoteAppearsInSegment(
  snippet: string,
  segmentText: string,
): boolean {
  const normSnippet = normalizeForMatch(snippet);
  const normSegment = normalizeForMatch(segmentText);
  if (!normSnippet) return false;
  if (normSegment.includes(normSnippet)) return true;
  const words = normSnippet.split(" ").filter(Boolean);
  if (words.length === 0) return false;
  const matches = words.filter((word) => normSegment.includes(word)).length;
  return matches / words.length >= 0.8;
}

export function validateCitations(
  citations: readonly Citation[],
  segments: readonly CitationSegment[],
): Citation[] {
  const textById = new Map(segments.map((segment) => [segment.id, segment.text]));
  return citations.filter((citation) => {
    const segmentText = textById.get(citation.segmentId);
    return (
      segmentText !== undefined &&
      quoteAppearsInSegment(citation.textSnippet, segmentText)
    );
  });
}
