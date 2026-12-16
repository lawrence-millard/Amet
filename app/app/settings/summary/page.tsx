"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { AppState } from "@/components/AppState";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface SummaryTemplate {
  id: string;
  name: string;
  headings: string[];
  createdAt: string;
  updatedAt: string;
}

interface EditorState {
  id: string | null;
  name: string;
  headings: string[];
}

interface TemplatesResponse {
  templates?: SummaryTemplate[];
  error?: string;
}

interface TemplateResponse {
  template?: SummaryTemplate;
  error?: string;
}

const DEFAULT_HEADINGS = ["Key Points", "Decisions", "Next Steps"];

export default function SummarySettingsPage() {
  const [templates, setTemplates] = useState<SummaryTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadTemplates = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const response = await fetch("/api/summary-templates");
      const data = await readJson<TemplatesResponse>(response);
      if (!response.ok || !Array.isArray(data?.templates)) {
        throw new Error(data?.error ?? "Could not load your templates.");
      }
      setTemplates(data.templates);
    } catch {
      setLoadError("Could not load your templates. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTemplates();
  }, [loadTemplates]);

  const busy = saving || deletingId !== null;

  const startCreate = () => {
    setEditor({ id: null, name: "", headings: [""] });
    setActionError(null);
    setNotice(null);
    setConfirmDeleteId(null);
  };

  const startEdit = (template: SummaryTemplate) => {
    setEditor({
      id: template.id,
      name: template.name,
      headings: [...template.headings],
    });
    setActionError(null);
    setNotice(null);
    setConfirmDeleteId(null);
  };

  const updateHeadings = (update: (headings: string[]) => string[]) => {
    setEditor((current) =>
      current ? { ...current, headings: update(current.headings) } : current,
    );
  };

  const saveTemplate = async () => {
    if (!editor || saving) return;

    const name = editor.name.trim();
    const headings = editor.headings.map((heading) => heading.trim());
    if (!name) {
      setActionError("Give the template a name before saving.");
      return;
    }
    if (headings.some((heading) => !heading)) {
      setActionError("Every heading needs text. Remove any heading you do not need.");
      return;
    }

    setSaving(true);
    setActionError(null);
    setNotice(null);
    try {
      const response = await fetch(
        editor.id ? `/api/summary-templates/${editor.id}` : "/api/summary-templates",
        {
          method: editor.id ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, headings }),
        },
      );
      const data = await readJson<TemplateResponse>(response);
      if (!response.ok || !data?.template) {
        throw new Error(data?.error ?? "Could not save the template.");
      }

      const saved = data.template;
      setTemplates((current) =>
        editor.id
          ? current.map((template) => (template.id === saved.id ? saved : template))
          : [...current, saved],
      );
      setNotice(editor.id ? "Template changes saved." : "Template created.");
      setEditor(null);
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : "Could not save the template. Try again.",
      );
    } finally {
      setSaving(false);
    }
  };

  const deleteTemplate = async (templateId: string) => {
    if (deletingId) return;
    setDeletingId(templateId);
    setActionError(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/summary-templates/${templateId}`, {
        method: "DELETE",
      });
      const data = await readJson<{ ok?: boolean; error?: string }>(response);
      if (!response.ok || !data?.ok) {
        throw new Error(data?.error ?? "Could not delete the template.");
      }
      setTemplates((current) => current.filter((template) => template.id !== templateId));
      setEditor((current) => (current?.id === templateId ? null : current));
      setConfirmDeleteId(null);
      setNotice("Template deleted. Meetings using it now use the built-in default.");
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : "Could not delete the template. Try again.",
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 pb-16 pt-8 sm:px-6 sm:pt-10">
      <Link
        href="/app/settings"
        className="inline-flex text-ui-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
      >
        ← Settings
      </Link>

      <header className="mt-5 border-b border-border pb-7">
        <h1 className="font-heading text-[3rem] leading-none tracking-[-0.045em] text-foreground sm:text-[3.5rem]">
          Summary templates
        </h1>
        <p className="mt-4 max-w-xl text-ui leading-relaxed text-muted-foreground">
          Save ordered heading outlines to reuse when you generate a meeting summary.
        </p>
      </header>

      <section className="border-b border-border py-7" aria-labelledby="default-summary-heading">
        <div className="flex items-baseline justify-between gap-4">
          <h2
            id="default-summary-heading"
            className="font-heading text-h2 tracking-[-0.025em] text-foreground"
          >
            Built-in default
          </h2>
          <span className="font-mono text-meta uppercase tracking-[0.12em] text-muted-foreground">
            Always available
          </span>
        </div>
        <p className="mt-2 max-w-xl text-ui-sm leading-relaxed text-muted-foreground">
          Every meeting can use the default outline without a saved template. It is shared, not stored in your account.
        </p>
        <ol className="mt-5 grid gap-3 sm:grid-cols-3">
          {DEFAULT_HEADINGS.map((heading, index) => (
            <li key={heading} className="flex items-baseline gap-3 border-t border-border pt-3">
              <span className="font-mono text-meta text-muted-foreground">{index + 1}</span>
              <span className="text-ui-sm font-medium text-foreground">{heading}</span>
            </li>
          ))}
        </ol>
      </section>

      {actionError && (
        <Alert variant="error" className="mt-6">
          <AlertDescription className="text-destructive-foreground">{actionError}</AlertDescription>
        </Alert>
      )}
      {notice && (
        <p role="status" className="mt-6 border-y border-border py-3 text-ui-sm text-foreground">
          {notice}
        </p>
      )}

      {editor && (
        <form
          className="border-b border-border py-7"
          onSubmit={(event) => {
            event.preventDefault();
            void saveTemplate();
          }}
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-heading text-h2 tracking-[-0.025em] text-foreground">
                {editor.id ? "Edit template" : "New template"}
              </h2>
              <p className="mt-1 text-ui-sm text-muted-foreground">
                Use 1–10 headings. Their order here is their order in the summary.
              </p>
            </div>
            <span className="shrink-0 font-mono text-meta text-muted-foreground">
              {editor.headings.length}/10
            </span>
          </div>

          <div className="mt-6">
            <label htmlFor="template-name" className="block text-ui-sm font-medium text-foreground">
              Template name
            </label>
            <Input
              id="template-name"
              value={editor.name}
              onChange={(event) =>
                setEditor((current) => (current ? { ...current, name: event.target.value } : current))
              }
              maxLength={100}
              disabled={busy}
              autoFocus
              placeholder="Weekly review"
              className="mt-2 h-11 sm:h-10"
              size="lg"
            />
          </div>

          <fieldset className="mt-6" disabled={busy}>
            <legend className="text-ui-sm font-medium text-foreground">Headings</legend>
            <div className="mt-2 space-y-3">
              {editor.headings.map((heading, index) => (
                <div key={index} className="grid grid-cols-[1fr_auto] items-end gap-2 sm:flex sm:items-end">
                  <div className="min-w-0 flex-1">
                    <label
                      htmlFor={`template-heading-${index}`}
                      className="mb-1.5 block font-mono text-meta text-muted-foreground"
                    >
                      {String(index + 1).padStart(2, "0")}
                    </label>
                    <Input
                      id={`template-heading-${index}`}
                      value={heading}
                      onChange={(event) => {
                        const value = event.target.value;
                        updateHeadings((current) =>
                          current.map((item, itemIndex) => (itemIndex === index ? value : item)),
                        );
                      }}
                      maxLength={100}
                      placeholder={index === 0 ? "Key points" : "Next heading"}
                      className="h-11 sm:h-10"
                      size="lg"
                    />
                  </div>
                  <div className="flex gap-1">
                    <Button
                      variant="outline"
                      size="icon-lg"
                      aria-label={`Move heading ${index + 1} up`}
                      title="Move up"
                      disabled={index === 0}
                      onClick={() =>
                        updateHeadings((current) => {
                          const next = [...current];
                          [next[index - 1], next[index]] = [next[index], next[index - 1]];
                          return next;
                        })
                      }
                    >
                      ↑
                    </Button>
                    <Button
                      variant="outline"
                      size="icon-lg"
                      aria-label={`Move heading ${index + 1} down`}
                      title="Move down"
                      disabled={index === editor.headings.length - 1}
                      onClick={() =>
                        updateHeadings((current) => {
                          const next = [...current];
                          [next[index], next[index + 1]] = [next[index + 1], next[index]];
                          return next;
                        })
                      }
                    >
                      ↓
                    </Button>
                    <Button
                      variant="outline"
                      size="icon-lg"
                      aria-label={`Remove heading ${index + 1}`}
                      title="Remove heading"
                      disabled={editor.headings.length === 1}
                      onClick={() =>
                        updateHeadings((current) => current.filter((_, itemIndex) => itemIndex !== index))
                      }
                    >
                      ×
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </fieldset>

          <div className="mt-5 flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              disabled={busy || editor.headings.length >= 10}
              onClick={() => updateHeadings((current) => [...current, ""])}
            >
              Add heading
            </Button>
            <div className="flex gap-2 max-sm:w-full">
              <Button type="submit" loading={saving} disabled={busy}>
                {saving ? "Saving…" : editor.id ? "Save changes" : "Create template"}
              </Button>
              <Button variant="ghost" disabled={busy} onClick={() => setEditor(null)}>
                Cancel
              </Button>
            </div>
          </div>
        </form>
      )}

      <section className="py-7" aria-labelledby="saved-templates-heading">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2
              id="saved-templates-heading"
              className="font-heading text-h2 tracking-[-0.025em] text-foreground"
            >
              Saved templates
            </h2>
            <p className="mt-1 text-ui-sm text-muted-foreground">Reusable outlines for your meetings.</p>
          </div>
          <Button
            variant="outline"
            onClick={startCreate}
            disabled={loading || busy || editor !== null}
            className="shrink-0"
          >
            New template
          </Button>
        </div>

        <div className="mt-5">
          {loading ? (
            <AppState
              variant="loading"
              title="Loading your templates"
              description="Getting your saved heading outlines."
            />
          ) : loadError ? (
            <AppState variant="error" title="Templates unavailable" description={loadError}>
              <Button variant="outline" onClick={() => void loadTemplates()}>
                Try again
              </Button>
            </AppState>
          ) : templates.length === 0 ? (
            <AppState
              title="No saved templates yet"
              description="Create a template when you want an outline other than the built-in default."
            >
              {!editor && <Button onClick={startCreate}>Create your first template</Button>}
            </AppState>
          ) : (
            <ol className="border-t border-border">
              {templates.map((template, templateIndex) => (
                <li key={template.id} className="border-b border-border py-6">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex min-w-0 items-baseline gap-3">
                      <span className="shrink-0 font-mono text-meta text-muted-foreground">
                        {String(templateIndex + 1).padStart(2, "0")}
                      </span>
                      <h3 className="break-words font-heading text-h3 tracking-[-0.02em] text-foreground">
                        {template.name}
                      </h3>
                    </div>
                    <div className="flex shrink-0 gap-2 sm:pl-4">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => startEdit(template)}
                        disabled={busy}
                      >
                        Edit
                      </Button>
                      <Button
                        variant="destructive-outline"
                        size="sm"
                        onClick={() => {
                          setConfirmDeleteId(template.id);
                          setActionError(null);
                          setNotice(null);
                        }}
                        disabled={busy}
                      >
                        Delete
                      </Button>
                    </div>
                  </div>

                  <ol className="mt-4 grid gap-2 sm:grid-cols-2">
                    {template.headings.map((heading, index) => (
                      <li key={`${index}-${heading}`} className="flex min-w-0 items-baseline gap-2 text-ui-sm">
                        <span className="shrink-0 font-mono text-meta text-muted-foreground">{index + 1}.</span>
                        <span className="break-words text-foreground">{heading}</span>
                      </li>
                    ))}
                  </ol>

                  {confirmDeleteId === template.id && (
                    <div className="mt-5 border-t border-destructive/25 pt-4">
                      <p className="text-ui-sm font-medium text-foreground">Delete “{template.name}”?</p>
                      <p className="mt-1 max-w-xl text-ui-sm leading-relaxed text-muted-foreground">
                        Existing summaries stay intact. Meetings using this template return to the built-in default for future summaries.
                      </p>
                      <div className="mt-3 flex gap-2">
                        <Button
                          variant="destructive"
                          size="sm"
                          loading={deletingId === template.id}
                          disabled={busy}
                          onClick={() => void deleteTemplate(template.id)}
                        >
                          {deletingId === template.id ? "Deleting…" : "Delete template"}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={busy}
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ol>
          )}
        </div>
      </section>
    </div>
  );
}

async function readJson<T>(response: Response): Promise<T | null> {
  try {
    return (await response.json()) as T;
  } catch {
    return null;
  }
}
