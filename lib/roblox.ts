export interface ExperienceSummary {
  id: string;
  universeId: string;
  name: string | null;
  thumbnailUrl: string | null;
  createdAt: string;
  lastAccessedAt: string | null;
}

export type DatastoreFieldType = "number" | "string" | "boolean" | "array";

export interface DatastoreSchemaField {
  name: string;
  type: DatastoreFieldType;
}

export interface DatastoreSchema {
  id: string;
  datastoreName: string;
  fields: DatastoreSchemaField[];
  updatedAt: string;
}

export interface AuditLogEntry {
  id: string;
  datastoreName: string;
  entryKey: string;
  action: "create" | "edit" | "delete";
  previousValue: unknown;
  newValue: unknown;
  createdAt: string;
}

interface RobloxListItem {
  key?: string;
  name?: string;
}

interface RobloxListResponse {
  data?: RobloxListItem[];
  datastores?: RobloxListItem[];
  entries?: RobloxListItem[];
  experiences?: ExperienceSummary[];
  experience?: ExperienceSummary;
}

export class RobloxRequestError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "RobloxRequestError";
    this.status = status;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function extractErrorMessage(payload: unknown): string | null {
  if (typeof payload === "string" && payload.trim()) {
    return payload;
  }

  if (isRecord(payload) && typeof payload.error === "string") {
    return payload.error;
  }

  return null;
}

async function parseJsonResponse(res: Response): Promise<unknown> {
  const text = await res.text();

  if (!text) {
    return null;
  }

  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

async function proxyRequest<T>(input: RequestInfo | URL, init?: RequestInit): Promise<T> {
  const res = await fetch(input, init);
  const payload = await parseJsonResponse(res);

  if (!res.ok) {
    const message = extractErrorMessage(payload) ?? `Request failed with status ${res.status}`;
    throw new RobloxRequestError(message, res.status);
  }

  return payload as T;
}

export function isRobloxAuthError(error: unknown): boolean {
  return error instanceof RobloxRequestError && error.status === 401;
}

function extractNamedList(
  payload: unknown,
  collectionKeys: Array<keyof RobloxListResponse>,
  itemKey: keyof RobloxListItem,
): string[] {
  if (Array.isArray(payload)) {
    return payload
      .map((item) => {
        if (typeof item === "string") {
          return item;
        }

        if (isRecord(item) && typeof item[itemKey] === "string") {
          return item[itemKey];
        }

        return null;
      })
      .filter((item): item is string => item !== null);
  }

  if (!isRecord(payload)) {
    return [];
  }

  for (const key of collectionKeys) {
    const collection = payload[key];

    if (!Array.isArray(collection)) {
      continue;
    }

    return collection
      .map((item) => {
        if (typeof item === "string") {
          return item;
        }

        if (isRecord(item) && typeof item[itemKey] === "string") {
          return item[itemKey];
        }

        return null;
      })
      .filter((item): item is string => item !== null);
  }

  return [];
}

function parseStoredEntryValue(payload: unknown): unknown {
  const candidate = isRecord(payload) && "value" in payload ? payload.value : payload;

  if (typeof candidate !== "string") {
    return candidate;
  }

  try {
    return JSON.parse(candidate) as unknown;
  } catch {
    return candidate;
  }
}

export async function listExperiences(): Promise<ExperienceSummary[]> {
  const payload = await proxyRequest<{ experiences?: ExperienceSummary[] }>("/api/experiences");
  return payload.experiences ?? [];
}

export async function addExperience(input: {
  apiKey: string;
  universeId: string;
}): Promise<ExperienceSummary> {
  const payload = await proxyRequest<{ experience: ExperienceSummary }>("/api/experiences", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });

  return payload.experience;
}

export async function deleteExperience(universeId: string): Promise<void> {
  await proxyRequest(`/api/experiences/${encodeURIComponent(universeId)}`, {
    method: "DELETE",
  });
}

