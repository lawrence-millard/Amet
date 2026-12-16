"use client";

import { Button } from "@/components/ui/button";
import { CardPanel } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { MeetingAction, TranscriptSegment } from "@/lib/meeting-payload";
import { PanelEmpty } from "./shared";
import { SourceReceipt } from "./source-receipt";

export function ActionsPanel({
  actions,
  transcript,
  openActions,
  editingActionId,
  editDescription,
  editOwner,
  savingAction,
  onToggleAction,
  onEditAction,
  onEditDescriptionChange,
  onEditOwnerChange,
  onSaveAction,
  onCancelEdit,
  onCitation,
}: {
  actions: MeetingAction[];
  transcript: TranscriptSegment[];
  openActions: number;
  editingActionId: string | null;
  editDescription: string;
  editOwner: string;
  savingAction: boolean;
  onToggleAction: (actionId: string, done: boolean) => void;
  onEditAction: (action: MeetingAction) => void;
  onEditDescriptionChange: (value: string) => void;
  onEditOwnerChange: (value: string) => void;
  onSaveAction: (actionId: string) => void;
  onCancelEdit: () => void;
  onCitation: (segmentId: string) => void;
}) {
  return (
    <section id="panel-actions" role="tabpanel" aria-labelledby="tab-actions" tabIndex={0}>
      <CardPanel className="p-5 sm:p-7">
        {actions.length === 0 ? <PanelEmpty title="No action items extracted" description="Tasks and owners found in the conversation will appear here." /> : (
          <div className="mx-auto max-w-reading">
            <div className="mb-5 flex items-center justify-between gap-3">
              <h2 className="text-ui-sm font-semibold text-foreground">Action items</h2>
              <span className="text-meta text-muted-foreground">{openActions} open · {actions.length} total</span>
            </div>
            <ul className="border-t border-foreground">
              {actions.map((a) => (
                <li key={a.id} className={`flex items-start gap-3 border-b border-border py-4 ${a.done ? "opacity-60" : ""}`}>
                  {editingActionId !== a.id && (
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={a.done}
                      aria-label={a.done ? "Mark as not done" : "Mark as done"}
                      onClick={() => onToggleAction(a.id, a.done)}
                      className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-sm border outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring ${a.done ? "border-primary bg-primary" : "border-input bg-card hover:border-ring"}`}
                    >
                      {a.done && <svg viewBox="0 0 12 12" fill="none" aria-hidden="true" className="size-3 text-primary-foreground"><path d="M2.5 6l2.5 2.5L9.5 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>}
                    </button>
                  )}
                  {editingActionId === a.id ? (
                    <div className="min-w-0 flex-1">
                      <Input type="text" value={editDescription} onChange={(e) => onEditDescriptionChange(e.target.value)} aria-label="Action item description" size="lg" />
                      <Input type="text" value={editOwner} onChange={(e) => onEditOwnerChange(e.target.value)} placeholder="Owner (optional)" aria-label="Action item owner" className="mt-2" />
                      <div className="mt-3 flex items-center gap-2">
                        <Button size="sm" onClick={() => onSaveAction(a.id)} loading={savingAction} disabled={!editDescription.trim()}>Save</Button>
                        <Button size="sm" variant="outline" onClick={onCancelEdit}>Cancel</Button>
                      </div>
                    </div>
                  ) : (
                    <div className="min-w-0 flex-1">
                      <p className={`text-ui leading-relaxed ${a.done ? "text-muted-foreground line-through" : "text-foreground"}`}>{a.description}</p>
                      {a.ownerHint && <p className="mt-1.5 text-meta text-muted-foreground">Suggested owner: <span className="font-medium">{a.ownerHint}</span></p>}
                      {a.segmentId && (
                        <div className="mt-2">
                          <SourceReceipt
                            citation={{ segmentId: a.segmentId, textSnippet: transcript.find((segment) => segment.id === a.segmentId)?.text ?? "Source passage" }}
                            segment={transcript.find((segment) => segment.id === a.segmentId)}
                            onCitation={onCitation}
                          />
                        </div>
                      )}
                    </div>
                  )}
                  {editingActionId !== a.id && <Button variant="ghost" size="sm" onClick={() => onEditAction(a)} aria-label={`Edit action item: ${a.description}`} className="-mr-2 -mt-1 text-muted-foreground">Edit</Button>}
                </li>
              ))}
            </ul>
            {actions.some((action) => !action.segmentId) && (
              <p className="mt-4 text-meta leading-relaxed text-muted-foreground">
                Receipts unavailable for older action items — regenerate the summary to add available sources without changing edited or completed actions.
              </p>
            )}
            <p className="mt-4 text-meta leading-relaxed text-muted-foreground">Action items are extracted from the transcript. Owners are suggestions, not assignments.</p>
          </div>
        )}
      </CardPanel>
    </section>
  );
}
