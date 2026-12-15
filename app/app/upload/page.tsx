// ─── Upload page — file picker, paste transcript, form submission ────────────

"use client";

import { useRouter } from "next/navigation";
import { useState, useRef, useCallback } from "react";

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
const MAX_SIZE_MB = 120;

type Mode = "upload" | "paste";

const fieldClass =
  "mt-2 h-10 w-full rounded-md border border-line-strong bg-surface px-3.5 text-ui text-ink transition-colors duration-150 ease-out-soft placeholder:text-ink-3 hover:border-ink-3/50 focus:border-accent focus:outline-none focus:ring-[3px] focus:ring-accent/15";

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
  const [progress, setProgress] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);

  const resetError = useCallback(() => setError(null), []);

  const acceptFile = (f: File) => {
    setError(null);

    if (!SUPPORTED_TYPES.includes(f.type)) {
      setError("Unsupported format. Accepted: MP3, M4A, WAV, WebM, OGG, FLAC.");
      return;
    }
    if (f.size > MAX_SIZE_MB * 1024 * 1024) {
      setError(`File too large. Maximum is ${MAX_SIZE_MB} MB.`);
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
    if (fileRef.current) fileRef.current.value = "";
  };

  const handleSubmit = async () => {
    setError(null);

    if (!title.trim()) {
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

    try {
      // Step 1: Create meeting + get upload URL
      const body: Record<string, unknown> = {
        title: title.trim(),
        sourceType: mode,
        language,
      };

      if (mode === "paste") {
        body.pastedTranscript = pastedText.trim();
      } else if (file) {
        body.contentType = file.type;
        body.size = file.size;
      }

      const res = await fetch("/api/meetings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();

      if (!res.ok || !data.ok) {
        setError(data.error ?? "Failed to create meeting.");
        setUploading(false);
        return;
      }

      const meetingId = data.meeting.id;

      // Step 2: Upload audio directly to R2 if this is an upload
      // Skip when uploadUrl is a fake URL (development with fake services).
      if (mode === "upload" && data.uploadUrl && file) {
        if (data.uploadUrl.startsWith("http")) {
          const xhr = new XMLHttpRequest();
          await new Promise<void>((resolve, reject) => {
            xhr.upload.addEventListener("progress", (evt) => {
              if (evt.lengthComputable) {
                setProgress(Math.round((evt.loaded / evt.total) * 100));
              }
            });
            xhr.addEventListener("load", () => {
              if (xhr.status >= 200 && xhr.status < 300) resolve();
              else reject(new Error(`Upload failed: ${xhr.status}`));
            });
            xhr.addEventListener("error", () =>
              reject(new Error("Network error during upload.")),
            );
            xhr.open("PUT", data.uploadUrl);
            xhr.setRequestHeader("Content-Type", file.type);
            xhr.send(file);
          });
        }
        // fake-upload:// URLs skip the upload step (fake storage)
      }

      // Step 3: Commit the upload — tells the server the audio is fully uploaded
      // and ready for transcription. Skip for fake-upload URLs (dev/test mode)
      // and paste meetings (already committed at creation).
      if (mode === "upload" && data.uploadUrl?.startsWith("http")) {
        const commitRes = await fetch(`/api/meetings/${meetingId}/commit`, {
          method: "POST",
        });
        const commitData = await commitRes.json();
        if (!commitRes.ok || !commitData.ok) {
          setError(commitData.error ?? "Failed to commit upload.");
          setUploading(false);
          return;
        }
      }

      router.push(`/app/meetings/${meetingId}`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong.",
      );
      setUploading(false);
    }
  };

  const submitLabel = uploading
    ? mode === "upload"
      ? "Uploading…"
      : "Processing…"
    : mode === "upload"
      ? "Upload meeting"
      : "Process transcript";

  return (
    <div className="mx-auto max-w-2xl px-6 py-10 sm:py-12">
      <h1 className="text-h1 font-semibold tracking-tight text-ink">
        New meeting
      </h1>

      {/* Mode toggle */}
      <div
        className="mt-6 inline-flex gap-1 rounded-lg border border-line bg-surface-2 p-1"
        role="group"
        aria-label="Meeting source"
      >
        <button
          onClick={() => { setMode("upload"); resetError(); }}
          aria-pressed={mode === "upload"}
          className={`h-8 rounded-md px-3 text-ui-sm font-medium transition-colors duration-150 ease-out-soft cursor-pointer ${
            mode === "upload"
              ? "bg-surface text-ink shadow-card"
              : "text-ink-2 hover:text-ink"
          }`}
        >
          Upload audio
        </button>
        <button
          onClick={() => { setMode("paste"); resetError(); }}
          aria-pressed={mode === "paste"}
          className={`h-8 rounded-md px-3 text-ui-sm font-medium transition-colors duration-150 ease-out-soft cursor-pointer ${
            mode === "paste"
              ? "bg-surface text-ink shadow-card"
              : "text-ink-2 hover:text-ink"
          }`}
        >
          Paste transcript
        </button>
      </div>

      {/* Form */}
      <div className="mt-6 space-y-5">
        <div>
          <label htmlFor="title" className="block text-ui-sm font-medium text-ink">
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
          <label htmlFor="language" className="block text-ui-sm font-medium text-ink">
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
              className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-3"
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
              <div className="flex items-center gap-3 rounded-lg border border-line bg-surface-2 px-4 py-3">
                <svg
                  className="shrink-0 text-accent"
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
                  <p className="truncate text-ui font-medium text-ink">{file.name}</p>
                  <p className="mt-0.5 text-meta text-ink-3 tabular-nums">
                    {(file.size / (1024 * 1024)).toFixed(1)} MB
                  </p>
                </div>
                <button
                  type="button"
                  onClick={removeFile}
                  aria-label="Remove file"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-ink-3 transition-colors duration-150 ease-out-soft hover:bg-surface hover:text-ink cursor-pointer"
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
                className={`group flex cursor-pointer flex-col items-center justify-center rounded-xl border px-6 py-14 text-center transition-colors duration-200 ease-out-soft focus-within:border-accent focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent ${
                  dragging
                    ? "border-accent bg-accent-soft"
                    : "border-line-strong bg-surface hover:border-ink-3/50"
                }`}
              >
                <span
                  className={`flex h-11 w-11 items-center justify-center rounded-full ${
                    dragging ? "bg-surface text-accent" : "bg-accent-soft text-accent"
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
                    dragging ? "text-accent-strong" : "text-ink"
                  }`}
                >
                  {dragging ? "Drop to start the upload" : "Drop your recording here"}
                </span>
                {!dragging && (
                  <>
                    <span className="mt-1 text-ui text-ink-2">or</span>
                    <span className="mt-3 inline-flex h-9 items-center rounded-md border border-line-strong bg-surface px-4 text-ui font-medium text-ink transition-colors duration-150 ease-out-soft group-hover:bg-surface-2">
                      Browse files
                    </span>
                  </>
                )}
                <span className="mt-4 text-meta text-ink-3">
                  MP3, M4A, WAV, WebM, OGG or FLAC · up to {MAX_SIZE_MB} MB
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
            <label htmlFor="pasted-transcript" className="block text-ui-sm font-medium text-ink">
              Transcript
            </label>
            <textarea
              id="pasted-transcript"
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              placeholder="Paste your meeting transcript here…"
              rows={12}
              className="mt-2 w-full resize-y rounded-md border border-line-strong bg-surface px-3.5 py-2.5 text-ui leading-relaxed text-ink transition-colors duration-150 ease-out-soft placeholder:text-ink-3 hover:border-ink-3/50 focus:border-accent focus:outline-none focus:ring-[3px] focus:ring-accent/15"
            />
          </div>
        )}

        {error && (
          <p className="flex items-center gap-1.5 text-meta text-danger" role="alert">
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
              <circle cx="6" cy="6" r="5.25" stroke="currentColor" strokeWidth="1.25" />
              <path
                d="M6 3.4v3.1M6 8.3v.2"
                stroke="currentColor"
                strokeWidth="1.25"
                strokeLinecap="round"
              />
            </svg>
            {error}
          </p>
        )}

        {uploading && mode === "upload" && (
          <div>
            <div className="flex items-center justify-between text-ui-sm text-ink-2">
              <span>Uploading…</span>
              <span className="tabular-nums">{progress}%</span>
            </div>
            <div
              className="mt-2 h-1 overflow-hidden rounded-full bg-line"
              role="progressbar"
              aria-label="Upload progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress}
            >
              <div
                className="h-full rounded-full bg-accent transition-[width] duration-300 ease-out-soft"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        <button
          onClick={handleSubmit}
          disabled={uploading}
          aria-busy={uploading}
          className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-accent px-4 text-ui font-medium text-accent-on transition-colors duration-150 ease-out-soft hover:bg-accent-strong active:translate-y-px disabled:pointer-events-none disabled:opacity-50 cursor-pointer"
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
