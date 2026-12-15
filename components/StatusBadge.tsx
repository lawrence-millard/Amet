const STATUS_STYLES: Record<string, string> = {
  awaiting_upload: "border-info/32 bg-info/8 text-info-foreground",
  uploaded: "border-info/32 bg-info/8 text-info-foreground",
  processing: "border-warning/32 bg-warning/10 text-warning-foreground",
  completed: "border-success/32 bg-success/10 text-success-foreground",
  failed: "border-destructive/32 bg-destructive/8 text-destructive-foreground",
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
        STATUS_STYLES[status] ?? "border-border bg-muted text-muted-foreground"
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
