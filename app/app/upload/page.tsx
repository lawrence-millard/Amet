// ─── Upload page — file picker, paste transcript, form submission ────────────

"use client";

import { useRouter } from "next/navigation";
import { useState, useRef, useCallback, useEffect } from "react";

import { EXAMPLE_MEETING } from "@/lib/example-meeting";
import { SUMMARY_LANGUAGES, type SummaryLanguage } from "@/lib/summary-options";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

const SUPPORTED_TYPES = [
  "audio/mpeg",
  "audio/mp4",
  "audio/x-m4a",
  "audio/wav",
  "audio/wave",
  "audio/x-wav",
  "audio/webm",
  "audio/ogg",
  "audio/flac",
];
const SUPPORTED_EXTS = ".mp3,.m4a,.wav,.webm,.ogg,.flac";
// Groq's per-request transcription cap (the free tier rejects larger files
// with HTTP 413) — the default until /api/meetings/upload-limits reports the
// effective value for the configured transcriber.

type Mode = "upload" | "paste";
type Stage = "creating" | "uploading" | "committing" | null;

interface ApiErrorResponse {
  ok?: boolean;
  error?: string;
}
interface CreateMeetingResponse extends ApiErrorResponse {
  meeting: { id: string };
}
interface UploadUrlResponse extends ApiErrorResponse {
  uploadUrl: string;
}
interface SummaryTemplate {
  id: string;
  name: string;
}
interface SummaryTemplatesResponse {
  templates?: SummaryTemplate[];
}

