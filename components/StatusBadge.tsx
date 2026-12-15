const STATUS_STYLES: Record<string, string> = {
  awaiting_upload: "border-info/20 bg-info-soft text-info",
  uploaded: "border-info/20 bg-info-soft text-info",
  processing: "border-warn/25 bg-warn-soft text-warn",
  completed: "border-positive/25 bg-positive-soft text-positive",
  failed: "border-danger/20 bg-danger-soft text-danger",
};

const STATUS_LABELS: Record<string, string> = {
  awaiting_upload: "Waiting for upload",
  uploaded: "Uploaded",
  processing: "Processing",
  completed: "Ready",
  failed: "Failed",
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-meta font-medium ${
        STATUS_STYLES[status] ?? "border-line bg-surface-2 text-ink-2"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full bg-current${
          status === "processing" ? " animate-pulse-soft" : ""
        }`}
        aria-hidden="true"
      />
      {STATUS_LABELS[status] ?? status}
    </span>
  );
}
