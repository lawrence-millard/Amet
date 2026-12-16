import type { ReactNode } from "react";

import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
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
      className={`min-h-64 rounded-none border-y bg-transparent shadow-none ${isError ? "border-destructive/32" : "border-border"}`}
    >
      <EmptyHeader>
        <EmptyTitle className={`font-heading text-h2 ${isError ? "text-destructive-foreground" : ""}`}>{title}</EmptyTitle>
        <EmptyDescription className={`mt-2 leading-relaxed ${isError ? "text-destructive-foreground" : ""}`}>{description}</EmptyDescription>
      </EmptyHeader>
      {isLoading && (
        <div className="w-full max-w-xs space-y-2" aria-hidden="true">
          <Skeleton className="h-2.5 w-full" />
          <Skeleton className="mx-auto h-2.5 w-3/4" />
        </div>
      )}
      {children && <EmptyContent className="mt-1 flex-row flex-wrap justify-center gap-2">{children}</EmptyContent>}
    </Empty>
  );
}