export default function UploadPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("upload");
  const [title, setTitle] = useState("");
  const [language, setLanguage] = useState("en");
  const [privateNotes, setPrivateNotes] = useState("");
  const [summaryTemplateId, setSummaryTemplateId] = useState("");
  const [summaryLanguage, setSummaryLanguage] = useState<SummaryLanguage>("match");
  const [summaryTemplates, setSummaryTemplates] = useState<SummaryTemplate[]>([]);
  const [pastedText, setPastedText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [stage, setStage] = useState<Stage>(null);
  const [progress, setProgress] = useState(0);
  // A meeting whose audio upload failed stays in 'awaiting_upload'; the next
  // submit resumes it with a fresh presigned URL instead of creating a twin.
  const [resumeId, setResumeId] = useState<string | null>(null);
  // The server's effective audio cap (null when the transcriber has no
  // per-request limit). Default matches the production Groq config until the
  // real value loads.
  const [maxAudioMB, setMaxAudioMB] = useState<number | null>(25);
  const [exampleLoaded, setExampleLoaded] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("example") !== EXAMPLE_MEETING.slug) return;
    setMode("paste");
    setTitle(EXAMPLE_MEETING.title);
    setPastedText(EXAMPLE_MEETING.transcript);
    setExampleLoaded(true);
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/summary-templates")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: SummaryTemplatesResponse | null) => {
        if (!cancelled && data && Array.isArray(data.templates)) {
          setSummaryTemplates(
            data.templates.filter(
              (template) =>
                typeof template?.id === "string" && typeof template?.name === "string",
            ),
          );
        }
      })
      .catch(() => {
        // The implicit default remains available when custom templates cannot load.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/meetings/upload-limits")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data && typeof data === "object") {
          setMaxAudioMB(
            typeof data.maxAudioMB === "number" && data.maxAudioMB > 0
              ? data.maxAudioMB
              : null,
          );
        }
      })
      .catch(() => {
        // Keep the default; the server re-checks on create and commit.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const resetError = useCallback(() => setError(null), []);

  const acceptFile = (f: File) => {
    setError(null);

    if (!SUPPORTED_TYPES.includes(f.type)) {
      setError("Unsupported format. Accepted: MP3, M4A, WAV, WebM, OGG, FLAC.");
      return;
    }
    if (maxAudioMB !== null && f.size > maxAudioMB * 1024 * 1024) {
      setError(
        `This file is ${(f.size / (1024 * 1024)).toFixed(1)} MB — over the ` +
          `${maxAudioMB} MB per-request transcription limit. Re-encode to a ` +
          `smaller mono file (for example: ffmpeg -i input.m4a -ac 1 -b:a 64k output.mp3) ` +
          `or split the recording into parts, then upload again.`,
      );
      return;
    }

    setFile(f);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] ?? null;
    if (!f) return;
    acceptFile(f);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files[0];
    if (!f) return;
    acceptFile(f);
  };

  const removeFile = () => {
    setFile(null);
    setError(null);
    setResumeId(null);
    if (fileRef.current) fileRef.current.value = "";
  };

  /** PUT the file to a presigned URL, surfacing network/CORS failures. */
  const uploadToPresignedUrl = (url: string, f: File) =>
    new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.upload.addEventListener("progress", (evt) => {
        if (evt.lengthComputable) {
          setProgress(Math.round((evt.loaded / evt.total) * 100));
        }
      });
      xhr.addEventListener("load", () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve();
        } else {
          reject(
            new Error(
              `Storage rejected the upload (HTTP ${xhr.status}). Your recording is still here — press Try again.`,
            ),
          );
        }
      });
      xhr.addEventListener("error", () =>
        reject(
          new Error(
            "The upload was blocked before it reached storage — usually a lost connection, a browser extension, or a cross-origin (CORS) restriction. Your recording is not lost: press Try again to retry.",
          ),
        ),
      );
      xhr.addEventListener("abort", () =>
        reject(new Error("The upload was cancelled.")),
      );
      xhr.addEventListener("timeout", () =>
        reject(
          new Error(
            "The upload timed out before finishing. Press Try again to retry.",
          ),
        ),
      );
      xhr.open("PUT", url);
      xhr.setRequestHeader("Content-Type", f.type);
      xhr.send(f);
    });

  const handleSubmit = async () => {
    setError(null);

    if (!title.trim() && !resumeId) {
      setError("Please enter a meeting title.");
      return;
    }

    if (mode === "paste" && !pastedText.trim()) {
      setError("Please paste a transcript.");
      return;
    }

    if (mode === "upload" && !file) {
      setError("Please select an audio file.");
      return;
    }

    setUploading(true);
    let meetingId: string | null = resumeId;

    try {
      // Step 1: Create meeting + get upload URL. When a previous attempt
      // created the meeting but the upload failed, resume that same meeting
      // with a fresh presigned URL instead of creating an orphan.
      if (mode === "paste") {
        setStage("creating");
        const body: Record<string, unknown> = {
          title: title.trim(),
          sourceType: mode,
          language,
          pastedTranscript: pastedText.trim(),
          privateNotes: privateNotes.trim() || null,
          summaryTemplateId: summaryTemplateId || null,
          summaryLanguage,
        };
        const res = await fetch("/api/meetings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const data = await readJson<CreateMeetingResponse>(res);
        if (!res.ok || !data?.ok) {
          throw new Error(data?.error ?? "Failed to create meeting.");
        }
        meetingId = data.meeting.id;
      } else if (file) {
        setStage("creating");
        let uploadUrl: string | null = null;

        if (meetingId) {
          // Resume: save the form's title/language onto the stored meeting so
          // corrections survive, then ask for a fresh presigned URL.
          const patchRes = await fetch(`/api/meetings/${meetingId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ title: title.trim(), language }),
          });
          const patchData = await readJson<ApiErrorResponse>(patchRes);
          if (patchRes.status === 409) {
            // The audio is already up (e.g. the earlier attempt committed
            // after all) — the meeting page shows the honest state.
            setResumeId(null);
            router.push(`/app/meetings/${meetingId}`);
            return;
          }
          if (!patchRes.ok || !patchData?.ok) {
            throw new Error(
              patchData?.error ?? "Could not save the meeting details for the stored meeting.",
            );
          }

          const res = await fetch(`/api/meetings/${meetingId}/upload-url`, {
            method: "POST",
          });
          const data = await readJson<UploadUrlResponse>(res);
          if (res.status === 409) {
            // The audio is already up (e.g. the earlier attempt committed
            // after all) — the meeting page shows the honest state.
            setResumeId(null);
            router.push(`/app/meetings/${meetingId}`);
            return;
          }
          if (!res.ok || !data?.ok) {
            throw new Error(
              data?.error ?? "Could not get an upload link for the stored meeting.",
            );
          }
          uploadUrl = data.uploadUrl;
        } else {
          const body: Record<string, unknown> = {
            title: title.trim(),
            sourceType: "upload",
            language,
            contentType: file.type,
            size: file.size,
            privateNotes: privateNotes.trim() || null,
            summaryTemplateId: summaryTemplateId || null,
            summaryLanguage,
          };
          const res = await fetch("/api/meetings", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          });
          const data = await readJson<CreateMeetingResponse & { uploadUrl: string | null }>(res);
          if (!res.ok || !data?.ok) {
            throw new Error(data?.error ?? "Failed to create meeting.");
          }
          meetingId = data.meeting.id;
          uploadUrl = data.uploadUrl;
        }

        // Step 2: Upload audio directly to R2. Skip when uploadUrl is a fake
        // URL (development with fake services).
        if (uploadUrl?.startsWith("http")) {
          setStage("uploading");
          setProgress(0);
          await uploadToPresignedUrl(uploadUrl, file);
        }

        // Step 3: Commit the upload — tells the server the audio is fully
        // uploaded and ready for transcription. Skip for fake-upload URLs
        // (dev/test mode).
        if (uploadUrl?.startsWith("http")) {
          setStage("committing");
          const commitRes = await fetch(`/api/meetings/${meetingId}/commit`, {
            method: "POST",
          });
          const commitData = await readJson<ApiErrorResponse>(commitRes);
          if (!commitRes.ok || !commitData?.ok) {
            throw new Error(commitData?.error ?? "Failed to commit upload.");
          }
        }
      }

      // Success: the meeting is no longer resumable here.
      setResumeId(null);
      router.push(`/app/meetings/${meetingId}`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong.",
      );
      // Keep the created meeting for resume: the next submit reuses it.
      if (mode === "upload" && meetingId) setResumeId(meetingId);
      setUploading(false);
      setStage(null);
      return;
    }
  };

  async function readJson<T>(res: Response): Promise<T | null> {
    try {
      return (await res.json()) as T;
    } catch {
      // A server error page or an empty body must not surface as a cryptic
      // "Unexpected token" — the caller shows its own message.
      return null;
    }
  }

  const submitLabel = uploading
    ? stage === "uploading"
      ? `Uploading… ${progress}%`
      : stage === "committing"
        ? "Finishing up…"
        : "Working…"
    : resumeId
      ? "Try again"
      : mode === "upload"
        ? "Upload meeting"
        : "Process transcript";

  return (
    <div className="mx-auto max-w-app px-4 pb-16 pt-8 sm:px-6 sm:pt-10 lg:px-8">
      <header className="grid gap-5 border-b border-border pb-7 sm:grid-cols-12">
        <h1 className="font-heading text-[3rem] leading-none tracking-[-0.045em] text-foreground sm:col-span-7 sm:text-[3.5rem]">New meeting</h1>
        <p className="max-w-md text-ui leading-relaxed text-muted-foreground sm:col-span-5 sm:pt-1">
          Add a recording or paste a transcript. Processing starts as soon as you submit.
        </p>
      </header>

      <div className="mt-8 grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_280px]">
        <section className="border-y border-foreground" aria-labelledby="meeting-source-heading">
          <div className="py-5">
            <div>
              <h2 id="meeting-source-heading" className="font-heading text-h2 tracking-[-0.025em] text-foreground">Meeting source</h2>
              <p className="mt-1 text-ui-sm text-muted-foreground">Choose how you want to add the conversation.</p>
            </div>
            <div className="mt-5 grid grid-cols-2 border-y border-border" role="group" aria-label="Meeting source">
              <button
                type="button"
                onClick={() => { setMode("upload"); resetError(); }}
                aria-pressed={mode === "upload"}
                className={`flex h-11 items-center justify-center gap-2 border-r border-border px-3 text-ui-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  mode === "upload" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <AudioIcon /> Upload audio
              </button>
              <button
                type="button"
                onClick={() => { setMode("paste"); resetError(); }}
                aria-pressed={mode === "paste"}
                className={`flex h-11 items-center justify-center gap-2 px-3 text-ui-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  mode === "paste" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <TranscriptIcon /> Paste transcript
              </button>
            </div>
          </div>

          <div className="space-y-6 py-6">
            {exampleLoaded && mode === "paste" && (
              <Alert variant="info" role="status">
                <AlertTitle>Example transcript loaded</AlertTitle>
                <AlertDescription>
                  This is editable sample input, not a pre-generated result. Choose Process transcript to create the summary and action items from these words.
                </AlertDescription>
              </Alert>
            )}

            <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_160px]">
              <div>
                <label htmlFor="title" className="block text-ui-sm font-medium text-foreground">Title</label>
                <Input
                  id="title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Q4 roadmap planning"
                  className="mt-2 h-11 rounded-sm sm:h-10"
                  size="lg"
                />
              </div>
              <div>
                <label htmlFor="language" className="block text-ui-sm font-medium text-foreground">Language</label>
                <div className="relative mt-2">
                  <select
                    id="language"
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="h-11 w-full appearance-none rounded-sm border border-input bg-background px-3 pr-9 text-ui text-foreground shadow-none outline-none transition-colors hover:border-ring/60 focus:border-ring focus:ring-[3px] focus:ring-ring/24 sm:h-10 sm:text-ui-sm dark:bg-input/32"
                  >
                    <option value="en">English</option>
                    <option value="es">Spanish</option>
                    <option value="fr">French</option>
                    <option value="de">German</option>
                    <option value="pt">Portuguese</option>
                    <option value="it">Italian</option>
                    <option value="nl">Dutch</option>
                    <option value="ja">Japanese</option>
                  </select>
                  <svg className="pointer-events-none absolute right-3 top-1/2 size-3 -translate-y-1/2 text-muted-foreground" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                    <path d="M2.5 4.5 6 8l3.5-3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
              </div>
            </div>

            {mode === "upload" ? (
              <div>
                <span className="mb-2 block text-ui-sm font-medium text-foreground">Recording</span>
                {file ? (
                  <div className="flex items-center gap-3 border-y border-border py-4">
                    <span className="flex size-5 shrink-0 items-center justify-center text-muted-foreground"><AudioIcon /></span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-ui font-medium text-foreground">{file.name}</p>
                      <p className="mt-1 text-meta text-muted-foreground tabular-nums">{(file.size / (1024 * 1024)).toFixed(1)} MB · ready to upload</p>
                    </div>
                    <Button variant="ghost" size="icon" onClick={removeFile} aria-label="Remove file" className="text-muted-foreground"><CloseIcon /></Button>
                  </div>
                ) : (
                  <label
                    onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                    onDragLeave={() => setDragging(false)}
                    onDrop={handleDrop}
                    className={`group flex cursor-pointer flex-col items-center justify-center border border-dashed px-5 py-10 text-center outline-none focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/24 ${
                      dragging ? "border-primary bg-accent" : "border-input hover:border-ring/70 hover:bg-secondary/30"
                    }`}
                  >
                    <span className="flex size-6 items-center justify-center text-muted-foreground"><UploadIcon /></span>
                    <span className="mt-4 text-body font-medium text-foreground">{dragging ? "Drop to start the upload" : "Drop your recording here"}</span>
                    {!dragging && (
                      <>
                        <span className="mt-1 text-ui-sm text-muted-foreground">or choose a file from your device</span>
                        <span className="mt-4 inline-flex border-b border-foreground pb-1 text-ui-sm font-medium text-foreground">Browse files</span>
                      </>
                    )}
                    <span className="mt-5 text-meta text-muted-foreground">
                      MP3, M4A, WAV, WebM, OGG or FLAC{maxAudioMB !== null ? ` · up to ${maxAudioMB} MB` : ""}
                    </span>
                    <input ref={fileRef} type="file" accept={SUPPORTED_EXTS} onChange={handleFileChange} className="sr-only" aria-label="Choose an audio file" />
                  </label>
                )}
              </div>
            ) : (
              <div>
                <div className="flex items-end justify-between gap-3">
                  <label htmlFor="pasted-transcript" className="block text-ui-sm font-medium text-foreground">Transcript</label>
                  <span className="text-meta text-muted-foreground">Include speakers and timestamps if available</span>
                </div>
                <Textarea
                  id="pasted-transcript"
                  value={pastedText}
                  onChange={(e) => setPastedText(e.target.value)}
                  placeholder="Paste your meeting transcript here…"
                  rows={12}
                  className="mt-2 rounded-sm [&_textarea]:field-sizing-fixed [&_textarea]:h-80 [&_textarea]:min-h-80 [&_textarea]:resize-y [&_textarea]:leading-relaxed"
                />
              </div>
            )}

            <details className="border-y border-border py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-sm text-ui-sm font-medium text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                <span>Private notes & summary</span>
                <span className="text-meta font-normal text-muted-foreground">Optional</span>
              </summary>
              <div className="mt-5 space-y-5">
                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="summary-template" className="block text-ui-sm font-medium text-foreground">Summary template</label>
                    <div className="relative mt-2">
                      <select
                        id="summary-template"
                        value={summaryTemplateId}
                        onChange={(e) => setSummaryTemplateId(e.target.value)}
                        className="h-11 w-full appearance-none rounded-sm border border-input bg-background px-3 pr-9 text-ui text-foreground shadow-none outline-none transition-colors hover:border-ring/60 focus:border-ring focus:ring-[3px] focus:ring-ring/24 sm:h-10 sm:text-ui-sm dark:bg-input/32"
                      >
                        <option value="">Default (Key Points / Decisions / Next Steps)</option>
                        {summaryTemplates.map((template) => (
                          <option key={template.id} value={template.id}>{template.name}</option>
                        ))}
                      </select>
                      <svg className="pointer-events-none absolute right-3 top-1/2 size-3 -translate-y-1/2 text-muted-foreground" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                        <path d="M2.5 4.5 6 8l3.5-3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="summary-language" className="block text-ui-sm font-medium text-foreground">Summary language</label>
                    <div className="relative mt-2">
                      <select
                        id="summary-language"
                        value={summaryLanguage}
                        onChange={(e) => setSummaryLanguage(e.target.value as SummaryLanguage)}
                        className="h-11 w-full appearance-none rounded-sm border border-input bg-background px-3 pr-9 text-ui text-foreground shadow-none outline-none transition-colors hover:border-ring/60 focus:border-ring focus:ring-[3px] focus:ring-ring/24 sm:h-10 sm:text-ui-sm dark:bg-input/32"
                      >
                        {SUMMARY_LANGUAGES.map((option) => (
                          <option key={option.value} value={option.value}>{option.label}</option>
                        ))}
                      </select>
                      <svg className="pointer-events-none absolute right-3 top-1/2 size-3 -translate-y-1/2 text-muted-foreground" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                        <path d="M2.5 4.5 6 8l3.5-3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </div>
                  </div>
                </div>
                <div>
                  <label htmlFor="private-notes" className="block text-ui-sm font-medium text-foreground">Private notes</label>
                  <Textarea
                    id="private-notes"
                    value={privateNotes}
                    onChange={(e) => setPrivateNotes(e.target.value)}
                    placeholder="For example: Emphasise pricing objections and exact numbers."
                    maxLength={10000}
                    rows={4}
                    aria-describedby="private-notes-visibility"
                    className="mt-2 rounded-sm [&_textarea]:field-sizing-fixed [&_textarea]:h-28 [&_textarea]:min-h-28 [&_textarea]:resize-y [&_textarea]:leading-relaxed"
                  />
                  <p id="private-notes-visibility" className="mt-2 text-meta leading-relaxed text-muted-foreground">
                    Private notes guide selection and emphasis only. They are excluded from public shares and exports, and are sent to the configured AI provider when used.
                  </p>
                </div>
              </div>
            </details>

            {error && (
              <Alert variant="error" className="leading-relaxed">
                <AlertDescription className="text-destructive-foreground">{error}</AlertDescription>
              </Alert>
            )}

            {uploading && mode === "upload" && stage === "uploading" && (
              <div>
                <div className="flex items-center justify-between text-ui-sm text-muted-foreground"><span>Uploading your recording…</span><span className="tabular-nums">{progress}%</span></div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-border" role="progressbar" aria-label="Upload progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
                  <div className="h-full rounded-full bg-primary transition-[width] duration-300 ease-out-soft" style={{ width: `${progress}%` }} />
                </div>
              </div>
            )}

            <div className="flex flex-col gap-3 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-meta leading-relaxed text-muted-foreground">You can leave the meeting page while processing runs.</p>
              <Button onClick={handleSubmit} disabled={uploading} loading={uploading} aria-busy={uploading} size="xl" className="rounded-sm sm:min-w-44">
                {submitLabel}
              </Button>
            </div>
          </div>
        </section>

        <aside className="border-t border-foreground pt-5 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0" aria-label="What happens next">
          <section>
            <h2 className="font-heading text-h2 tracking-[-0.025em] text-foreground">What happens next</h2>
            <ol className="mt-4 border-t border-border">
              <ProcessStep number="01" title="Add your words" description="Amet stores the recording or transcript with your meeting." />
              <ProcessStep number="02" title="Generate the outcome" description="Audio is transcribed, then summarized with action items." />
              <ProcessStep number="03" title="Review and ask" description="Check the result and follow citations back to the source." />
            </ol>
          </section>
          <section className="mt-8 border-t border-border pt-5">
            <p className="text-ui-sm font-semibold text-foreground">Grounded in your conversation</p>
            <p className="mt-2 text-ui-sm leading-relaxed text-muted-foreground">Summaries and answers are generated from the meeting content, with transcript citations available for review.</p>
          </section>
        </aside>
      </div>
    </div>
  );

}

function ProcessStep({ number, title, description }: { number: string; title: string; description: string }) {
  return (
    <li className="grid grid-cols-[2rem_1fr] gap-3 border-b border-border py-4">
      <span className="font-mono text-meta text-muted-foreground">{number}</span>
      <div><p className="text-ui-sm font-medium text-foreground">{title}</p><p className="mt-1 text-meta leading-relaxed text-muted-foreground">{description}</p></div>
    </li>
  );
}
function AudioIcon() {
  return <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className="size-5"><rect x="8" y="2.5" width="4" height="9" rx="2" stroke="currentColor" strokeWidth="1.4" /><path d="M5.5 9v1a4.5 4.5 0 0 0 9 0V9M10 14.5v3M7.5 17.5h5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg>;
}
function TranscriptIcon() {
  return <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className="size-5"><rect x="3.5" y="2.5" width="13" height="15" rx="2" stroke="currentColor" strokeWidth="1.4" /><path d="M6.5 7h7M6.5 10h7M6.5 13h4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg>;
}
function UploadIcon() {
  return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="size-5"><path d="M12 15V4m0 0 4.5 4.5M12 4 7.5 8.5M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
function CloseIcon() {
  return <svg viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M3 3l8 8M11 3l-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>;
}
