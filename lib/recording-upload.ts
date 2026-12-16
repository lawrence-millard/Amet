export type RecordingUploadStage = "creating" | "uploading" | "committing";

interface ApiErrorResponse {
  ok?: boolean;
  error?: string;
}

interface CreateMeetingResponse extends ApiErrorResponse {
  meeting: { id: string };
  uploadUrl: string | null;
}

interface UploadUrlResponse extends ApiErrorResponse {
  uploadUrl: string;
}

export class RecordingUploadError extends Error {
  constructor(message: string, readonly meetingId: string | null = null) {
    super(message);
    this.name = "RecordingUploadError";
  }
}

export interface RecordingUploadOptions {
  file: File;
  title: string;
  language: string;
  resumeId?: string | null;
  onStage?: (stage: RecordingUploadStage) => void;
  onProgress?: (progress: number) => void;
  fetchImpl?: typeof fetch;
  xhrFactory?: () => XMLHttpRequest;
}

export async function uploadRecordedAudio({
  file,
  title,
  language,
  resumeId = null,
  onStage,
  onProgress,
  fetchImpl = fetch,
  xhrFactory = () => new XMLHttpRequest(),
}: RecordingUploadOptions): Promise<{ meetingId: string }> {
  let meetingId = resumeId;
  let uploadUrl: string | null = null;

  try {
    onStage?.("creating");
    if (meetingId) {
      const patchResponse = await fetchImpl(`/api/meetings/${meetingId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: title.trim(), language }),
      });
      const patchData = await readJson<ApiErrorResponse>(patchResponse);
      if (patchResponse.status === 409) return { meetingId };
      if (!patchResponse.ok || !patchData?.ok) {
        throw new Error(patchData?.error ?? "Could not save the meeting details for the stored meeting.");
      }

      const response = await fetchImpl(`/api/meetings/${meetingId}/upload-url`, { method: "POST" });
      const data = await readJson<UploadUrlResponse>(response);
      if (response.status === 409) return { meetingId };
      if (!response.ok || !data?.ok) {
        throw new Error(data?.error ?? "Could not get an upload link for the stored meeting.");
      }
      uploadUrl = data.uploadUrl;
    } else {
      const response = await fetchImpl("/api/meetings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          sourceType: "upload",
          language,
          contentType: file.type,
          size: file.size,
        }),
      });
      const data = await readJson<CreateMeetingResponse>(response);
      if (!response.ok || !data?.ok) throw new Error(data?.error ?? "Failed to create meeting.");
      meetingId = data.meeting.id;
      uploadUrl = data.uploadUrl;
    }

    if (uploadUrl?.startsWith("http")) {
      onStage?.("uploading");
      onProgress?.(0);
      await putRecording(uploadUrl, file, xhrFactory, onProgress);
      onStage?.("committing");
      const commitResponse = await fetchImpl(`/api/meetings/${meetingId}/commit`, { method: "POST" });
      const commitData = await readJson<ApiErrorResponse>(commitResponse);
      if (!commitResponse.ok || !commitData?.ok) {
        throw new Error(commitData?.error ?? "Failed to commit upload.");
      }
    }

    return { meetingId: meetingId as string };
  } catch (error) {
    throw new RecordingUploadError(
      error instanceof Error ? error.message : "Something went wrong.",
      meetingId,
    );
  }
}

async function readJson<T>(response: Response): Promise<T | null> {
  try {
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

function putRecording(
  url: string,
  file: File,
  xhrFactory: () => XMLHttpRequest,
  onProgress?: (progress: number) => void,
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const xhr = xhrFactory();
    xhr.upload.addEventListener("progress", (event) => {
      if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100));
    });
    xhr.addEventListener("load", () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else reject(new Error(`Storage rejected the upload (HTTP ${xhr.status}). Your recording is still here — press Try again.`));
    });
    xhr.addEventListener("error", () => reject(new Error("The upload was blocked before it reached storage. Your recording is still here — press Try again.")));
    xhr.addEventListener("abort", () => reject(new Error("The upload was cancelled. Your recording is still here.")));
    xhr.addEventListener("timeout", () => reject(new Error("The upload timed out. Your recording is still here — press Try again.")));
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", file.type);
    xhr.send(file);
  });
}
