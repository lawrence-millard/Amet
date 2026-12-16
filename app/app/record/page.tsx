"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  BrowserAudioRecorder,
  RECORDING_AUDIO_BIT_RATE,
  formatRecordingTime,
  type RecordingResult,
  type RecordingSource,
} from "@/lib/recording";
import {
  RecordingUploadError,
  uploadRecordedAudio,
  type RecordingUploadStage,
} from "@/lib/recording-upload";

const DEFAULT_MAX_BYTES = 25 * 1024 * 1024;
type PagePhase = "idle" | "starting" | "recording" | "paused" | "review" | "uploading";

export default function RecordPage() {
  const router = useRouter();
  const recorderRef = useRef<BrowserAudioRecorder | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const [phase, setPhase] = useState<PagePhase>("idle");
  const [source, setSource] = useState<RecordingSource>("tab");
  const [includeMicrophone, setIncludeMicrophone] = useState(false);
  const [consented, setConsented] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [bytes, setBytes] = useState(0);
  const [maxBytes, setMaxBytes] = useState<number | null>(DEFAULT_MAX_BYTES);
  const [result, setResult] = useState<RecordingResult | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [support, setSupport] = useState<{ tab: boolean; microphone: boolean } | null>(null);
  const [title, setTitle] = useState("");
  const [language, setLanguage] = useState("en");
  const [stage, setStage] = useState<RecordingUploadStage | null>(null);
  const [progress, setProgress] = useState(0);
  const [resumeId, setResumeId] = useState<string | null>(null);

  useEffect(() => {
    const recorder = new BrowserAudioRecorder({
      onUpdate: (snapshot) => {
        setBytes(snapshot.bytes);
        setElapsedMs(snapshot.elapsedMs);
        if (snapshot.status === "recording" || snapshot.status === "paused") {
          setPhase(snapshot.status);
        }
      },
      onComplete: (completed) => {
        setBytes(completed.bytes);
        setElapsedMs(completed.elapsedMs);
        if (completed.bytes === 0) {
          setPhase("idle");
          setError("The browser produced no audio. Nothing was uploaded; please try again.");
          return;
        }
        const url = URL.createObjectURL(completed.blob);
        if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
        audioUrlRef.current = url;
        setAudioUrl(url);
        setResult(completed);
        setPhase("review");
        if (completed.error) setError(completed.error.message);
        if (completed.reason === "share-ended") {
          setWarning("An audio source ended. The audio captured before that point is ready to review.");
        } else if (completed.reason === "size-limit") {
          setWarning("Recording stopped at the configured size cap. Review the final file size before uploading.");
        }
      },
    });
    recorderRef.current = recorder;
    return () => {
      recorder.dispose();
      recorderRef.current = null;
      if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    };
  }, []);

  useEffect(() => {
    const mediaDevices = navigator.mediaDevices as MediaDevices | undefined;
    const recorderSupported = typeof MediaRecorder !== "undefined";
    const nextSupport = {
      tab: typeof mediaDevices?.getDisplayMedia === "function" && recorderSupported,
      microphone: typeof mediaDevices?.getUserMedia === "function" && recorderSupported,
    };
    setSupport(nextSupport);
    if (!nextSupport.tab && nextSupport.microphone) setSource("microphone");
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/meetings/upload-limits")
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (cancelled || !data || typeof data !== "object") return;
        setMaxBytes(
          typeof data.maxAudioBytes === "number" && data.maxAudioBytes > 0
            ? data.maxAudioBytes
            : null,
        );
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (phase !== "recording" && phase !== "paused") return;
    const timer = window.setInterval(() => {
      if (recorderRef.current) setElapsedMs(recorderRef.current.getSnapshot().elapsedMs);
    }, 250);
    return () => window.clearInterval(timer);
  }, [phase]);

  useEffect(() => {
    if (phase !== "recording" && phase !== "paused" && phase !== "starting") return;
    const warnBeforeLeave = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    const stopOnPageHide = () => {
      recorderRef.current?.dispose();
    };
    window.addEventListener("beforeunload", warnBeforeLeave);
    window.addEventListener("pagehide", stopOnPageHide);
    return () => {
      window.removeEventListener("beforeunload", warnBeforeLeave);
      window.removeEventListener("pagehide", stopOnPageHide);
    };
  }, [phase]);

  const startRecording = async () => {
    if (!consented || !recorderRef.current) return;
    setError(null);
    setWarning(null);
    setResult(null);
    setResumeId(null);
    setBytes(0);
    setElapsedMs(0);
    setPhase("starting");
    try {
      const started = await recorderRef.current.start({
        source,
        includeMicrophone: source === "tab" && includeMicrophone,
        maxBytes,
      });
      setWarning(started.warning);
    } catch (caught) {
      setPhase("idle");
      setError(caught instanceof Error ? caught.message : "Recording could not start. Nothing is recording.");
    }
  };

  const discardRecording = useCallback(() => {
    if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
    audioUrlRef.current = null;
    setAudioUrl(null);
    setResult(null);
    setBytes(0);
    setElapsedMs(0);
    setError(null);
    setWarning(null);
    setResumeId(null);
    setPhase("idle");
  }, []);

  const uploadRecording = async () => {
    if (!result || !audioUrl) return;
    if (!title.trim()) {
      setError("Please enter a meeting title.");
      return;
    }
    if (maxBytes !== null && result.bytes > maxBytes) {
      setError("This recording is over the upload limit. Download it, then re-encode or split it before uploading.");
      return;
    }

    setError(null);
    setWarning(null);
    setPhase("uploading");
    setProgress(0);
    const extension = result.mimeType === "audio/ogg" ? "ogg" : "webm";
    const file = new File([result.blob], `browser-recording.${extension}`, { type: result.mimeType });

    try {
      const uploaded = await uploadRecordedAudio({
        file,
        title,
        language,
        resumeId,
        onStage: setStage,
        onProgress: setProgress,
      });
      setResumeId(null);
      router.push(`/app/meetings/${uploaded.meetingId}`);
    } catch (caught) {
      if (caught instanceof RecordingUploadError) setResumeId(caught.meetingId);
      setError(caught instanceof Error ? caught.message : "The upload failed. Your recording is still here.");
      setStage(null);
      setPhase("review");
    }
  };

  const active = phase === "recording" || phase === "paused";
  const starting = phase === "starting";
  const uploading = phase === "uploading";
  const isOversize = Boolean(result && maxBytes !== null && result.bytes > maxBytes);
  const maxLabel = maxBytes === null ? null : formatBytes(maxBytes);
  const uploadLabel = uploading
    ? stage === "uploading"
      ? `Uploading… ${progress}%`
      : stage === "committing"
        ? "Finishing up…"
        : "Creating meeting…"
    : resumeId
      ? "Try upload again"
      : "Upload recording";

  return (
    <div className="mx-auto max-w-app px-4 pb-16 pt-8 sm:px-6 sm:pt-10 lg:px-8">
      <header className="grid gap-5 border-b border-border pb-7 sm:grid-cols-12">
        <h1 className="font-heading text-[3rem] leading-none tracking-[-0.045em] text-foreground sm:col-span-7 sm:text-[3.5rem]">Record a browser tab</h1>
        <p className="max-w-md text-ui leading-relaxed text-muted-foreground sm:col-span-5 sm:pt-1">
          Capture a meeting tab’s audio, with your microphone if you choose. Nothing starts until you press record and approve the browser prompt.
        </p>
      </header>

      <div className="mt-8 grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_280px]">
        <section className="border-y border-foreground" aria-labelledby="recorder-heading">
          <div className="border-b border-border py-5">
            <h2 id="recorder-heading" className="font-heading text-h2 tracking-[-0.025em] text-foreground">Recorder</h2>
            <p className="mt-1 text-ui-sm text-muted-foreground">Audio only. The shared video track stays in this browser and is discarded immediately.</p>
          </div>

          <div className="space-y-6 py-6">
            {support && !support.tab && (
              <Alert variant="warning">
                <AlertTitle>Tab audio is unavailable in this browser</AlertTitle>
                <AlertDescription>
                  Desktop Chrome and Edge are the intended browsers for tab audio. {support.microphone ? "Microphone only is selected as a fallback." : "Microphone capture is also unavailable."} You can <Link href="/app/upload" className="font-medium text-foreground underline">upload an audio file</Link> instead.
                </AlertDescription>
              </Alert>
            )}

            {phase === "idle" || starting ? (
              <>
                <div>
                  <span className="text-ui-sm font-medium text-foreground">Audio source</span>
                  <div className="mt-3 grid grid-cols-2 border-y border-border" role="group" aria-label="Recording source">
                    <button
                      type="button"
                      onClick={() => setSource("tab")}
                      aria-pressed={source === "tab"}
                      disabled={starting}
                      className={`flex h-11 items-center justify-center border-r border-border px-3 text-ui-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-64 ${source === "tab" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
                    >
                      Browser tab
                    </button>
                    <button
                      type="button"
                      onClick={() => setSource("microphone")}
                      aria-pressed={source === "microphone"}
                      disabled={starting || support?.microphone === false}
                      className={`flex h-11 items-center justify-center px-3 text-ui-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-64 ${source === "microphone" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
                    >
                      Microphone only
                    </button>
                  </div>
                  <p className="mt-2 text-meta leading-relaxed text-muted-foreground">
                    {source === "tab"
                      ? "In the browser dialog, choose a tab and turn on “Share tab audio”. Window and screen capture may not include tab audio."
                      : "Records only this browser’s microphone input. It does not capture the meeting tab or system audio."}
                  </p>
                </div>

                {source === "tab" && (
                  <label className="flex cursor-pointer items-start gap-3 text-ui-sm leading-relaxed text-foreground">
                    <input
                      type="checkbox"
                      checked={includeMicrophone}
                      onChange={(event) => setIncludeMicrophone(event.target.checked)}
                      disabled={starting || support?.microphone === false}
                      className="mt-1 size-4 shrink-0 accent-primary"
                    />
                    <span>
                      Also include my microphone
                      <span className="mt-0.5 block text-meta text-muted-foreground">Tab and microphone audio are mixed locally. If microphone permission is denied, Amet continues with tab audio only and tells you.</span>
                    </span>
                  </label>
                )}

                <div className="border-y border-border py-4">
                  <label className="flex cursor-pointer items-start gap-3 text-ui-sm leading-relaxed text-foreground">
                    <input
                      type="checkbox"
                      checked={consented}
                      onChange={(event) => setConsented(event.target.checked)}
                      disabled={starting}
                      className="mt-1 size-4 shrink-0 accent-primary"
                      aria-label="I have permission to record this meeting"
                    />
                    <span>I have told everyone in the meeting that I will record, and I have their permission.</span>
                  </label>
                  <p className="ml-7 mt-2 text-meta leading-relaxed text-muted-foreground">Recording laws and meeting policies vary. You are responsible for recording only when everyone has agreed.</p>
                </div>

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-meta text-muted-foreground">Explicit start · no meeting bot · no automatic recording</p>
                  <Button
                    onClick={startRecording}
                    disabled={!consented || starting || (source === "tab" ? support?.tab === false : support?.microphone === false)}
                    loading={starting}
                    size="xl"
                    className="rounded-sm sm:min-w-40"
                  >
                    {starting ? "Waiting for browser…" : source === "tab" ? "Choose tab & record" : "Start microphone recording"}
                  </Button>
                </div>
              </>
            ) : active ? (
              <div aria-live="polite">
                <div className="flex items-center justify-between gap-4 border-b border-border pb-5">
                  <div>
                    <p className="flex items-center gap-2 text-ui-sm font-medium text-foreground">
                      <span className={`inline-block size-2 rounded-full ${phase === "recording" ? "bg-destructive" : "bg-warning"}`} aria-hidden="true" />
                      {phase === "recording" ? "Recording now" : "Recording paused"}
                    </p>
                    <p className="mt-1 text-meta text-muted-foreground">{source === "tab" ? includeMicrophone ? "Tab audio + requested microphone" : "Tab audio" : "Microphone only"}</p>
                  </div>
                  <p className="font-mono text-[2rem] leading-none tabular-nums text-foreground" aria-label={`Elapsed recording time ${formatRecordingTime(elapsedMs)}`}>{formatRecordingTime(elapsedMs)}</p>
                </div>
                <dl className="grid grid-cols-2 gap-4 py-5 text-ui-sm">
                  <div><dt className="text-meta text-muted-foreground">Captured size</dt><dd className="mt-1 font-medium tabular-nums text-foreground">{formatBytes(bytes)}</dd></div>
                  <div><dt className="text-meta text-muted-foreground">Upload size cap</dt><dd className="mt-1 font-medium text-foreground">{maxLabel ?? "No backend file cap"}</dd></div>
                </dl>
                <p className="text-meta leading-relaxed text-muted-foreground">Keep this recorder page open. Leaving it stops capture; closing the shared tab ends its audio. Paused time is excluded from the timer.</p>
                <div className="mt-6 flex flex-wrap justify-end gap-3 border-t border-border pt-5">
                  <Button variant="outline" className="rounded-sm" onClick={() => phase === "recording" ? recorderRef.current?.pause() : recorderRef.current?.resume()}>
                    {phase === "recording" ? "Pause" : "Resume"}
                  </Button>
                  <Button variant="destructive-outline" className="rounded-sm" onClick={() => void recorderRef.current?.stop().catch((caught) => setError(caught instanceof Error ? caught.message : "Could not stop recording."))}>
                    Stop & review
                  </Button>
                </div>
              </div>
            ) : result && audioUrl ? (
              <div>
                <div className="flex items-end justify-between gap-4 border-b border-border pb-5">
                  <div>
                    <p className="text-ui-sm font-medium text-foreground">Local recording ready</p>
                    <p className="mt-1 text-meta text-muted-foreground">Review it before anything is uploaded.</p>
                  </div>
                  <p className="font-mono text-ui tabular-nums text-foreground">{formatRecordingTime(result.elapsedMs)}</p>
                </div>
                <audio controls src={audioUrl} aria-label="Review recorded meeting audio" className="mt-5 w-full" />
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-meta text-muted-foreground">
                  <span>{result.mimeType} · {formatBytes(result.bytes)}</span>
                  <Button render={<a href={audioUrl} download={`amet-recording.${result.mimeType === "audio/ogg" ? "ogg" : "webm"}`} />} variant="outline" size="sm" className="rounded-sm">Download audio</Button>
                </div>

                <div className="mt-6 grid gap-5 border-t border-border pt-5 sm:grid-cols-[minmax(0,1fr)_160px]">
                  <div>
                    <label htmlFor="recording-title" className="block text-ui-sm font-medium text-foreground">Meeting title</label>
                    <Input id="recording-title" value={title} onChange={(event) => setTitle(event.target.value)} disabled={uploading} placeholder="Q4 roadmap planning" className="mt-2 h-11 rounded-sm sm:h-10" size="lg" />
                  </div>
                  <div>
                    <label htmlFor="recording-language" className="block text-ui-sm font-medium text-foreground">Language</label>
                    <select id="recording-language" value={language} onChange={(event) => setLanguage(event.target.value)} disabled={uploading} className="mt-2 h-11 w-full appearance-none rounded-sm border border-input bg-background px-3 text-ui text-foreground outline-none focus:border-ring focus:ring-[3px] focus:ring-ring/24 sm:h-10 sm:text-ui-sm dark:bg-input/32">
                      <option value="en">English</option><option value="es">Spanish</option><option value="fr">French</option><option value="de">German</option><option value="pt">Portuguese</option><option value="it">Italian</option><option value="nl">Dutch</option><option value="ja">Japanese</option>
                    </select>
                  </div>
                </div>

                {isOversize && (
                  <Alert variant="error" className="mt-5">
                    <AlertTitle>Recording preserved, but too large to upload</AlertTitle>
                    <AlertDescription>The final file is {formatBytes(result.bytes)}, over the {maxLabel} transcription limit. Download it, then re-encode or split it before using the audio upload page. It has not been uploaded.</AlertDescription>
                  </Alert>
                )}

                {uploading && stage === "uploading" && (
                  <div className="mt-5">
                    <div className="flex items-center justify-between text-ui-sm text-muted-foreground"><span>Uploading your recording…</span><span className="tabular-nums">{progress}%</span></div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-border" role="progressbar" aria-label="Upload progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
                      <div className="h-full rounded-full bg-primary" style={{ width: `${progress}%` }} />
                    </div>
                  </div>
                )}

                <div className="mt-6 flex flex-col gap-3 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
                  <Button variant="ghost" className="rounded-sm self-start" onClick={discardRecording} disabled={uploading}>Discard & record again</Button>
                  <Button onClick={uploadRecording} disabled={uploading || isOversize} loading={uploading} size="xl" className="rounded-sm sm:min-w-44">{uploadLabel}</Button>
                </div>
              </div>
            ) : null}

            {warning && <Alert variant="warning" role="status"><AlertDescription className="text-warning-foreground">{warning}</AlertDescription></Alert>}
            {error && <Alert variant="error"><AlertDescription className="text-destructive-foreground">{error}</AlertDescription></Alert>}
          </div>
        </section>

        <aside className="border-t border-foreground pt-5 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0" aria-label="Recording limits and lifecycle">
          <section>
            <h2 className="font-heading text-h2 tracking-[-0.025em] text-foreground">Before you record</h2>
            <ol className="mt-4 border-t border-border">
              <RecordingStep number="01" title="Ask first" description="Get every participant’s agreement before starting. The browser will also ask you to choose what to share." />
              <RecordingStep number="02" title="Keep this page open" description="This is not system-wide or background capture. There is no automatic meeting detection or recording." />
              <RecordingStep number="03" title="Review, then upload" description="The recording stays local until you submit it through Amet’s normal audio pipeline." />
            </ol>
          </section>
          <section className="mt-8 border-t border-border pt-5 text-ui-sm leading-relaxed">
            <p className="font-semibold text-foreground">Limits, honestly</p>
            <p className="mt-2 text-muted-foreground">Audio is compressed at {RECORDING_AUDIO_BIT_RATE / 1_000} kbps. {maxLabel ? `The current transcription cap is ${maxLabel}.` : "The configured transcriber has no per-request file cap."} There is no separate timer limit; the file cap and available browser memory still matter for long recordings.</p>
            <p className="mt-3 text-muted-foreground">Amet does not retain a media player copy. Source audio follows the existing deletion-after-transcription lifecycle. Download the local file before upload if you need your own copy.</p>
            <p className="mt-3 text-muted-foreground">Tab capture is Chromium-oriented and has not been verified in Safari or Firefox. Microphone-only recording or <Link href="/app/upload" className="text-foreground underline">audio upload</Link> is available as a fallback.</p>
          </section>
        </aside>
      </div>
    </div>
  );
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function RecordingStep({ number, title, description }: { number: string; title: string; description: string }) {
  return (
    <li className="grid grid-cols-[2rem_1fr] gap-3 border-b border-border py-4">
      <span className="font-mono text-meta text-muted-foreground">{number}</span>
      <div><p className="text-ui-sm font-medium text-foreground">{title}</p><p className="mt-1 text-meta leading-relaxed text-muted-foreground">{description}</p></div>
    </li>
  );
}
