"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { MeetingDetails } from "@/lib/meeting-payload";
import {
  SUMMARY_LANGUAGES,
  summaryLanguageLabel,
  type SummaryLanguage,
} from "@/lib/summary-options";

interface SummaryTemplateOption {
  id: string;
  name: string;
  headings: string[];
}

export function GuidedSummaryPanel({
  meeting,
  onUpdated,
}: {
  meeting: MeetingDetails;
  onUpdated: () => Promise<void>;
}) {
  const [templates, setTemplates] = useState<SummaryTemplateOption[]>([]);
  const [templateError, setTemplateError] = useState(false);
  const [notes, setNotes] = useState(meeting.privateNotes ?? "");
  const [templateId, setTemplateId] = useState(meeting.summaryTemplateId ?? "");
  const [language, setLanguage] = useState<SummaryLanguage>(meeting.summaryLanguage);
  const [savingNotes, setSavingNotes] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/summary-templates")
      .then(async (response) => {
        if (!response.ok) throw new Error("Template list unavailable");
        return response.json() as Promise<{ templates?: SummaryTemplateOption[] }>;
      })
      .then((data) => {
        if (active) setTemplates(data.templates ?? []);
      })
      .catch(() => {
        if (active) setTemplateError(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setNotes(meeting.privateNotes ?? "");
    setTemplateId(meeting.summaryTemplateId ?? "");
    setLanguage(meeting.summaryLanguage);
  }, [meeting.privateNotes, meeting.summaryTemplateId, meeting.summaryLanguage]);

  const notesDirty = notes.trim() !== (meeting.privateNotes ?? "").trim();
  const busy = savingNotes || regenerating;
  const currentTemplateName = meeting.summaryTemplateId
    ? meeting.summaryTemplateName ?? "Saved template"
    : "Built-in default";

  const saveNotes = async () => {
    setSavingNotes(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/meetings/${meeting.id}/notes`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ privateNotes: notes }),
      });
      const data = await readError(response);
      if (!response.ok) throw new Error(data ?? "Could not save private notes.");
      await onUpdated();
      setNotice("Private notes saved. Regenerate when you are ready to use them.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save private notes.");
    } finally {
      setSavingNotes(false);
    }
  };

  const regenerate = async () => {
    if (notesDirty) {
      setError("Save your private notes before regenerating so the summary uses the latest guidance.");
      return;
    }
    setRegenerating(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/meetings/${meeting.id}/summary`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          summaryTemplateId: templateId || null,
          summaryLanguage: language,
        }),
      });
      const data = await readError(response);
      if (!response.ok) {
        throw new Error(data ?? "Could not regenerate the summary. The existing summary is unchanged.");
      }
      await onUpdated();
      setNotice("Summary regenerated with source passages. Edited and completed actions were preserved.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not regenerate the summary.");
    } finally {
      setRegenerating(false);
    }
  };

  return (
    <details className="mb-5 border-b border-border pb-5">
      <summary className="cursor-pointer list-none text-ui-sm font-medium text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring">
        Notes & format
        <span className="ml-2 font-normal text-muted-foreground">
          {currentTemplateName} · {summaryLanguageLabel(meeting.summaryLanguage)}
        </span>
      </summary>
      <div className="mt-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-ui-sm font-medium text-foreground">
            Summary template
            <select
              value={templateId}
              onChange={(event) => setTemplateId(event.target.value)}
              disabled={busy}
              className="mt-2 h-10 w-full rounded-md border border-input bg-background px-3 text-ui-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">Default — Key Points / Decisions / Next Steps</option>
              {templates.map((template) => (
                <option key={template.id} value={template.id}>{template.name}</option>
              ))}
            </select>
          </label>
          <label className="text-ui-sm font-medium text-foreground">
            Summary output language
            <select
              value={language}
              onChange={(event) => setLanguage(event.target.value as SummaryLanguage)}
              disabled={busy}
              className="mt-2 h-10 w-full rounded-md border border-input bg-background px-3 text-ui-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {SUMMARY_LANGUAGES.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
        </div>
        <p className="mt-2 text-meta text-muted-foreground">
          Reuse and edit heading templates in <Link href="/app/settings/summary" className="underline underline-offset-4">Summary templates settings</Link>.
          {templateError ? " Saved templates could not be loaded; the built-in default is still available." : ""}
        </p>

        <label htmlFor="private-summary-notes" className="mt-5 block text-ui-sm font-medium text-foreground">
          Private notes
        </label>
        <Textarea
          id="private-summary-notes"
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          maxLength={10_000}
          disabled={busy}
          placeholder="Emphasise pricing objections and exact numbers"
          className="mt-2"
        />
        <div className="mt-1 flex justify-between gap-3 text-meta text-muted-foreground">
          <span>Guide selection and emphasis only; notes are not meeting evidence.</span>
          <span className="shrink-0 tabular-nums">{notes.length.toLocaleString()}/10,000</span>
        </div>
        <p className="mt-3 text-meta leading-relaxed text-muted-foreground">
          Private notes are excluded from public shares and exports. When used to guide a summary, they are sent to the configured AI provider.
        </p>

        {error && <Alert variant="error" className="mt-4"><AlertDescription>{error}</AlertDescription></Alert>}
        {notice && <p role="status" className="mt-4 text-ui-sm text-success-foreground">{notice}</p>}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={saveNotes} loading={savingNotes} disabled={busy || !notesDirty}>
            {savingNotes ? "Saving…" : "Save notes"}
          </Button>
          <Button size="sm" onClick={regenerate} loading={regenerating} disabled={busy}>
            {regenerating ? "Regenerating…" : "Regenerate summary"}
          </Button>
          {notesDirty && <span className="text-meta text-muted-foreground">Save notes before regenerating with them.</span>}
        </div>
      </div>
    </details>
  );
}

async function readError(response: Response): Promise<string | null> {
  const data = (await response.json().catch(() => null)) as { error?: string } | null;
  return data?.error ?? null;
}
