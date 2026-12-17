'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { newBlockId } from '@/lib/itinerary-blocks';
import { tourAsOneBlock } from '@/lib/tour-to-itinerary-blocks';
import { formatTripDate } from '@/lib/trip-stops';
import type { TourStop } from '@/hooks/useWalkingTour';
import type { ItineraryBlock, TimeOfDay } from '@/types/itinerary';

type DayChoice = {
  id: string;
  day_index: number;
  date: string | null;
  stop_id: string;
  blocks: ItineraryBlock[];
  label: string;
};

const TIMES: { value: TimeOfDay; label: string }[] = [
  { value: 'morning', label: 'Morning' },
  { value: 'afternoon', label: 'Afternoon' },
  { value: 'evening', label: 'Evening' },
];

export default function TourTripActions({
  tripId,
  city,
  title,
  stops,
  stop,
}: {
  tripId: string;
  city: string;
  title?: string | null;
  stops: TourStop[];
  stop: TourStop | null;
}) {
  const [days, setDays] = useState<DayChoice[] | null>(null);
  const [panel, setPanel] = useState<'stop' | 'tour' | null>(null);
  const [dayId, setDayId] = useState('');
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('morning');
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/trips/${tripId}/itinerary`)
      .then(async (res) => (res.ok ? res.json() : null))
      .then((body: { days?: DayChoice[]; stops?: { id: string; destination: string }[] } | null) => {
        if (cancelled || !body) return;
        const places = new Map((body.stops ?? []).map((item) => [item.id, item.destination]));
        const cityKey = city.trim().toLowerCase();
        const rows = (body.days ?? []).map((day) => {
          const place = places.get(day.stop_id)?.split(',')[0]?.trim() || '';
          const when = day.date
            ? formatTripDate(day.date, { day: 'numeric', month: 'short' })
            : '';
          return {
            ...day,
            blocks: Array.isArray(day.blocks) ? day.blocks : [],
            label: [`Day ${day.day_index}`, when, place].filter(Boolean).join(' · '),
          };
        });
        const preferred = cityKey
          ? rows.filter((day) => day.label.toLowerCase().includes(cityKey))
          : [];
        const choices = preferred.length > 0 ? preferred : rows;
        setDays(choices);
        setDayId(choices.find((day) => day.blocks.length < 6)?.id ?? choices[0]?.id ?? '');
      })
      .catch(() => {
        if (!cancelled) setDays([]);
      });
    return () => {
      cancelled = true;
    };
  }, [tripId, city]);

  const addStop = async () => {
    if (!stop || !dayId) return;
    const day = days?.find((item) => item.id === dayId);
    if (!day) return;
    if (day.blocks.length >= 6) {
      setMessage('That day already has 6 items.');
      return;
    }
    setSaving(true);
    setMessage(null);
    const block: ItineraryBlock = {
      id: newBlockId(),
      time_of_day: 'afternoon',
      title: stop.name,
      description: [stop.description, stop.local_tip].filter(Boolean).join(' ') || stop.name,
      place: stop.name,
    };
    if (Number.isFinite(stop.lat) && Number.isFinite(stop.lng)) {
      block.lat = stop.lat;
      block.lng = stop.lng;
    }
    try {
      const res = await fetch(`/api/trips/${tripId}/itinerary`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dayId: day.id, blocks: [...day.blocks, block] }),
      });
      if (!res.ok) {
        setMessage('Could not add this stop.');
        return;
      }
      setDays((current) =>
        current?.map((item) =>
          item.id === day.id ? { ...item, blocks: [...item.blocks, block] } : item
        ) ?? current
      );
      setMessage(`Added to ${day.label.split(' · ')[0]}.`);
      setPanel(null);
    } catch {
      setMessage('Could not add this stop.');
    } finally {
      setSaving(false);
    }
  };

  const addTour = async () => {
    if (!dayId || stops.length === 0) return;
    const day = days?.find((item) => item.id === dayId);
    if (!day) return;
    if (day.blocks.length >= 6) {
      setMessage('That day already has 6 items.');
      return;
    }
    const block = tourAsOneBlock(stops, {
      timeOfDay,
      title: title ?? undefined,
      city,
      idFn: newBlockId,
    });
    if (!block) return;
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/trips/${tripId}/itinerary`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dayId: day.id, blocks: [...day.blocks, block] }),
      });
      if (!res.ok) {
        setMessage('Could not add this tour.');
        return;
      }
      setDays((current) =>
        current?.map((item) =>
          item.id === day.id ? { ...item, blocks: [...item.blocks, block] } : item
        ) ?? current
      );
      const when = TIMES.find((item) => item.value === timeOfDay)?.label.toLowerCase() ?? timeOfDay;
      setMessage(`Added the tour to ${day.label.split(' · ')[0]} ${when}.`);
      setPanel(null);
    } catch {
      setMessage('Could not add this tour.');
    } finally {
      setSaving(false);
    }
  };

  const toggle = (next: 'stop' | 'tour') => {
    setPanel((current) => (current === next ? null : next));
    setMessage(null);
  };

  return (
    <div className="mt-1">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Link
          href={`/my-trip/${tripId}`}
          className="text-xs font-medium text-ink underline underline-offset-2 md:text-sm"
        >
          Back to trip
        </Link>
        {stop && (
          <button
            type="button"
            className="text-xs font-medium text-ink underline underline-offset-2 md:text-sm"
            onClick={() => toggle('stop')}
          >
            Add to a day
          </button>
        )}
        {stops.length > 0 && (
          <button
            type="button"
            className="text-xs font-medium text-ink underline underline-offset-2 md:text-sm"
            onClick={() => toggle('tour')}
          >
            Add whole tour to a day
          </button>
        )}
      </div>
      {panel && (
        <div className="mt-2 space-y-2">
          {days == null ? (
            <p className="text-xs text-muted">Loading days…</p>
          ) : days.length === 0 ? (
            <div className="space-y-2">
              <p className="text-xs text-muted">No days planned yet</p>
              <Link href={`/my-trip/${tripId}?tab=itinerary`} className="wn-btn-outline inline-flex min-h-[44px] items-center">
                Finish the plan
              </Link>
            </div>
          ) : (
            <>
              <label className="block text-xs text-muted">
                Day
                <select
                  className="wn-input mt-1"
                  value={dayId}
                  onChange={(event) => setDayId(event.target.value)}
                >
                  {days.map((day) => (
                    <option key={day.id} value={day.id} disabled={day.blocks.length >= 6}>
                      {day.label}
                      {day.blocks.length >= 6 ? ' (full)' : ''}
                    </option>
                  ))}
                </select>
              </label>
              {panel === 'tour' && (
                <label className="block text-xs text-muted">
                  Time of day
                  <select
                    className="wn-input mt-1"
                    value={timeOfDay}
                    onChange={(event) => setTimeOfDay(event.target.value as TimeOfDay)}
                  >
                    {TIMES.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <button
                type="button"
                className="wn-btn min-h-[44px]"
                disabled={saving || !dayId}
                onClick={() => void (panel === 'tour' ? addTour() : addStop())}
              >
                {saving ? 'Adding…' : panel === 'tour' ? 'Add the tour' : 'Add this stop'}
              </button>
            </>
          )}
        </div>
      )}
      {message && <p className="mt-1 text-xs text-body">{message}</p>}
    </div>
  );
}
