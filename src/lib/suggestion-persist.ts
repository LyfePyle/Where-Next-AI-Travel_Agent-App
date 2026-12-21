import { createHash } from 'crypto';
import { createServiceSupabaseClient } from '@/lib/supabase';

const BUCKET = 'suggestion-cache';

/** Cached cards go stale after a week; the next visit regenerates weather and prices. */
export const SUGGESTION_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export type PersistedSuggestions = {
  suggestions: unknown[];
  compareSummary: unknown | null;
  savedAt?: string;
};

type TableRead =
  | { kind: 'hit'; payload: PersistedSuggestions }
  | { kind: 'expired' }
  | { kind: 'miss' };

export function isSuggestionCacheFresh(
  savedAt: string | number | Date | null | undefined,
  now = Date.now()
): boolean {
  if (savedAt == null || savedAt === '') return false;
  const ts = savedAt instanceof Date ? savedAt.getTime() : new Date(savedAt).getTime();
  if (!Number.isFinite(ts)) return false;
  return now - ts < SUGGESTION_CACHE_TTL_MS;
}

function objectPath(cacheKey: string): string {
  return `${createHash('sha256').update(cacheKey).digest('hex')}.json`;
}

function asPayload(value: unknown): PersistedSuggestions | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as {
    suggestions?: unknown;
    compareSummary?: unknown;
    compare_summary?: unknown;
    savedAt?: unknown;
    saved_at?: unknown;
    updated_at?: unknown;
    created_at?: unknown;
  };
  if (!Array.isArray(row.suggestions) || row.suggestions.length === 0) return null;
  const savedAt =
    (typeof row.savedAt === 'string' && row.savedAt) ||
    (typeof row.saved_at === 'string' && row.saved_at) ||
    (typeof row.updated_at === 'string' && row.updated_at) ||
    (typeof row.created_at === 'string' && row.created_at) ||
    undefined;
  return {
    suggestions: row.suggestions,
    compareSummary: row.compareSummary ?? row.compare_summary ?? null,
    savedAt,
  };
}

async function readTable(cacheKey: string): Promise<TableRead> {
  try {
    const admin = createServiceSupabaseClient();
    const { data, error } = await admin
      .from('suggestion_cache')
      .select('suggestions, compare_summary, updated_at, created_at')
      .eq('cache_key', cacheKey)
      .maybeSingle();
    if (error || !data) return { kind: 'miss' };
    const payload = asPayload(data);
    if (!payload) return { kind: 'miss' };
    if (!isSuggestionCacheFresh(payload.savedAt)) return { kind: 'expired' };
    return { kind: 'hit', payload };
  } catch {
    return { kind: 'miss' };
  }
}

async function writeTable(cacheKey: string, payload: PersistedSuggestions): Promise<boolean> {
  try {
    const admin = createServiceSupabaseClient();
    const { error } = await admin.from('suggestion_cache').upsert({
      cache_key: cacheKey,
      suggestions: payload.suggestions,
      compare_summary: payload.compareSummary,
      updated_at: new Date().toISOString(),
    });
    return !error;
  } catch {
    return false;
  }
}

async function ensureBucket(): Promise<boolean> {
  try {
    const admin = createServiceSupabaseClient();
    const { data } = await admin.storage.getBucket(BUCKET);
    if (data) return true;
    const { error } = await admin.storage.createBucket(BUCKET, { public: false });
    return !error;
  } catch {
    return false;
  }
}

async function readBucket(cacheKey: string): Promise<PersistedSuggestions | null> {
  try {
    if (!(await ensureBucket())) return null;
    const admin = createServiceSupabaseClient();
    const { data, error } = await admin.storage.from(BUCKET).download(objectPath(cacheKey));
    if (error || !data) return null;
    const payload = asPayload(JSON.parse(await data.text()));
    if (!payload || !isSuggestionCacheFresh(payload.savedAt)) return null;
    return payload;
  } catch {
    return null;
  }
}

async function writeBucket(cacheKey: string, payload: PersistedSuggestions): Promise<boolean> {
  try {
    if (!(await ensureBucket())) return false;
    const admin = createServiceSupabaseClient();
    const body = JSON.stringify({
      suggestions: payload.suggestions,
      compareSummary: payload.compareSummary,
      savedAt: payload.savedAt ?? new Date().toISOString(),
    });
    const { error } = await admin.storage.from(BUCKET).upload(objectPath(cacheKey), body, {
      contentType: 'application/json',
      upsert: true,
    });
    return !error;
  } catch {
    return false;
  }
}

/** Table first. Storage bucket is only used when the table is missing or unreachable. */
export async function readPersistedSuggestions(cacheKey: string): Promise<PersistedSuggestions | null> {
  const table = await readTable(cacheKey);
  if (table.kind === 'hit') return table.payload;
  if (table.kind === 'expired') return null;
  return readBucket(cacheKey);
}

export async function writePersistedSuggestions(
  cacheKey: string,
  payload: PersistedSuggestions
): Promise<void> {
  if (!payload.suggestions.length) return;
  const stamped = { ...payload, savedAt: payload.savedAt ?? new Date().toISOString() };
  const wroteTable = await writeTable(cacheKey, stamped);
  if (!wroteTable) await writeBucket(cacheKey, stamped);
}
