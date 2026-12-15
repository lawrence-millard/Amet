import type { ReactNode } from "react";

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
    <div
      role={isError ? "alert" : isLoading ? "status" : undefined}
      className={`rounded-xl border px-6 py-8 text-center shadow-card ${
        isError
          ? "border-destructive/32 bg-destructive/8"
          : "border-border bg-card"
      }`}
    >
      {isLoading && (
        <span
          className="mx-auto mb-4 block h-5 w-5 animate-spin rounded-full border-2 border-input border-t-foreground"
          aria-hidden="true"
        />
      )}
      <h2 className={`text-h3 font-semibold ${isError ? "text-destructive-foreground" : "text-foreground"}`}>
        {title}
      </h2>
      <p className={`mx-auto mt-2 max-w-md text-ui leading-relaxed ${isError ? "text-destructive-foreground" : "text-muted-foreground"}`}>
        {description}
      </p>
      {children && <div className="mt-5 flex flex-wrap items-center justify-center gap-2">{children}</div>}
    </div>
  );
}
