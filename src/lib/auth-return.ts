/** Same-site path only. Rejects protocol-relative and absolute URLs. */
export function safeNextPath(raw: string | null | undefined, fallback = '/dashboard'): string {
  if (raw == null) return fallback;
  const value = raw.trim();
  if (!value) return fallback;
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return fallback;
  if (value.includes('\\') || value.includes('://')) return fallback;
  return value;
}

export const SIGN_IN_INCOMPLETE_MESSAGE = "Sign-in didn't complete, please try again";

export function signInErrorUrl(origin: string, next: string | null | undefined): string {
  const url = new URL('/auth/login', origin);
  url.searchParams.set('error', 'signin');
  const safe = safeNextPath(next, '');
  if (safe) url.searchParams.set('next', safe);
  return url.toString();
}

export function authSuccessUrl(origin: string, next: string | null | undefined): string {
  return new URL(safeNextPath(next, '/dashboard'), origin).toString();
}

export function shouldPassAuthCallbackThrough(pathname: string): boolean {
  return pathname === '/auth/callback' || pathname.startsWith('/auth/callback/');
}
