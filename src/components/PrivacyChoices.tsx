'use client';

import { useEffect, useId, useState } from 'react';
import AnalyticsOptIn from '@/components/AnalyticsOptIn';

type PrivacyChoicesProps = {
  className?: string;
};

export default function PrivacyChoices({ className = '' }: PrivacyChoicesProps) {
  const [open, setOpen] = useState(false);
  const [honored, setHonored] = useState(false);
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const fromNavigator =
      typeof navigator !== 'undefined' &&
      (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;
    const fromCookie = document.cookie.split(';').some((part) => part.trim() === 'wn-gpc=1');

    fetch('/api/privacy/signal', { cache: 'no-store' })
      .then((res) => res.json())
      .then((body: { honored?: boolean }) => {
        if (!cancelled) setHonored(fromNavigator || fromCookie || body?.honored === true);
      })
      .catch(() => {
        if (!cancelled) setHonored(fromNavigator || fromCookie);
      });

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      cancelled = true;
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <>
      <button type="button" className={`bg-transparent p-0 text-left ${className}`} onClick={() => setOpen(true)}>
        Privacy choices
      </button>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center"
          onClick={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="wn-card w-full max-w-md"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id={titleId} className="font-serif text-2xl text-ink">
              Privacy choices
            </h2>
            <ul className="mt-4 space-y-3 text-sm text-body">
              <li>Essential sign-in cookies stay on so you can stay signed in.</li>
              <li>Vercel Analytics runs without cookies and does not record sessions.</li>
              <li>Affiliate links may set a cookie on the partner’s site after you click.</li>
            </ul>
            <div className="mt-4">
              <AnalyticsOptIn id="privacy-analytics-opt-in" />
            </div>
            {honored && (
              <p className="mt-4 text-sm font-medium text-ink">Opt-out preference signal honored</p>
            )}
            <button type="button" className="wn-btn mt-6" onClick={() => setOpen(false)}>
              Close
            </button>
          </div>
        </div>
      )}
    </>
  );
}
