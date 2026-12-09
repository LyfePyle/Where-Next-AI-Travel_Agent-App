const SENSITIVE_QUERY = new Set(['code', 'token', 'access_token', 'refresh_token', 'token_hash']);

export type FeedbackInput = {
  message: string;
  rating: number | null;
  pageUrl: string;
  screenWidth: number | null;
  screenHeight: number | null;
};

export function pageUrlForFeedback(href: string): string {
  try {
    const url = new URL(href);
    for (const key of [...url.searchParams.keys()]) {
      if (SENSITIVE_QUERY.has(key.toLowerCase())) url.searchParams.delete(key);
    }
    return url.toString().slice(0, 2000);
  } catch {
    return href.slice(0, 2000);
  }
}

function wholeNumber(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  const n = Math.round(value);
  if (n < 0 || n > 20000) return null;
  return n;
}

export function parseFeedbackBody(
  body: unknown
): { ok: true; value: FeedbackInput } | { ok: false; error: string } {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Invalid feedback' };
  const raw = body as Record<string, unknown>;
  const message = typeof raw.message === 'string' ? raw.message.trim() : '';
  if (!message) return { ok: false, error: 'Tell us what happened.' };
  if (message.length > 4000) return { ok: false, error: 'That note is too long.' };

  let rating: number | null = null;
  if (raw.rating !== undefined && raw.rating !== null && raw.rating !== '') {
    const n = typeof raw.rating === 'number' ? raw.rating : Number(raw.rating);
    if (!Number.isInteger(n) || n < 1 || n > 5) {
      return { ok: false, error: 'Rating must be from 1 to 5.' };
    }
    rating = n;
  }

  const pageUrl = typeof raw.pageUrl === 'string' ? pageUrlForFeedback(raw.pageUrl.trim()) : '';
  return {
    ok: true,
    value: {
      message,
      rating,
      pageUrl,
      screenWidth: wholeNumber(raw.screenWidth),
      screenHeight: wholeNumber(raw.screenHeight),
    },
  };
}

export function isMissingFeedbackTable(error: { message?: string; code?: string } | null | undefined): boolean {
  const message = error?.message ?? '';
  if (!/feedback/i.test(message)) return false;
  return error?.code === 'PGRST205' || /schema cache|could not find the table|does not exist/i.test(message);
}
