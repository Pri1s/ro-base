import { NextRequest, NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth";
import {
  upsertDatastoreSchemaForExperience,
  listDatastoreSchemasForExperience,
  type DatastoreFieldType,
  type DatastoreSchemaField,
} from "@/lib/db";

const ALLOWED_FIELD_TYPES: DatastoreFieldType[] = ["number", "string", "boolean", "array"];

function isFieldType(value: unknown): value is DatastoreFieldType {
  return typeof value === "string" && ALLOWED_FIELD_TYPES.includes(value as DatastoreFieldType);
}

function parseSchemaFields(input: unknown): DatastoreSchemaField[] | null {
  if (!Array.isArray(input)) {
    return null;
  }

  const fields: DatastoreSchemaField[] = [];

  for (const candidate of input) {
    if (
      typeof candidate !== "object" ||
      candidate === null ||
      !("name" in candidate) ||
      !("type" in candidate)
    ) {
      return null;
    }

    const name = typeof candidate.name === "string" ? candidate.name.trim() : "";
    const type = candidate.type;

    if (!name || !isFieldType(type)) {
      return null;
    }

    fields.push({ name, type });
  }

  return fields;
}

export async function GET(req: NextRequest) {
  const universeId = req.headers.get("x-universe-id");

  if (!universeId) {
    return NextResponse.json({ error: "Missing x-universe-id" }, { status: 400 });
  }

  const session = await getAuthSession();
  const userId = session?.user?.id;

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const schemas = await listDatastoreSchemasForExperience(userId, universeId);
    return NextResponse.json({ schemas }, { status: 200 });
  } catch {
    return NextResponse.json({ error: "Failed to load datastore schemas." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const universeId = req.headers.get("x-universe-id");

  if (!universeId) {
    return NextResponse.json({ error: "Missing x-universe-id" }, { status: 400 });
  }

  const session = await getAuthSession();
  const userId = session?.user?.id;

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await req.json()) as unknown;

    if (
      typeof body !== "object" ||
      body === null ||
      !("datastoreName" in body) ||
      typeof body.datastoreName !== "string"
    ) {
      return NextResponse.json({ error: "Missing datastoreName." }, { status: 400 });
    }

    const datastoreName = body.datastoreName.trim();
    const fields = parseSchemaFields("fields" in body ? body.fields : null);

    if (!datastoreName) {
      return NextResponse.json({ error: "Missing datastoreName." }, { status: 400 });
    }

    if (fields === null) {
      return NextResponse.json({ error: "Invalid schema fields." }, { status: 400 });
    }

    const schema = await upsertDatastoreSchemaForExperience({
      userId,
      universeId,
      datastoreName,
      fields,
    });

    return NextResponse.json({ schema }, { status: 200 });
  } catch {
    return NextResponse.json({ error: "Failed to save datastore schema." }, { status: 500 });
  }
}
