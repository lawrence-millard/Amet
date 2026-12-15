import { Badge } from "@/components/ui/badge";

const STATUS_VARIANTS = {
  awaiting_upload: "info",
  uploaded: "info",
  processing: "warning",
  completed: "success",
  failed: "error",
} as const;

const STATUS_LABELS: Record<string, string> = {
  awaiting_upload: "Waiting for upload",
  uploaded: "Uploaded",
  processing: "Processing",
  completed: "Ready",
  failed: "Failed",
};

export function StatusBadge({ status }: { status: string }) {
  const variant = STATUS_VARIANTS[status as keyof typeof STATUS_VARIANTS] ?? "outline";

  return (
    <Badge
      variant={variant}
      size="lg"
      className="h-6 gap-1.5 rounded-full border border-current/12 px-2.5 font-medium sm:h-5.5 sm:text-xs"
    >
      <span
        className={`size-1.5 rounded-full bg-current${status === "processing" || status === "uploaded" ? " animate-pulse-soft" : ""}`}
        aria-hidden="true"
      />
      {STATUS_LABELS[status] ?? status}
    </Badge>
  );
}
