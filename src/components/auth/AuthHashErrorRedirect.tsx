'use client';

import { useEffect } from 'react';
import { safeNextPath, signInErrorUrl } from '@/lib/auth-return';

function isSupabaseAuthError(hash: URLSearchParams, query: URLSearchParams): boolean {
  if (hash.get('error') || hash.get('error_description')) return true;
  if (query.get('error_description')) return true;
  const error = query.get('error');
  return error === 'access_denied' || error === 'server_error';
}

/** Supabase sometimes drops a failed OAuth onto the site URL with a hash error. */
export default function AuthHashErrorRedirect() {
  useEffect(() => {
    if (window.location.pathname.startsWith('/auth/')) return;
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const query = new URLSearchParams(window.location.search);
    if (!isSupabaseAuthError(hash, query)) return;
    const next = safeNextPath(query.get('next') || window.location.pathname, '/');
    window.location.replace(signInErrorUrl(window.location.origin, next));
  }, []);

  return null;
}
