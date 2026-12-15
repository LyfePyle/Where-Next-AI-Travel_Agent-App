import { createHash } from 'node:crypto';

function rawClientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0]?.trim() || 'unknown';
  return (
    req.headers.get('x-real-ip') ||
    req.headers.get('cf-connecting-ip') ||
    req.headers.get('fastly-client-ip') ||
    req.headers.get('true-client-ip') ||
    'unknown'
  );
}

/** Stable rate-limit and cookie key. The raw address is not kept. */
export function clientIpKey(req: Request): string {
  return createHash('sha256').update(rawClientIp(req)).digest('hex').slice(0, 32);
}
