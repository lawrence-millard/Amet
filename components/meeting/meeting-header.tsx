"use client";

import type { MeetingDetails } from "@/lib/meeting-payload";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPopup,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Menu, MenuItem, MenuPopup, MenuTrigger } from "@/components/ui/menu";
import { StatusBadge } from "@/components/StatusBadge";
import { formatDate, formatDuration } from "./shared";

export function MeetingHeader({
  meeting,
  onBack,
  onExport,
  onDelete,
}: {
  meeting: MeetingDetails;
  onBack: () => void;
  onExport: (format: string) => void;
  onDelete: () => void;
}) {
  return (
    <>
      <Button variant="ghost" size="sm" onClick={onBack} className="-ml-2 text-muted-foreground">
        <svg viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M7.5 1.5 3 6l4.5 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
        All meetings
      </Button>

      <header className="mt-3">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
              <StatusBadge status={meeting.status} />
              <span className="font-mono text-meta text-muted-foreground">{meeting.sourceType === "paste" ? "Pasted transcript" : "Audio recording"}</span>
            </div>
            <h1 className="break-words font-heading text-[2.5rem] leading-[1.04] tracking-[-0.045em] text-foreground sm:text-[3rem]">{meeting.title}</h1>
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-ui-sm text-muted-foreground">
              <span>{formatDate(meeting.createdAt)}</span>
              {meeting.audioDurationSeconds ? <><span aria-hidden="true">·</span><span className="font-mono text-meta tabular-nums">{formatDuration(meeting.audioDurationSeconds)}</span></> : null}
            </div>
          </div>

          <div className="flex w-full shrink-0 items-center gap-2 sm:w-auto sm:pt-1">
            <Menu>
              <MenuTrigger render={<Button variant="outline" size="lg" aria-label="Export meeting" className="rounded-sm" />}>
                <DownloadIcon /> Export <ChevronDownIcon />
              </MenuTrigger>
              <MenuPopup align="end" className="w-48">
                <MenuItem onClick={() => onExport("md")}>Markdown <span className="ms-auto text-meta text-muted-foreground">.md</span></MenuItem>
                <MenuItem onClick={() => onExport("pdf")}>PDF <span className="ms-auto text-meta text-muted-foreground">.pdf</span></MenuItem>
              </MenuPopup>
            </Menu>
            <Button variant="ghost" size="lg" onClick={onDelete} aria-label="Delete meeting" className="text-muted-foreground hover:text-destructive-foreground">
              <TrashIcon /><span className="max-sm:inline sm:hidden">Delete</span>
            </Button>
          </div>
        </div>
      </header>
    </>
  );
}

export function DeleteMeetingDialog({
  open,
  deleting,
  meetingTitle,
  onOpenChange,
  onCancel,
  onDelete,
}: {
  open: boolean;
  deleting: boolean;
  meetingTitle: string;
  onOpenChange: (open: boolean) => void;
  onCancel: () => void;
  onDelete: () => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogPopup bottomStickOnMobile={false} className="max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this meeting?</AlertDialogTitle>
          <AlertDialogDescription className="leading-relaxed">“{meetingTitle}” and its audio, transcript, summary, and action items will be permanently deleted. This cannot be undone.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <Button variant="outline" onClick={onCancel} disabled={deleting}>Cancel</Button>
          <Button variant="destructive" onClick={onDelete} loading={deleting}>{deleting ? "Deleting…" : "Delete meeting"}</Button>
        </AlertDialogFooter>
      </AlertDialogPopup>
    </AlertDialog>
  );
}

function DownloadIcon() {
  return <svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M8 2v8M4.5 6.5 8 10l3.5-3.5M3 11.5v1a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

function ChevronDownIcon() {
  return <svg viewBox="0 0 12 12" fill="none" aria-hidden="true" className="size-3 opacity-60"><path d="M2.5 4.5 6 8l3.5-3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

function TrashIcon() {
  return <svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3 4.5h10M6 4.5V3a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v1.5M4.5 4.5v8a1 1 0 0 0 1 1h5a1 1 0 0 0 1-1v-8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
