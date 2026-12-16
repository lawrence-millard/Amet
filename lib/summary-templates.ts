import { and, eq, ne, sql } from "drizzle-orm";

import { db, schema } from "@/db";
import {
  MAX_NAME_LENGTH,
  parseCustomHeadings,
} from "@/lib/validation";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const TEMPLATE_QUERY_COLUMNS = {
  id: true,
  name: true,
  headings: true,
  createdAt: true,
  updatedAt: true,
} as const;

const TEMPLATE_RETURNING = {
  id: schema.summaryTemplates.id,
  name: schema.summaryTemplates.name,
  headings: schema.summaryTemplates.headings,
  createdAt: schema.summaryTemplates.createdAt,
  updatedAt: schema.summaryTemplates.updatedAt,
};

export interface SummaryTemplate {
  id: string;
  name: string;
  headings: string[];
  createdAt: Date;
  updatedAt: Date;
}

export class SummaryTemplateNameConflictError extends Error {
  constructor() {
    super("A template with this name already exists.");
    this.name = "SummaryTemplateNameConflictError";
  }
}

export type ParsedSummaryTemplateName =
  | { ok: true; name: string }
  | { ok: false; error: string };

export function parseSummaryTemplateName(
  raw: unknown,
): ParsedSummaryTemplateName {
  if (typeof raw !== "string") {
    return { ok: false, error: "Name must be a string." };
  }
  const name = raw.trim();
  if (!name) return { ok: false, error: "Name is required." };
  if (name.length > MAX_NAME_LENGTH) {
    return {
      ok: false,
      error: `Name must be ${MAX_NAME_LENGTH} characters or fewer.`,
    };
  }
  return { ok: true, name };
}

export type ParsedSummaryTemplateHeadings =
  | { ok: true; headings: string[] }
  | { ok: false; error: string };

export function parseSummaryTemplateHeadings(
  raw: unknown,
): ParsedSummaryTemplateHeadings {
  const parsed = parseCustomHeadings(raw);
  if (!parsed.ok) return parsed;
  if (!parsed.headings || parsed.headings.length === 0) {
    return { ok: false, error: "At least one heading is required." };
  }
  return { ok: true, headings: parsed.headings };
}

export async function findOwnedSummaryTemplate(
  templateId: string,
  userId: string,
): Promise<SummaryTemplate | null> {
  if (!UUID_PATTERN.test(templateId) || !UUID_PATTERN.test(userId)) return null;

  const template = await db.query.summaryTemplates.findFirst({
    where: and(
      eq(schema.summaryTemplates.id, templateId),
      eq(schema.summaryTemplates.userId, userId),
    ),
    columns: TEMPLATE_QUERY_COLUMNS,
  });
  return template ?? null;
}

export async function listSummaryTemplates(
  userId: string,
): Promise<SummaryTemplate[]> {
  return db.query.summaryTemplates.findMany({
    where: eq(schema.summaryTemplates.userId, userId),
    columns: TEMPLATE_QUERY_COLUMNS,
    orderBy: (template, { asc }) => [asc(template.createdAt), asc(template.id)],
  });
}

export async function createSummaryTemplate(
  userId: string,
  values: { name: string; headings: string[] },
): Promise<SummaryTemplate> {
  await assertTemplateNameAvailable(userId, values.name);

  try {
    const [template] = await db
      .insert(schema.summaryTemplates)
      .values({ userId, ...values })
      .returning(TEMPLATE_RETURNING);
    return template;
  } catch (error) {
    if (isUniqueViolation(error)) throw new SummaryTemplateNameConflictError();
    throw error;
  }
}

export async function updateOwnedSummaryTemplate(
  templateId: string,
  userId: string,
  values: { name?: string; headings?: string[] },
): Promise<SummaryTemplate | null> {
  const existing = await findOwnedSummaryTemplate(templateId, userId);
  if (!existing) return null;

  if (values.name !== undefined) {
    await assertTemplateNameAvailable(userId, values.name, templateId);
  }

  try {
    const [template] = await db
      .update(schema.summaryTemplates)
      .set({ ...values, updatedAt: new Date() })
      .where(
        and(
          eq(schema.summaryTemplates.id, templateId),
          eq(schema.summaryTemplates.userId, userId),
        ),
      )
      .returning(TEMPLATE_RETURNING);
    return template ?? null;
  } catch (error) {
    if (isUniqueViolation(error)) throw new SummaryTemplateNameConflictError();
    throw error;
  }
}

export async function deleteOwnedSummaryTemplate(
  templateId: string,
  userId: string,
): Promise<boolean> {
  if (!UUID_PATTERN.test(templateId) || !UUID_PATTERN.test(userId)) return false;

  const deleted = await db
    .delete(schema.summaryTemplates)
    .where(
      and(
        eq(schema.summaryTemplates.id, templateId),
        eq(schema.summaryTemplates.userId, userId),
      ),
    )
    .returning({ id: schema.summaryTemplates.id });
  return deleted.length > 0;
}

async function assertTemplateNameAvailable(
  userId: string,
  name: string,
  excludeTemplateId?: string,
): Promise<void> {
  const duplicate = await db.query.summaryTemplates.findFirst({
    where: and(
      eq(schema.summaryTemplates.userId, userId),
      sql`lower(${schema.summaryTemplates.name}) = lower(${name})`,
      excludeTemplateId
        ? ne(schema.summaryTemplates.id, excludeTemplateId)
        : undefined,
    ),
    columns: { id: true },
  });
  if (duplicate) throw new SummaryTemplateNameConflictError();
}

function isUniqueViolation(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  if ("code" in error && error.code === "23505") return true;
  return "cause" in error && isUniqueViolation(error.cause);
}
