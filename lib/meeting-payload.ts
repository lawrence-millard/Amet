import type { SummaryLanguage } from "./summary-options";
import type { SummarySection } from "./summary-sections";

export interface MeetingDetails {
  id: string;
  title: string;
  sourceType: string;
  audioFormat: string | null;
  audioDurationSeconds: number | null;
  language: string;
  privateNotes: string | null;
  summaryTemplateId: string | null;
  summaryTemplateName: string | null;
  summaryLanguage: SummaryLanguage;
  status: string;
  createdAt: string;
}

export interface MeetingJob {
  id: string;
  jobType: string;
  status: string;
  attempt: number;
  maxAttempts: number;
  lastError: string | null;
  startedAt: string | null;
  completedAt: string | null;
}

export interface TranscriptSegment {
  id: string;
  segmentIndex: number;
  speakerLabel: string | null;
  startTimeSeconds: number;
  endTimeSeconds: number;
  text: string;
}

export interface MeetingSummary {
  headings: SummarySection[];
  rawText: string | null;
  generatedAt: string | null;
}

export interface MeetingAction {
  id: string;
  description: string;
  ownerHint: string | null;
  done: boolean;
  segmentId: string | null;
}

export interface MeetingApiPayload {
  meeting: MeetingDetails;
  jobs: MeetingJob[];
  transcript: TranscriptSegment[];
  summary: MeetingSummary | null;
  actions: MeetingAction[];
}

export interface MeetingAskCitation {
  segmentId: string;
  textSnippet: string;
}

export interface MeetingAskResult {
  answer: string;
  answered: boolean;
  citations: MeetingAskCitation[];
}
