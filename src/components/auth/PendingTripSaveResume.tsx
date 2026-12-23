'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import {
  clearPendingTripSave,
  destinationAfterPendingSave,
  getPendingTripSave,
  resumePendingTripSave,
  TRIP_SAVE_FAILED_MESSAGE,
} from '@/lib/pending-trip-save';

/**
 * If a guest started a save then landed somewhere authenticated (e.g. /dashboard),
 * finish the save once and send them to the new trip hub.
 * A failed save stays on screen, with the trip still stored, until they retry.
 */
export default function PendingTripSaveResume() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const attempted = useRef(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [duplicateTripId, setDuplicateTripId] = useState<string | null>(null);

  useEffect(() => {
    if (loading || !user || attempted.current) return;
    if (pathname.startsWith('/auth/')) return;
    if (!getPendingTripSave()) return;

    attempted.current = true;
    void resumePendingTripSave().then((result) => {
      const dest = destinationAfterPendingSave(result);
      if (dest) {
        router.replace(dest);
        return;
      }
      if (result.status === 'duplicate') {
        setDuplicateTripId(result.tripId);
        return;
      }
      if (result.status === 'error' && getPendingTripSave()) setSaveFailed(true);
    });
  }, [loading, user, pathname, router]);

  async function retry() {
    if (retrying) return;
    setRetrying(true);
    try {
      const result = await resumePendingTripSave();
      const dest = destinationAfterPendingSave(result);
      if (dest) {
        setSaveFailed(false);
        router.replace(dest);
        return;
      }
      if (result.status === 'duplicate') {
        setDuplicateTripId(result.tripId);
        return;
      }
      setSaveFailed(result.status === 'error' && !!getPendingTripSave());
    } finally {
      setRetrying(false);
    }
  }

  if (duplicateTripId !== null) {
    return (
      <div
        role="alert"
        className="fixed bottom-4 left-1/2 z-50 w-[min(100%-2rem,28rem)] -translate-x-1/2 rounded-xl border border-amber-200 bg-white px-4 py-3 shadow-lg"
      >
        <p className="text-sm text-slate-800">This trip is already in your saved trips.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {duplicateTripId && (
            <a
              href={`/my-trip/${duplicateTripId}`}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-800"
            >
              Open saved trip
            </a>
          )}
          <button
            type="button"
            onClick={() => {
              const pending = getPendingTripSave();
              if (!pending) return;
              void fetch('/api/trips/saved', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ ...pending.body, saveAnyway: true }),
              }).then(async (res) => {
                const data = await res.json().catch(() => ({}));
                if (res.ok) {
                  clearPendingTripSave();
                  const id = typeof data.trip?.id === 'string' ? data.trip.id : '';
                  router.replace(id ? `/my-trip/${id}?saved=1` : '/dashboard?saved=1');
                }
              });
            }}
            className="rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-semibold text-white"
          >
            Save anyway
          </button>
        </div>
      </div>
    );
  }

  if (!saveFailed) return null;

  return (
    <div
      role="alert"
      className="fixed bottom-4 left-1/2 z-50 w-[min(100%-2rem,28rem)] -translate-x-1/2 rounded-xl border border-amber-200 bg-white px-4 py-3 shadow-lg"
    >
      <p className="text-sm text-slate-800">{TRIP_SAVE_FAILED_MESSAGE}</p>
      <button
        type="button"
        onClick={() => void retry()}
        disabled={retrying}
        className="mt-2 rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60"
      >
        {retrying ? 'Saving…' : 'Try again'}
      </button>
    </div>
  );
}
