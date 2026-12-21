import { isSuggestionCacheFresh, SUGGESTION_CACHE_TTL_MS } from '@/lib/suggestion-persist';

describe('suggestion cache expiry', () => {
  const now = Date.parse('2026-12-20T12:00:00.000Z');

  it('keeps a cache written within the last 7 days', () => {
    expect(isSuggestionCacheFresh('2026-12-14T12:00:01.000Z', now)).toBe(true);
  });

  it('expires a cache that is 7 days old so the next visit regenerates', () => {
    const savedAt = new Date(now - SUGGESTION_CACHE_TTL_MS).toISOString();
    expect(isSuggestionCacheFresh(savedAt, now)).toBe(false);
  });

  it('treats a missing timestamp as expired', () => {
    expect(isSuggestionCacheFresh(undefined, now)).toBe(false);
  });
});
