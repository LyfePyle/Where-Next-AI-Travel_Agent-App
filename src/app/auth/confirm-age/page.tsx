'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { safeNextPath } from '@/lib/auth-return';

function ConfirmAgeForm() {
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState('');
  const [pendingSql, setPendingSql] = useState(false);
  const [saving, setSaving] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();

  const continueOn = async () => {
    if (!checked) {
      setError("Confirm you're 18 or older to continue.");
      return;
    }
    setSaving(true);
    setError('');
    try {
      const res = await fetch('/api/account/age', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmed: true }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string; pendingSql?: boolean };
      if (body.pendingSql) {
        setPendingSql(true);
        return;
      }
      if (!res.ok) {
        setError(body.error || 'Could not save that confirmation.');
        return;
      }
      router.replace(safeNextPath(searchParams.get('next'), '/dashboard'));
    } catch {
      setError('Could not save that confirmation.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-10">
      <div className="max-w-md w-full space-y-6">
        <div className="text-center">
          <Link href="/" className="inline-block">
            <h1 className="font-serif text-3xl text-ink">Where Next</h1>
          </Link>
        </div>
        <div className="wn-card space-y-4">
          <h2 className="wn-h2">Where Next is for adults</h2>
          <p className="text-sm text-muted">
            Confirm once to use the app. This is the same step after Google sign-in and on your next visit if you
            already have an account.
          </p>
          <label htmlFor="age-confirm" className="flex items-start gap-3 text-base text-ink">
            <input
              id="age-confirm"
              type="checkbox"
              checked={checked}
              onChange={(event) => setChecked(event.target.checked)}
              className="mt-1 h-5 w-5"
            />
            <span>I confirm I&apos;m 18 or older</span>
          </label>
          {error && <p className="text-sm text-red-700">{error}</p>}
          {pendingSql && (
            <p className="text-sm text-muted">
              That confirmation is not saved yet. Add the age_confirmed_at column, then try again.
            </p>
          )}
          <button type="button" className="wn-btn w-full" disabled={saving} onClick={() => void continueOn()}>
            {saving ? 'Saving...' : 'Continue'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function ConfirmAgePage() {
  return (
    <Suspense fallback={<div className="min-h-screen" />}>
      <ConfirmAgeForm />
    </Suspense>
  );
}
