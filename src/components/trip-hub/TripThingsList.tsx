'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/utils/supabase/client';
import { geocodeContextForStop } from '@/lib/trip-stops';
import { placeThingKey, type ThingDetails, type ThingSuggestion } from '@/lib/place-things';
import { tripDayNumberById } from '@/lib/trip-day-count';
import type { TimeOfDay } from '@/types/itinerary';
import type { TripStop } from '@/types/trip';

type ThingRow = {
  id: string;
  stop_id: string;
  title: string;
  done: boolean;
  details: ThingDetails | null;
  source: string;
  book_ahead: boolean;
  day_index: number | null;
  block_id: string | null;
  itinerary_day_id: string | null;
  time_of_day: TimeOfDay | null;
};

type DayRow = {
  id: string;
  stop_id: string;
  day_index: number;
  date: string | null;
  blockCount: number;
};

type TourRow = {
  id: string;
  city: string | null;
  country: string | null;
  title: string | null;
};

const TIMES: TimeOfDay[] = ['morning', 'afternoon', 'evening'];

function cityOf(stop: TripStop, stops: TripStop[]) {
  return geocodeContextForStop(stop, stops);
}

export default function TripThingsList({
  tripId,
  stops,
  onFinishPlan,
}: {
  tripId: string;
  stops: TripStop[];
  onFinishPlan: () => void;
}) {
  const [things, setThings] = useState<ThingRow[]>([]);
  const [days, setDays] = useState<DayRow[]>([]);
  const [tours, setTours] = useState<TourRow[]>([]);
  const [suggestions, setSuggestions] = useState<Record<string, ThingSuggestion[]>>({});
  const [openStops, setOpenStops] = useState<Record<string, boolean>>({});
  const [shown, setShown] = useState<Record<string, boolean>>({});
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [scheduling, setScheduling] = useState<string | null>(null);
  const [dayChoice, setDayChoice] = useState('');
  const [timeChoice, setTimeChoice] = useState<TimeOfDay>('afternoon');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const router = useRouter();
  const collapse = stops.length > 2;

  const dayNumber = useMemo(() => tripDayNumberById(stops, days), [stops, days]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const response = await fetch(`/api/trips/${tripId}/things`, { credentials: 'include' });
      const body = await response.json().catch(() => ({}));
      if (cancelled) return;
      if (!response.ok) {
        setError(body.error || 'Could not load things to do.');
        setReady(true);
        return;
      }
      setThings(body.things ?? []);
      setDays(body.days ?? []);
      setTours(body.tours ?? []);
      setSuggestions(body.suggestions ?? {});
      setReady(true);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [tripId]);

  function replaceThing(next: ThingRow) {
    setThings((current) => current.map((item) => (item.id === next.id ? next : item)));
  }

  async function send(url: string, options: RequestInit, key: string) {
    setBusy(key);
    setError('');
    setNotice('');
    try {
      const response = await fetch(url, {
        ...options,
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...(options.headers ?? {}) },
      });
      const body = await response.json().catch(() => ({}));
      if (response.status === 429 || body.limit) {
        setNotice(
          body.error ||
            "You've reached today's limit of 10 new cities. You can still add your own items."
        );
        return null;
      }
      if (!response.ok) throw new Error(body.error || 'Something went wrong. Please try again.');
      return body;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
      return null;
    } finally {
      setBusy(null);
    }
  }

  async function revealSuggestions(stop: TripStop) {
    const { city, country } = cityOf(stop, stops);
    const key = city && country ? placeThingKey(city, country) : '';
    if (key && suggestions[key]) {
      setShown((current) => ({ ...current, [stop.id]: true }));
      return;
    }
    const body = await send(
      `/api/trips/${tripId}/things/suggestions`,
      { method: 'POST', body: JSON.stringify({ stopId: stop.id }) },
      `suggest-${stop.id}`
    );
    if (!body) return;
    setSuggestions((current) => ({ ...current, [body.placeKey]: body.items }));
    setShown((current) => ({ ...current, [stop.id]: true }));
  }

  async function makeTour(stopId: string, city: string, country: string) {
    const key = `tour-${stopId}`;
    setBusy(key);
    setError('');
    setNotice('');
    try {
      const supabase = createClient();
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData?.session?.access_token;
      if (!accessToken) {
        setError('Please sign in to make a tour.');
        return;
      }
      const response = await fetch('/api/tour/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ city, country, trip_id: tripId }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok || !body?.ok) {
        setError(typeof body?.error === 'string' ? body.error : 'Could not make that tour. Please try again.');
        return;
      }
      const id = typeof body.data?.id === 'string' ? body.data.id : '';
      if (!id) {
        setError('The tour was created but could not be saved. Please try again.');
        return;
      }
      setTours((current) => [
        ...current,
        {
          id,
          city,
          country,
          title: typeof body.data?.title === 'string' ? body.data.title : null,
        },
      ]);
      router.push(
        `/tour?load=${encodeURIComponent(id)}&trip_id=${encodeURIComponent(tripId)}&city=${encodeURIComponent(city)}&country=${encodeURIComponent(country)}`
      );
    } catch {
      setError('Could not make that tour. Please try again.');
    } finally {
      setBusy(null);
    }
  }

  async function removeItem(thingId: string) {
    const body = await send(
      `/api/trips/${tripId}/things/${thingId}`,
      { method: 'DELETE' },
      thingId
    );
    if (!body) return;
    setThings((current) => current.filter((item) => item.id !== thingId));
    setConfirmRemove(null);
  }

  async function addCustom(stopId: string) {
    const title = (drafts[stopId] || '').trim();
    if (!title) return;
    const body = await send(
      `/api/trips/${tripId}/things`,
      { method: 'POST', body: JSON.stringify({ stopId, title, source: 'custom' }) },
      `add-${stopId}`
    );
    if (!body?.thing) return;
    setThings((current) => [...current, body.thing]);
    setDrafts((current) => ({ ...current, [stopId]: '' }));
  }

  async function addSuggestion(stopId: string, item: ThingSuggestion) {
    const body = await send(
      `/api/trips/${tripId}/things`,
      {
        method: 'POST',
        body: JSON.stringify({
          stopId,
          title: item.title,
          source: 'suggestion',
          bookAhead: item.book_ahead,
        }),
      },
      `add-${item.title}`
    );
    if (!body?.thing) return;
    setThings((current) => [...current, body.thing]);
  }

  function placed(thing: ThingRow) {
    return Boolean(thing.block_id && thing.itinerary_day_id && dayNumber.has(thing.itinerary_day_id));
  }

  function openSchedule(thing: ThingRow, stopDays: DayRow[]) {
    setScheduling(thing.id);
    setTimeChoice(thing.time_of_day || 'afternoon');
    const current = stopDays.find((day) => day.id === thing.itinerary_day_id);
    const open = stopDays.find((day) => day.blockCount < 6) ?? stopDays[0];
    setDayChoice(current?.id || open?.id || '');
  }

  if (!ready) {
    return <p className="mb-6 text-sm text-muted">Loading things to do…</p>;
  }

  return (
    <section className="mb-6" aria-label="Things to do">
      {notice && (
        <p className="mb-3 rounded-xl border border-line bg-white px-3 py-2 text-sm text-ink" role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}
      {stops.map((stop) => {
        const { city, country } = cityOf(stop, stops);
        const label = city || stop.destination;
        const key = city && country ? placeThingKey(city, country) : '';
        const rows = things.filter((item) => item.stop_id === stop.id);
        const expanded = collapse ? openStops[stop.id] === true : openStops[stop.id] !== false;
        const stopDays = days
          .filter((day) => day.stop_id === stop.id)
          .sort((a, b) => a.day_index - b.day_index);
        const tour = tours.find((item) => {
          const sameCity = (item.city || '').trim().toLowerCase() === city.trim().toLowerCase();
          if (!sameCity) return false;
          if (!country || !(item.country || '').trim()) return true;
          return (item.country || '').trim().toLowerCase() === country.trim().toLowerCase();
        });
        const tourHref = tour
          ? `/tour?load=${encodeURIComponent(tour.id)}&trip_id=${encodeURIComponent(tripId)}&city=${encodeURIComponent(city)}&country=${encodeURIComponent(country || '')}`
          : `/tour?trip_id=${encodeURIComponent(tripId)}&city=${encodeURIComponent(city)}&country=${encodeURIComponent(country || '')}`;
        const ideas = key ? suggestions[key] ?? [] : [];
        const added = new Set(rows.map((item) => item.title.toLowerCase()));

        return (
          <article key={stop.id} className="wn-card mb-3">
            <button
              type="button"
              className="flex w-full items-baseline justify-between gap-3 text-left"
              aria-expanded={expanded}
              onClick={() =>
                setOpenStops((current) => ({
                  ...current,
                  [stop.id]: collapse ? !current[stop.id] : current[stop.id] === false,
                }))
              }
            >
              <span className="font-serif text-base text-ink">
                Things to do in {label}
                {!expanded && <span className="ml-2 text-sm text-muted">· {rows.length}</span>}
              </span>
              <span className="text-sm text-muted">{expanded ? 'Hide' : 'Show'}</span>
            </button>

            {expanded && (
              <div className="mt-3 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm text-ink">Walking tour of {label}</p>
                  {tour ? (
                    <Link href={tourHref} className="wn-btn-outline min-h-[44px] no-underline">
                      Open tour
                    </Link>
                  ) : (
                    <button
                      type="button"
                      className="wn-btn-outline min-h-[44px]"
                      disabled={busy === `tour-${stop.id}` || !city || !country}
                      onClick={() => void makeTour(stop.id, city, country)}
                    >
                      {busy === `tour-${stop.id}` ? 'Making…' : 'Make a tour'}
                    </button>
                  )}
                </div>

                {rows.map((thing) => {
                  const onDay = placed(thing);
                  const details = thing.details;
                  return (
                    <div key={thing.id} className="border-t border-line pt-3">
                      <div className="flex items-start gap-2">
                        <input
                          type="checkbox"
                          className="mt-1"
                          checked={thing.done}
                          aria-label={`Mark ${thing.title} done`}
                          onChange={async () => {
                            const body = await send(
                              `/api/trips/${tripId}/things/${thing.id}`,
                              {
                                method: 'PATCH',
                                body: JSON.stringify({ done: !thing.done }),
                              },
                              thing.id
                            );
                            if (body?.thing) replaceThing(body.thing);
                          }}
                        />
                        <div className="min-w-0 flex-1">
                          {editing === thing.id ? (
                            <form
                              className="flex gap-2"
                              onSubmit={async (event) => {
                                event.preventDefault();
                                const body = await send(
                                  `/api/trips/${tripId}/things/${thing.id}`,
                                  { method: 'PATCH', body: JSON.stringify({ title: editTitle }) },
                                  thing.id
                                );
                                if (body?.thing) {
                                  replaceThing(body.thing);
                                  setEditing(null);
                                }
                              }}
                            >
                              <input
                                value={editTitle}
                                onChange={(event) => setEditTitle(event.target.value)}
                                className="wn-input"
                                maxLength={120}
                              />
                              <button type="submit" className="wn-btn">Save</button>
                            </form>
                          ) : (
                            <p className={`text-sm text-ink ${thing.done ? 'line-through text-muted' : ''}`}>
                              {thing.title}
                            </p>
                          )}
                          {onDay && (
                            <p className="mt-1 text-xs text-muted">
                              On Day {dayNumber.get(thing.itinerary_day_id || '')}
                              {thing.time_of_day ? ` · ${thing.time_of_day}` : ''}
                            </p>
                          )}
                          {details && (
                            <p className="mt-1 text-xs leading-relaxed text-body">
                              {[details.best_time, details.duration, details.cost, details.tips]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          )}
                          <div className="mt-2 flex flex-wrap gap-2">
                            <button
                              type="button"
                              className="wn-btn-text"
                              disabled={busy === thing.id}
                              onClick={async () => {
                                const body = await send(
                                  `/api/trips/${tripId}/things/${thing.id}/plan`,
                                  { method: 'POST', body: '{}' },
                                  thing.id
                                );
                                if (body?.thing) replaceThing(body.thing);
                              }}
                            >
                              Plan it
                            </button>
                            <button
                              type="button"
                              className="wn-btn-text"
                              onClick={() => openSchedule(thing, stopDays)}
                            >
                              {onDay ? 'Move' : 'Add to a day'}
                            </button>
                            <button
                              type="button"
                              className="wn-btn-text"
                              onClick={() => {
                                setEditing(thing.id);
                                setEditTitle(thing.title);
                              }}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="wn-btn-text"
                              onClick={() => {
                                if (onDay) setConfirmRemove(thing.id);
                                else void removeItem(thing.id);
                              }}
                            >
                              Remove
                            </button>
                          </div>
                          {confirmRemove === thing.id && onDay && (
                            <div className="mt-2 rounded-xl border border-line bg-cream px-3 py-2">
                              <p className="text-xs leading-relaxed text-ink">
                                Remove {thing.title}? It will also come off Day{' '}
                                {dayNumber.get(thing.itinerary_day_id || '')}.
                              </p>
                              <div className="mt-2 flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  className="wn-btn"
                                  disabled={busy === thing.id}
                                  onClick={() => void removeItem(thing.id)}
                                >
                                  Remove
                                </button>
                                <button
                                  type="button"
                                  className="wn-btn-outline"
                                  onClick={() => setConfirmRemove(null)}
                                >
                                  Keep it
                                </button>
                              </div>
                            </div>
                          )}
                          {scheduling === thing.id && (
                            <form
                              className="mt-2 space-y-2"
                              onSubmit={async (event) => {
                                event.preventDefault();
                                const body = await send(
                                  `/api/trips/${tripId}/things/${thing.id}/schedule`,
                                  {
                                    method: 'POST',
                                    body: JSON.stringify({ dayId: dayChoice, timeOfDay: timeChoice }),
                                  },
                                  thing.id
                                );
                                if (body?.thing) {
                                  replaceThing(body.thing);
                                  setScheduling(null);
                                  setDays((current) =>
                                    current.map((day) => {
                                      if (day.id === thing.itinerary_day_id && day.id !== dayChoice) {
                                        return { ...day, blockCount: Math.max(0, day.blockCount - 1) };
                                      }
                                      if (day.id === dayChoice && thing.itinerary_day_id !== dayChoice) {
                                        return { ...day, blockCount: day.blockCount + 1 };
                                      }
                                      return day;
                                    })
                                  );
                                }
                              }}
                            >
                              {stopDays.length === 0 ? (
                                <div className="space-y-2">
                                  <p className="text-xs text-muted">No days planned yet</p>
                                  <button
                                    type="button"
                                    className="wn-btn-outline"
                                    onClick={onFinishPlan}
                                  >
                                    Finish the plan
                                  </button>
                                </div>
                              ) : (
                                <>
                                  <label className="block text-xs text-muted">
                                    Day
                                    <select
                                      className="wn-input mt-1"
                                      value={dayChoice}
                                      onChange={(event) => setDayChoice(event.target.value)}
                                    >
                                      {stopDays.map((day) => (
                                        <option key={day.id} value={day.id} disabled={day.blockCount >= 6 && day.id !== thing.itinerary_day_id}>
                                          Day {dayNumber.get(day.id) ?? day.day_index}
                                          {day.date ? ` · ${day.date}` : ''}
                                          {day.blockCount >= 6 ? ' · full' : ''}
                                        </option>
                                      ))}
                                    </select>
                                  </label>
                                  <div className="flex flex-wrap gap-2">
                                    {TIMES.map((time) => (
                                      <button
                                        key={time}
                                        type="button"
                                        className={timeChoice === time ? 'wn-chip is-selected' : 'wn-chip'}
                                        aria-pressed={timeChoice === time}
                                        onClick={() => setTimeChoice(time)}
                                      >
                                        {time}
                                      </button>
                                    ))}
                                  </div>
                                  <button type="submit" className="wn-btn" disabled={!dayChoice || busy === thing.id}>
                                    {onDay ? 'Move' : 'Add'}
                                  </button>
                                </>
                              )}
                            </form>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}

                {shown[stop.id] && ideas.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {ideas.map((item) => {
                      const already = added.has(item.title.toLowerCase());
                      return (
                        <button
                          key={item.title}
                          type="button"
                          className="wn-chip"
                          disabled={already || busy === `add-${item.title}`}
                          onClick={() => void addSuggestion(stop.id, item)}
                        >
                          {already ? `${item.title} added` : item.title}
                        </button>
                      );
                    })}
                  </div>
                )}

                <button
                  type="button"
                  className="wn-btn-outline"
                  disabled={busy === `suggest-${stop.id}` || !key}
                  onClick={() => void revealSuggestions(stop)}
                >
                  {busy === `suggest-${stop.id}` ? 'Loading…' : 'Show suggestions'}
                </button>

                <form
                  className="flex gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void addCustom(stop.id);
                  }}
                >
                  <input
                    value={drafts[stop.id] || ''}
                    onChange={(event) =>
                      setDrafts((current) => ({ ...current, [stop.id]: event.target.value }))
                    }
                    placeholder="Add your own"
                    maxLength={120}
                    className="wn-input"
                    aria-label={`Add your own thing to do in ${label}`}
                  />
                  <button type="submit" className="wn-btn" disabled={busy === `add-${stop.id}`}>
                    Add
                  </button>
                </form>
              </div>
            )}
          </article>
        );
      })}
    </section>
  );
}
