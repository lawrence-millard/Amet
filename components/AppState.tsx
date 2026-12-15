import type { ReactNode } from "react";

import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";

export function AppState({
  title,
  description,
  variant = "empty",
  children,
}: {
  title: string;
  description: string;
  variant?: "loading" | "empty" | "error";
  children?: ReactNode;
}) {
  const isError = variant === "error";
  const isLoading = variant === "loading";

  return (
    <Empty
      role={isError ? "alert" : isLoading ? "status" : undefined}
      className={`min-h-72 rounded-2xl border shadow-xs/5 ${
        isError ? "border-destructive/32 bg-destructive/4" : "border-border bg-card"
      }`}
    >
      <EmptyHeader>
        <EmptyMedia variant="icon" className={isError ? "text-destructive-foreground" : undefined}>
          {isLoading ? <LoadingIcon /> : isError ? <ErrorIcon /> : <InboxIcon />}
        </EmptyMedia>
        <EmptyTitle className={isError ? "text-destructive-foreground" : undefined}>
          {title}
        </EmptyTitle>
        <EmptyDescription className={`mt-2 leading-relaxed ${isError ? "text-destructive-foreground" : ""}`}>
          {description}
        </EmptyDescription>
      </EmptyHeader>
      {isLoading && (
        <div className="w-full max-w-xs space-y-2" aria-hidden="true">
          <Skeleton className="h-2.5 w-full" />
          <Skeleton className="mx-auto h-2.5 w-3/4" />
        </div>
      )}
      {children && (
        <EmptyContent className="mt-1 flex-row flex-wrap justify-center gap-2">
          {children}
        </EmptyContent>
      )}
    </Empty>
  );
}

function LoadingIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" className="animate-spin" aria-hidden="true">
      <circle cx="10" cy="10" r="7" stroke="currentColor" strokeOpacity="0.25" strokeWidth="1.5" />
      <path d="M17 10a7 7 0 0 0-7-7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function ErrorIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <circle cx="10" cy="10" r="7.25" stroke="currentColor" strokeWidth="1.5" />
      <path d="M10 6v5M10 14v.1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function InboxIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path d="M3 4.5h14v11H3zM3 11h4l1.5 2h3L13 11h4" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}
