import { NextResponse } from "next/server";

import { requireUser } from "@/lib/auth";
import {
  deleteOwnedSummaryTemplate,
  findOwnedSummaryTemplate,
  parseSummaryTemplateHeadings,
  parseSummaryTemplateName,
  SummaryTemplateNameConflictError,
  updateOwnedSummaryTemplate,
} from "@/lib/summary-templates";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { dbId } = await requireUser();
  const { id } = await params;

  const existing = await findOwnedSummaryTemplate(id, dbId);
  if (!existing) return templateNotFound();

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON body." },
      { status: 400 },
    );
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON body." },
      { status: 400 },
    );
  }

  const input = body as Record<string, unknown>;
  if (!("name" in input) && !("headings" in input)) {
    return NextResponse.json(
      { ok: false, error: "Provide a name or headings to update." },
      { status: 400 },
    );
  }

  const values: { name?: string; headings?: string[] } = {};
  if ("name" in input) {
    const parsed = parseSummaryTemplateName(input.name);
    if (!parsed.ok) {
      return NextResponse.json(
        { ok: false, error: parsed.error },
        { status: 400 },
      );
    }
    values.name = parsed.name;
  }
  if ("headings" in input) {
    const parsed = parseSummaryTemplateHeadings(input.headings);
    if (!parsed.ok) {
      return NextResponse.json(
        { ok: false, error: parsed.error },
        { status: 400 },
      );
    }
    values.headings = parsed.headings;
  }

  try {
    const template = await updateOwnedSummaryTemplate(id, dbId, values);
    if (!template) return templateNotFound();
    return NextResponse.json({ template });
  } catch (error) {
    if (error instanceof SummaryTemplateNameConflictError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: 409 },
      );
    }
    throw error;
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { dbId } = await requireUser();
  const { id } = await params;

  const deleted = await deleteOwnedSummaryTemplate(id, dbId);
  if (!deleted) return templateNotFound();
  return NextResponse.json({ ok: true });
}

function templateNotFound() {
  return NextResponse.json(
    { ok: false, error: "Template not found." },
    { status: 404 },
  );
}
