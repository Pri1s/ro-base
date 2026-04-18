import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { decrypt } from "@/lib/encryption";

// ── User ─────────────────────────────────────────────────────────────────────

export interface UserRecord {
  id: string;
  email: string | null;
  roblox_user_id: string;
  roblox_username: string | null;
  roblox_display_name: string | null;
  roblox_avatar_url: string | null;
  created_at: string;
  updated_at: string;
}

// ── Experience ────────────────────────────────────────────────────────────────

export interface ExperienceRecord {
  id: string;
  user_id: string;
  universe_id: string;
  name: string | null;
  thumbnail_url: string | null;
  api_credential_id: string | null;
  created_at: string;
  updated_at: string;
  last_accessed_at: string | null;
}

export interface ExperienceSummary {
  id: string;
  universeId: string;
  name: string | null;
  thumbnailUrl: string | null;
  createdAt: string;
  lastAccessedAt: string | null;
}

// ── Datastore schemas ────────────────────────────────────────────────────────

export type DatastoreFieldType = "number" | "string" | "boolean" | "array";

export interface DatastoreSchemaField {
  name: string;
  type: DatastoreFieldType;
}

export interface DatastoreSchemaRecord {
  id: string;
  experience_id: string;
  universe_id: string;
  datastore_name: string;
  fields: DatastoreSchemaField[];
  created_at: string;
  updated_at: string;
}

// ── Audit ─────────────────────────────────────────────────────────────────────

export interface AuditEntryInput {
  experienceId: string | null;
  universeId: string;
  datastoreName: string;
  datastoreScope: string;
  entryKey: string;
  entryVersion: string | null;
  action: "create" | "edit" | "delete";
  prevValue: unknown;
  newValue: unknown;
  entryUserIds: string[] | null;
  entryAttributes: Record<string, unknown> | null;
  actorUserId: string;
  requestId?: string;
}

export interface AuditLogRecord {
  id: string;
  experience_id: string | null;
  universe_id: string;
  datastore_name: string;
  datastore_scope: string;
  entry_key: string;
  entry_version: string | null;
  action: string;
  prev_value: unknown;
  new_value: unknown;
  entry_user_ids: string[] | null;
  entry_attributes: Record<string, unknown> | null;
  actor_user_id: string | null;
  request_id: string | null;
  created_at: string;
}

// ── Client ────────────────────────────────────────────────────────────────────

function getSupabaseClient(): SupabaseClient {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    throw new Error(
      "Supabase is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.",
    );
  }

  return createClient(url, key, { auth: { persistSession: false } });
}

// ── User operations ───────────────────────────────────────────────────────────

export interface UpsertUserInput {
  robloxUserId: string;
  robloxUsername: string | null;
  robloxDisplayName: string | null;
  robloxAvatarUrl: string | null;
  email?: string | null;
}

export async function upsertUser(input: UpsertUserInput): Promise<UserRecord> {
  const db = getSupabaseClient();
  const { data, error } = await db
    .from("users")
    .upsert(
      {
        roblox_user_id: input.robloxUserId,
        roblox_username: input.robloxUsername,
        roblox_display_name: input.robloxDisplayName,
        roblox_avatar_url: input.robloxAvatarUrl,
        email: input.email ?? null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "roblox_user_id" },
    )
    .select("*")
    .single<UserRecord>();

  if (error) throw new Error(error.message);
  return data;
}

export async function getUserByRobloxId(robloxUserId: string): Promise<UserRecord | null> {
  const db = getSupabaseClient();
  const { data, error } = await db
    .from("users")
    .select("*")
    .eq("roblox_user_id", robloxUserId)
    .maybeSingle<UserRecord>();

  if (error) throw new Error(error.message);
  return data;
}

// ── Experience operations ─────────────────────────────────────────────────────

