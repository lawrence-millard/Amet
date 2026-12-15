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
          ? "border-danger/20 bg-danger-soft"
          : "border-line bg-surface"
      }`}
    >
      {isLoading && (
        <span
          className="mx-auto mb-4 block h-5 w-5 animate-spin rounded-full border-2 border-line-strong border-t-accent"
          aria-hidden="true"
        />
      )}
      <h2 className={`text-h3 font-semibold ${isError ? "text-danger" : "text-ink"}`}>
        {title}
      </h2>
      <p className={`mx-auto mt-2 max-w-md text-ui leading-relaxed ${isError ? "text-danger" : "text-ink-2"}`}>
        {description}
      </p>
      {children && <div className="mt-5 flex flex-wrap items-center justify-center gap-2">{children}</div>}
    </div>
  );
}
