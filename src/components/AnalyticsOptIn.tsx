'use client';

import { useEffect, useState } from 'react';
import { analyticsOptInGranted, analyticsOptOutSignal, setAnalyticsOptIn } from '@/lib/analytics-consent';

export default function AnalyticsOptIn({ id }: { id: string }) {
  const [on, setOn] = useState(false);
  const [lockedOff, setLockedOff] = useState(false);

  useEffect(() => {
    const locked = analyticsOptOutSignal();
    setLockedOff(locked);
    setOn(!locked && analyticsOptInGranted());
  }, []);

  return (
    <label htmlFor={id} className="flex items-start gap-3 text-sm text-ink">
      <input
        id={id}
        type="checkbox"
        className="mt-1 h-5 w-5"
        checked={on}
        disabled={lockedOff}
        onChange={(event) => {
          setAnalyticsOptIn(event.target.checked);
          const locked = analyticsOptOutSignal();
          setLockedOff(locked);
          setOn(!locked && analyticsOptInGranted());
        }}
      />
      <span>
        <span className="font-medium">Analytics &amp; Performance</span>
        <span className="mt-1 block text-muted">
          Off unless you turn this on. A browser opt-out signal keeps it off.
        </span>
      </span>
    </label>
  );
}
