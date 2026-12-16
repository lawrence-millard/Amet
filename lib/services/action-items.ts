import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { normalizeForMatch } from "./citations";
import type { ActionItem } from "./types";

export async function persistGeneratedActionItems(
  meetingId: string,
  generated: readonly ActionItem[],
  guard: () => Promise<void> = async () => undefined,
): Promise<void> {
  const existing = await db.query.actionItems.findMany({
    where: eq(schema.actionItems.meetingId, meetingId),
    orderBy: (action, { asc: ascending }) => [ascending(action.createdAt), ascending(action.id)],
  });
  const used = new Set<string>();

  for (const [index, item] of generated.entries()) {
    await guard();
    const match = findExistingAction(existing, used, item, index);
    if (match) {
      used.add(match.id);
      if (item.segmentId && match.segmentId !== item.segmentId) {
        await db
          .update(schema.actionItems)
          .set({ segmentId: item.segmentId, updatedAt: new Date() })
          .where(eq(schema.actionItems.id, match.id));
      }
      continue;
    }

    await db.insert(schema.actionItems).values({
      meetingId,
      description: item.description,
      ownerHint: item.ownerHint,
      done: false,
      segmentId: item.segmentId,
    });
  }
}

function findExistingAction<
  T extends {
    id: string;
    description: string;
    segmentId: string | null;
  },
>(
  existing: T[],
  used: ReadonlySet<string>,
  generated: ActionItem,
  index: number,
): T | undefined {
  const available = existing.filter((action) => !used.has(action.id));
  if (generated.segmentId) {
    const receiptMatch = available.find(
      (action) => action.segmentId === generated.segmentId,
    );
    if (receiptMatch) return receiptMatch;
  }

  const description = normalizeForMatch(generated.description);
  const descriptionMatch = available.find(
    (action) => normalizeForMatch(action.description) === description,
  );
  if (descriptionMatch) return descriptionMatch;

  const indexed = existing[index];
  return indexed && !used.has(indexed.id) ? indexed : undefined;
}

