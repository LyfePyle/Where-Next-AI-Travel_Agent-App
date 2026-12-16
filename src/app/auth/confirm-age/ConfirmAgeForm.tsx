'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { safeNextPath } from '@/lib/auth-return';
import { DateOfBirthField, EMPTY_DOB, UnderageNotice, type DobValue } from '@/components/auth/DateOfBirthField';

export default function ConfirmAgeForm({ blocked: blockedOnLoad }: { blocked: boolean }) {
  const [dob, setDob] = useState<DobValue>(EMPTY_DOB);
  const [error, setError] = useState('');
  const [pendingSql, setPendingSql] = useState(false);
  const [blocked, setBlocked] = useState(blockedOnLoad);
  const [saving, setSaving] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();

  const continueOn = async () => {
    if (!dob.day || !dob.month || !dob.year) {
      setError('Enter your date of birth.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const res = await fetch('/api/account/age', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          year: Number(dob.year),
          month: Number(dob.month),
          day: Number(dob.day),
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        error?: string;
        pendingSql?: boolean;
        underage?: boolean;
      };
      if (body.underage) {
        setDob(EMPTY_DOB);
        setBlocked(true);
        return;
      }
      if (body.pendingSql) {
        setPendingSql(true);
        return;
      }
      if (!res.ok) {
        setError(body.error || 'Could not save that confirmation.');
        return;
      }
      setDob(EMPTY_DOB);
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
        {blocked ? (
          <UnderageNotice />
        ) : (
          <div className="wn-card space-y-4">
            <h2 className="wn-h2">Where Next is for adults</h2>
            <p className="text-sm text-muted">
              Enter your date of birth once to use the app. This is the same step after Google sign-in and on your
              next visit if you already have an account.
            </p>
            <DateOfBirthField value={dob} onChange={setDob} />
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
        )}
      </div>
    </div>
  );
}
