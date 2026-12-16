import { NextResponse } from "next/server";

import { requireUser } from "@/lib/auth";
import {
  createSummaryTemplate,
  listSummaryTemplates,
  parseSummaryTemplateHeadings,
  parseSummaryTemplateName,
  SummaryTemplateNameConflictError,
} from "@/lib/summary-templates";

export async function GET() {
  const { dbId } = await requireUser();
  const templates = await listSummaryTemplates(dbId);
  return NextResponse.json({ templates });
}

export async function POST(request: Request) {
  const { dbId } = await requireUser();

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
  const parsedName = parseSummaryTemplateName(input.name);
  if (!parsedName.ok) {
    return NextResponse.json(
      { ok: false, error: parsedName.error },
      { status: 400 },
    );
  }
  const parsedHeadings = parseSummaryTemplateHeadings(input.headings);
  if (!parsedHeadings.ok) {
    return NextResponse.json(
      { ok: false, error: parsedHeadings.error },
      { status: 400 },
    );
  }

  try {
    const template = await createSummaryTemplate(dbId, {
      name: parsedName.name,
      headings: parsedHeadings.headings,
    });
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
