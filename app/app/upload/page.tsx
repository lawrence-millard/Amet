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

export default function UploadPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("upload");
  const [title, setTitle] = useState("");
  const [language, setLanguage] = useState("en");
  const [pastedText, setPastedText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);

  const resetError = useCallback(() => setError(null), []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] ?? null;
    if (!f) return;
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

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const f = e.dataTransfer.files[0];
    if (!f) return;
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

      // Step 3: Start processing in the background
      try {
        await fetch(`/api/meetings/${meetingId}/process`, {
          method: "POST",
        });
      } catch {
        // Processing will be retried — non-blocking
      }

      router.push(`/app/meetings/${meetingId}`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong.",
      );
      setUploading(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-6 py-8">
      <h1 className="text-2xl font-semibold tracking-tight text-ink">
        New meeting
      </h1>

      {/* Mode toggle */}
      <div className="mt-6 flex gap-1 rounded-lg border border-line bg-surface p-1 w-fit">
        <button
          onClick={() => { setMode("upload"); resetError(); }}
          className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
            mode === "upload"
              ? "bg-white text-ink shadow-sm"
              : "text-ink-soft hover:text-ink"
          }`}
        >
          Upload audio
        </button>
        <button
          onClick={() => { setMode("paste"); resetError(); }}
          className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
            mode === "paste"
              ? "bg-white text-ink shadow-sm"
              : "text-ink-soft hover:text-ink"
          }`}
        >
          Paste transcript
        </button>
      </div>

      {/* Form */}
      <div className="mt-6 space-y-5">
        <div>
          <label
            htmlFor="title"
            className="block text-sm font-medium text-ink mb-1.5"
          >
            Title
          </label>
          <input
            id="title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Q4 roadmap planning"
            className="w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink placeholder:text-ink-soft/60 focus:outline-none focus:ring-2 focus:ring-accent/30 focus:border-accent"
          />
        </div>

        <div>
          <label
            htmlFor="language"
            className="block text-sm font-medium text-ink mb-1.5"
          >
            Language
          </label>
          <select
            id="language"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent/30 focus:border-accent"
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
        </div>

        {mode === "upload" ? (
          <div>
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleDrop}
              onClick={() => fileRef.current?.click()}
              className={`flex flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-12 transition-colors cursor-pointer ${
                file
                  ? "border-accent/40 bg-accent/5"
                  : "border-line hover:border-accent/30 hover:bg-surface/50"
              }`}
            >
              {file ? (
                <>
                  <p className="text-sm font-medium text-ink">{file.name}</p>
                  <p className="mt-1 text-xs text-ink-soft">
                    {(file.size / (1024 * 1024)).toFixed(1)} MB
                  </p>
                </>
              ) : (
                <>
                  <UploadIcon />
                  <p className="mt-3 text-sm font-medium text-ink">
                    Drop your audio file here
                  </p>
                  <p className="mt-1 text-xs text-ink-soft">
                    MP3, M4A, WAV, WebM, OGG, FLAC — up to {MAX_SIZE_MB} MB
                  </p>
                </>
              )}
              <input
                ref={fileRef}
                type="file"
                accept={SUPPORTED_EXTS}
                onChange={handleFileChange}
                className="hidden"
              />
            </div>
          </div>
        ) : (
          <div>
            <textarea
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              placeholder="Paste your meeting transcript here…"
              rows={12}
              className="w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink placeholder:text-ink-soft/60 focus:outline-none focus:ring-2 focus:ring-accent/30 focus:border-accent resize-y"
            />
          </div>
        )}

        {error && (
          <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}

        {uploading && mode === "upload" && (
          <div>
            <div className="flex items-center justify-between text-sm text-ink-soft mb-1">
              <span>Uploading…</span>
              <span>{progress}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface">
              <div
                className="h-full rounded-full bg-accent transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        <button
          onClick={handleSubmit}
          disabled={uploading}
          className="w-full rounded-md bg-accent px-4 py-2.5 text-sm font-medium text-white hover:bg-accent-strong transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
        >
          {uploading
            ? mode === "upload"
              ? "Uploading…"
              : "Processing…"
            : mode === "upload"
              ? "Upload meeting"
              : "Process transcript"}
        </button>
      </div>
    </div>
  );
}

function UploadIcon() {
  return (
    <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="var(--color-accent)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="17 8 12 3 7 8" />
      <line x1="12" y1="3" x2="12" y2="15" />
    </svg>
  );
}
