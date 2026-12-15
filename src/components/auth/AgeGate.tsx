'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { needsAgeConfirmation } from '@/lib/age-confirmation';

export default function AgeGate() {
  const pathname = usePathname() || '/';
  const router = useRouter();

  useEffect(() => {
    if (!needsAgeConfirmation(pathname)) return;
    let cancelled = false;
    (async () => {
      const res = await fetch('/api/account/age', { cache: 'no-store' });
      if (!res.ok || cancelled) return;
      const body = (await res.json()) as { confirmed?: boolean; pendingSql?: boolean };
      if (cancelled || body.pendingSql || body.confirmed) return;
      const next = pathname === '/' ? '/dashboard' : pathname;
      router.replace(`/auth/confirm-age?next=${encodeURIComponent(next)}`);
    })();
    return () => {
      cancelled = true;
    };
  }, [pathname, router]);

  return null;
}
