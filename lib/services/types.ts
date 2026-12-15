// ─── Service interfaces and types shared across the app ──────────────────────

export interface StorageService {
  /** Generate a pre-signed URL for direct browser upload. */
  presignedUploadUrl(key: string, contentType: string): Promise<string>;
  /** Delete an object from storage. */
  delete(key: string): Promise<void>;
  /** Get a pre-signed download URL (used for audio playback). */
  presignedDownloadUrl(key: string): Promise<string>;
  /** Download object to a local temp file, returning the path. */
  downloadToTempFile(key: string): Promise<string>;
  /** Check if an object exists and return its metadata, or null if not found. */
  head(key: string): Promise<{ contentLength: number; contentType: string } | null>;
}

export interface TranscriptSegment {
  speakerLabel: string | null;
  startTimeSeconds: number;
  endTimeSeconds: number;
  text: string;
}

export interface TranscriptionResult {
  segments: TranscriptSegment[];
  language: string;
  durationSeconds: number;
}

export interface TranscriptionService {
  /** Submit audio for transcription. Returns an external job ID. */
  submit(key: string, language?: string): Promise<string>;
  /** Poll for transcription completion. Returns null if still in progress. */
  poll(externalId: string): Promise<TranscriptionResult | null>;
  /** Cancel an in-progress transcription. */
  cancel(externalId: string): Promise<void>;
}

export interface SummaryHeadings {
  heading: string;
  content: string;
}

export interface ActionItem {
  description: string;
  ownerHint: string | null;
}

export interface SummaryResult {
  headings: SummaryHeadings[];
  rawText: string;
  actionItems: ActionItem[];
}

export interface AIService {
  /** Generate a structured summary and action items from transcript text. */
  summarize(
    transcript: string,
    customHeadings?: string[],
  ): Promise<SummaryResult>;

  /** Answer a question from a meeting transcript with citations. */
  ask(
    transcript: string,
    segments: Array<{ id: string; text: string; speakerLabel: string | null; startTimeSeconds: number }>,
    question: string,
  ): Promise<AskResult>;
}

export interface AskResult {
  answer: string;
  citations: Array<{ segmentId: string; textSnippet: string }>;
  answered: boolean;
}
