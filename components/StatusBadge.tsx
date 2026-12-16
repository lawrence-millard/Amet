const STATUS_STYLES: Record<string, string> = {
  awaiting_upload: "text-info-foreground",
  uploaded: "text-info-foreground",
  processing: "text-warning-foreground",
  completed: "text-success-foreground",
  failed: "text-destructive-foreground",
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
    <span className={`inline-flex shrink-0 items-center gap-2 text-ui-sm font-medium ${STATUS_STYLES[status] ?? "text-muted-foreground"}`}>
      <span className={`size-1.5 bg-current${status === "processing" || status === "uploaded" ? " animate-pulse-soft" : ""}`} aria-hidden="true" />
      {STATUS_LABELS[status] ?? status}
    </span>
  );
}