export async function listDatastoreSchemas(universeId: string): Promise<DatastoreSchema[]> {
  const payload = await proxyRequest<{ schemas?: Array<{ id: string; datastore_name: string; fields: DatastoreSchemaField[]; updated_at: string; }> }>("/api/datastores/schemas", {
    method: "GET",
    headers: { "x-universe-id": universeId },
  });

  return (payload.schemas ?? []).map((schema) => ({
    id: schema.id,
    datastoreName: schema.datastore_name,
    fields: Array.isArray(schema.fields) ? schema.fields : [],
    updatedAt: schema.updated_at,
  }));
}

export async function saveDatastoreSchema(input: {
  universeId: string;
  datastoreName: string;
  fields: DatastoreSchemaField[];
}): Promise<DatastoreSchema> {
  const payload = await proxyRequest<{
    schema: { id: string; datastore_name: string; fields: DatastoreSchemaField[]; updated_at: string };
  }>("/api/datastores/schemas", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-universe-id": input.universeId,
    },
    body: JSON.stringify({
      datastoreName: input.datastoreName,
      fields: input.fields,
    }),
  });

  return {
    id: payload.schema.id,
    datastoreName: payload.schema.datastore_name,
    fields: Array.isArray(payload.schema.fields) ? payload.schema.fields : [],
    updatedAt: payload.schema.updated_at,
  };
}

export async function listDataStores(universeId: string): Promise<string[]> {
  const payload = await proxyRequest<unknown>("/api/datastores", {
    method: "GET",
    headers: { "x-universe-id": universeId },
  });

  return extractNamedList(payload, ["datastores", "data"], "name");
}

export interface ListEntriesResult {
  keys: string[];
  nextCursor: string | null;
}

export async function listEntries(
  universeId: string,
  datastoreName: string,
  cursor?: string,
): Promise<ListEntriesResult> {
  const headers: Record<string, string> = {
    "x-datastore-name": datastoreName,
    "x-universe-id": universeId,
  };

  if (cursor) {
    headers["x-cursor"] = cursor;
  }

  const payload = await proxyRequest<unknown>("/api/datastores/entries", {
    method: "GET",
    headers,
  });

  const keys = extractNamedList(payload, ["entries", "data"], "key");
  const nextCursor =
    isRecord(payload) && typeof payload.nextPageCursor === "string"
      ? payload.nextPageCursor
      : null;

  return { keys, nextCursor };
}

export async function getEntry(
  universeId: string,
  datastoreName: string,
  entryKey: string,
): Promise<unknown> {
  const payload = await proxyRequest<unknown>("/api/datastores/entry", {
    method: "GET",
    headers: {
      "x-datastore-name": datastoreName,
      "x-entry-key": entryKey,
      "x-universe-id": universeId,
    },
  });

  return parseStoredEntryValue(payload);
}

export async function updateEntry(
  universeId: string,
  datastoreName: string,
  entryKey: string,
  value: unknown,
): Promise<void> {
  await proxyRequest<unknown>("/api/datastores/entry/update", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-datastore-name": datastoreName,
      "x-entry-key": entryKey,
      "x-universe-id": universeId,
    },
    body: JSON.stringify(value),
  });
}

export async function deleteEntry(
  universeId: string,
  datastoreName: string,
  entryKey: string,
): Promise<void> {
  await proxyRequest<unknown>("/api/datastores/entry/delete", {
    method: "DELETE",
    headers: {
      "x-datastore-name": datastoreName,
      "x-entry-key": entryKey,
      "x-universe-id": universeId,
    },
  });
}

export async function listAuditEntries(experienceId: string): Promise<AuditLogEntry[]> {
  const payload = await proxyRequest<{
    entries?: Array<{
      id: string;
      datastore_name: string;
      entry_key: string;
      action: "create" | "edit" | "delete";
      prev_value: unknown;
      new_value: unknown;
      created_at: string;
    }>;
  }>(`/api/audit?experienceId=${encodeURIComponent(experienceId)}`);

  return (payload.entries ?? []).map((entry) => ({
    id: entry.id,
    datastoreName: entry.datastore_name,
    entryKey: entry.entry_key,
    action: entry.action,
    previousValue: entry.prev_value,
    newValue: entry.new_value,
    createdAt: entry.created_at,
  }));
}