function mapExperienceSummary(row: {
  id: string;
  universe_id: string;
  name: string | null;
  thumbnail_url: string | null;
  created_at: string;
  last_accessed_at: string | null;
}): ExperienceSummary {
  return {
    id: row.id,
    universeId: row.universe_id,
    name: row.name,
    thumbnailUrl: row.thumbnail_url,
    createdAt: row.created_at,
    lastAccessedAt: row.last_accessed_at,
  };
}

export async function listExperiencesForUser(userId: string): Promise<ExperienceSummary[]> {
  const db = getSupabaseClient();
  const { data, error } = await db
    .from("experiences")
    .select("id, universe_id, name, thumbnail_url, created_at, last_accessed_at")
    .eq("user_id", userId)
    .order("last_accessed_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);
  return (data ?? []).map((row) =>
    mapExperienceSummary({
      ...row,
      created_at: row.created_at ?? new Date(0).toISOString(),
    }),
  );
}

export async function getExperienceForUser(
  userId: string,
  universeId: string,
): Promise<{ id: string; universe_id: string; name: string | null } | null> {
  const db = getSupabaseClient();
  const { data, error } = await db
    .from("experiences")
    .select("id, universe_id, name")
    .eq("user_id", userId)
    .eq("universe_id", universeId)
    .maybeSingle<{ id: string; universe_id: string; name: string | null }>();

  if (error) throw new Error(error.message);
  return data;
}

export async function saveExperienceForUser(input: {
  apiKeyEncrypted: string;
  credentialLabel: string;
  name: string | null;
  thumbnailUrl: string | null;
  universeId: string;
  userId: string;
}): Promise<ExperienceSummary> {
  const db = getSupabaseClient();

  // 1. Upsert the experience row
  const { data: expData, error: expError } = await db
    .from("experiences")
    .upsert(
      {
        user_id: input.userId,
        universe_id: input.universeId,
        name: input.name,
        thumbnail_url: input.thumbnailUrl,
        last_accessed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,universe_id" },
    )
    .select("id, universe_id, name, thumbnail_url, created_at, last_accessed_at")
    .single<{
      id: string;
      universe_id: string;
      name: string | null;
      thumbnail_url: string | null;
      created_at: string;
      last_accessed_at: string | null;
    }>();

  if (expError) throw new Error(expError.message);

  // 2. Insert (or reuse) the credential row
  const { data: credData, error: credError } = await db
    .from("api_credentials")
    .insert({
      user_id: input.userId,
      label: input.credentialLabel,
      secret_encrypted: input.apiKeyEncrypted,
      status: "active",
    })
    .select("id")
    .single<{ id: string }>();

  if (credError) throw new Error(credError.message);

  // 3. Link credential → experience
  const { error: joinError } = await db
    .from("experience_credentials")
    .upsert(
      {
        experience_id: expData.id,
        api_credential_id: credData.id,
      },
      { onConflict: "experience_id,api_credential_id" },
    );

  if (joinError) throw new Error(joinError.message);

  return mapExperienceSummary({
    ...expData,
    created_at: expData.created_at ?? new Date().toISOString(),
  });
}

export async function deleteExperienceForUser(
  userId: string,
  universeId: string,
): Promise<boolean> {
  const db = getSupabaseClient();
  const { data, error } = await db
    .from("experiences")
    .delete()
    .eq("user_id", userId)
    .eq("universe_id", universeId)
    .select("id");

  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}

export async function getActiveCredentialForExperience(
  userId: string,
  universeId: string,
): Promise<string | null> {
  const db = getSupabaseClient();

  // Resolve experience → active credential → decrypt secret
  const { data, error } = await db
    .from("experiences")
    .select(
      "id, experience_credentials(api_credential_id, api_credentials(secret_encrypted, status))",
    )
    .eq("user_id", userId)
    .eq("universe_id", universeId)
    .maybeSingle<{
      id: string;
      experience_credentials: Array<{
        api_credential_id: string;
        api_credentials: { secret_encrypted: string; status: string } | null;
      }>;
    }>();

  if (error) throw new Error(error.message);
  if (!data) return null;

  const activeLink = data.experience_credentials.find(
    (link) => link.api_credentials?.status === "active",
  );

  if (!activeLink?.api_credentials) return null;
  return decrypt(activeLink.api_credentials.secret_encrypted);
}

export async function touchExperienceAccess(userId: string, universeId: string): Promise<void> {
  const db = getSupabaseClient();
  const { error } = await db
    .from("experiences")
    .update({ last_accessed_at: new Date().toISOString() })
    .eq("user_id", userId)
    .eq("universe_id", universeId);

  if (error) throw new Error(error.message);
}

// ── Datastore schema operations ──────────────────────────────────────────────

function sanitizeDatastoreSchemaFields(fields: DatastoreSchemaField[]): DatastoreSchemaField[] {
  const seen = new Set<string>();
  const result: DatastoreSchemaField[] = [];

  for (const field of fields) {
    const name = field.name.trim();

    if (!name) {
      continue;
    }

    const dedupeKey = name.toLowerCase();

    if (seen.has(dedupeKey)) {
      continue;
    }

    seen.add(dedupeKey);
    result.push({ name, type: field.type });
  }

  return result;
}

export async function listDatastoreSchemasForExperience(
  userId: string,
  universeId: string,
): Promise<DatastoreSchemaRecord[]> {
  const experience = await getExperienceForUser(userId, universeId);

  if (!experience) {
    return [];
  }

  const db = getSupabaseClient();
  const { data, error } = await db
    .from("datastore_schemas")
    .select("*")
    .eq("experience_id", experience.id)
    .order("updated_at", { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []) as DatastoreSchemaRecord[];
}

export async function upsertDatastoreSchemaForExperience(input: {
  userId: string;
  universeId: string;
  datastoreName: string;
  fields: DatastoreSchemaField[];
}): Promise<DatastoreSchemaRecord> {
  const experience = await getExperienceForUser(input.userId, input.universeId);

  if (!experience) {
    throw new Error("Experience not found.");
  }

  const db = getSupabaseClient();
  const sanitizedFields = sanitizeDatastoreSchemaFields(input.fields);
  const { data, error } = await db
    .from("datastore_schemas")
    .upsert(
      {
        experience_id: experience.id,
        universe_id: input.universeId,
        datastore_name: input.datastoreName,
        fields: sanitizedFields,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "experience_id,datastore_name" },
    )
    .select("*")
    .single<DatastoreSchemaRecord>();

  if (error) {
    throw new Error(error.message);
  }

  return data;
}

// ── Audit log operations ──────────────────────────────────────────────────────

export async function persistAuditEntry(entry: AuditEntryInput): Promise<void> {
  const db = getSupabaseClient();
  const { error } = await db.from("audit_log").insert({
    experience_id: entry.experienceId,
    universe_id: entry.universeId,
    datastore_name: entry.datastoreName,
    datastore_scope: entry.datastoreScope,
    entry_key: entry.entryKey,
    entry_version: entry.entryVersion,
    action: entry.action,
    prev_value: entry.prevValue ?? null,
    new_value: entry.newValue ?? null,
    entry_user_ids: entry.entryUserIds ?? null,
    entry_attributes: entry.entryAttributes ?? null,
    actor_user_id: entry.actorUserId,
    request_id: entry.requestId ?? null,
  });

  if (error) throw new Error(error.message);
}

export async function listAuditForExperience(
  userId: string,
  experienceId: string,
  limit = 100,
): Promise<AuditLogRecord[]> {
  const db = getSupabaseClient();

  // Verify ownership before returning audit data
  const exp = await db
    .from("experiences")
    .select("id")
    .eq("id", experienceId)
    .eq("user_id", userId)
    .maybeSingle<{ id: string }>();

  if (exp.error) throw new Error(exp.error.message);
  if (!exp.data) return [];

  const { data, error } = await db
    .from("audit_log")
    .select("*")
    .eq("experience_id", experienceId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) throw new Error(error.message);
  return (data ?? []) as AuditLogRecord[];
}
