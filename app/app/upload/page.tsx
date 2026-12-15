// ─── Upload page — file picker, paste transcript, form submission ────────────

"use client";

import { useRouter } from "next/navigation";
import { useState, useRef, useCallback, useEffect } from "react";

import { EXAMPLE_MEETING } from "@/lib/example-meeting";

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

const fieldClass =
  "mt-2 h-10 w-full rounded-md border border-input bg-card px-3.5 text-ui text-foreground transition-colors duration-150 ease-out-soft placeholder:text-muted-foreground/72 hover:border-ring/60 focus:border-ring focus:outline-none focus:ring-[3px] focus:ring-ring/24";

export default function UploadPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("upload");
  const [title, setTitle] = useState("");
  const [language, setLanguage] = useState("en");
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
    <div className="mx-auto max-w-2xl px-6 py-10 sm:py-12">
      <h1 className="text-h1 font-semibold tracking-tight text-foreground">
        New meeting
      </h1>
      <p className="mt-2 text-ui leading-relaxed text-muted-foreground">
        Add a recording or paste a transcript. Processing starts as soon as you submit.
      </p>

      {exampleLoaded && mode === "paste" && (
        <div className="mt-5 rounded-lg border border-border bg-accent px-4 py-3" role="status">
          <p className="text-ui-sm font-semibold text-foreground">Example transcript loaded</p>
          <p className="mt-1 text-ui-sm leading-relaxed text-muted-foreground">
            This is editable sample input, not a pre-generated result. Choose Process transcript
            to create the summary and action items from these words.
          </p>
        </div>
      )}

      {/* Mode toggle */}
      <div
        className="mt-6 inline-flex gap-1 rounded-lg border border-border bg-muted p-1"
        role="group"
        aria-label="Meeting source"
      >
        <button
          onClick={() => { setMode("upload"); resetError(); }}
          aria-pressed={mode === "upload"}
          className={`h-8 rounded-md px-3 text-ui-sm font-medium transition-colors duration-150 ease-out-soft cursor-pointer ${
            mode === "upload"
              ? "bg-card text-foreground shadow-card"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          Upload audio
        </button>
        <button
          onClick={() => { setMode("paste"); resetError(); }}
          aria-pressed={mode === "paste"}
          className={`h-8 rounded-md px-3 text-ui-sm font-medium transition-colors duration-150 ease-out-soft cursor-pointer ${
            mode === "paste"
              ? "bg-card text-foreground shadow-card"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          Paste transcript
        </button>
      </div>

      {/* Form */}
      <div className="mt-6 space-y-5">
        <div>
          <label htmlFor="title" className="block text-ui-sm font-medium text-foreground">
            Title
          </label>
          <input
            id="title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Q4 roadmap planning"
            className={fieldClass}
          />
        </div>

        <div>
          <label htmlFor="language" className="block text-ui-sm font-medium text-foreground">
            Language
          </label>
          <div className="relative">
            <select
              id="language"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className={`${fieldClass} appearance-none pr-9`}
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
            <svg
              className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
              width="12"
              height="12"
              viewBox="0 0 12 12"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M2.5 4.5 6 8l3.5-3.5"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </div>

        {mode === "upload" ? (
          <div>
            {file ? (
              <div className="flex items-center gap-3 rounded-lg border border-border bg-muted px-4 py-3">
                <svg
                  className="shrink-0 text-foreground"
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M8 4h6a3 3 0 0 1 3 3v13H6a1.5 1.5 0 0 1-1.5-1.5V6A2 2 0 0 1 6.5 4H8Z"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M8 4v3h8"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M10 13.5v2.5h4"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-ui font-medium text-foreground">{file.name}</p>
                  <p className="mt-0.5 text-meta text-muted-foreground tabular-nums">
                    {(file.size / (1024 * 1024)).toFixed(1)} MB
                  </p>
                </div>
                <button
                  type="button"
                  onClick={removeFile}
                  aria-label="Remove file"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 ease-out-soft hover:bg-card hover:text-foreground cursor-pointer"
                >
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 14 14"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M3 3l8 8M11 3l-8 8"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                    />
                  </svg>
                </button>
              </div>
            ) : (
              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={handleDrop}
                className={`group flex cursor-pointer flex-col items-center justify-center rounded-xl border px-6 py-14 text-center transition-colors duration-200 ease-out-soft focus-within:border-ring focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring ${
                  dragging
                    ? "border-primary bg-accent"
                    : "border-input bg-card hover:border-ring/60"
                }`}
              >
                <span
                  className={`flex h-11 w-11 items-center justify-center rounded-full ${
                    dragging ? "bg-card text-foreground" : "bg-accent text-foreground"
                  }`}
                >
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M12 15V4m0 0 4.5 4.5M12 4 7.5 8.5"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
                <span
                  className={`mt-4 text-body font-medium ${
                    dragging ? "text-foreground" : "text-foreground"
                  }`}
                >
                  {dragging ? "Drop to start the upload" : "Drop your recording here"}
                </span>
                {!dragging && (
                  <>
                    <span className="mt-1 text-ui text-muted-foreground">or</span>
                    <span className="mt-3 inline-flex h-9 items-center rounded-md border border-input bg-card px-4 text-ui font-medium text-foreground transition-colors duration-150 ease-out-soft group-hover:bg-muted">
                      Browse files
                    </span>
                  </>
                )}
                <span className="mt-4 text-meta text-muted-foreground">
                  MP3, M4A, WAV, WebM, OGG or FLAC
                  {maxAudioMB !== null ? ` · up to ${maxAudioMB} MB` : ""}
                </span>
                <input
                  ref={fileRef}
                  type="file"
                  accept={SUPPORTED_EXTS}
                  onChange={handleFileChange}
                  className="sr-only"
                  aria-label="Choose an audio file"
                />
              </label>
            )}
          </div>
        ) : (
          <div>
            <label htmlFor="pasted-transcript" className="block text-ui-sm font-medium text-foreground">
              Transcript
            </label>
            <textarea
              id="pasted-transcript"
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              placeholder="Paste your meeting transcript here…"
              rows={12}
              className="mt-2 w-full resize-y rounded-md border border-input bg-card px-3.5 py-2.5 text-ui leading-relaxed text-foreground transition-colors duration-150 ease-out-soft placeholder:text-muted-foreground/72 hover:border-ring/60 focus:border-ring focus:outline-none focus:ring-[3px] focus:ring-ring/24"
            />
          </div>
        )}

        {error && (
          <div
            className="flex items-start gap-3 rounded-lg border border-destructive/32 bg-destructive/8 px-4 py-3 text-ui-sm leading-relaxed text-destructive-foreground"
            role="alert"
          >
            <svg className="mt-1 shrink-0" width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
              <circle cx="7" cy="7" r="6" stroke="currentColor" strokeWidth="1.25" />
              <path
                d="M7 4v3.5M7 9.7v.2"
                stroke="currentColor"
                strokeWidth="1.25"
                strokeLinecap="round"
              />
            </svg>
            <p>{error}</p>
          </div>
        )}

        {uploading && mode === "upload" && stage === "uploading" && (
          <div>
            <div className="flex items-center justify-between text-ui-sm text-muted-foreground">
              <span>Uploading…</span>
              <span className="tabular-nums">{progress}%</span>
            </div>
            <div
              className="mt-2 h-1 overflow-hidden rounded-full bg-border"
              role="progressbar"
              aria-label="Upload progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress}
            >
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-300 ease-out-soft"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        <button
          onClick={handleSubmit}
          disabled={uploading}
          aria-busy={uploading}
          className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-primary px-4 text-ui font-medium text-primary-foreground transition-colors duration-150 ease-out-soft hover:bg-primary/90 active:translate-y-px disabled:pointer-events-none disabled:opacity-50 cursor-pointer"
        >
          {submittingSpinner(uploading)}
          {submitLabel}
        </button>
      </div>
    </div>
  );
}

function submittingSpinner(uploading: boolean) {
  if (!uploading) return null;
  return (
    <svg
      className="animate-spin"
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="7" cy="7" r="5.5" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.5" />
      <path
        d="M12.5 7A5.5 5.5 0 0 1 7 12.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}
