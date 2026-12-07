'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import AffiliateLink from '@/components/AffiliateLink';
import {
  deriveBookingItems,
  listBookingItems,
  prepChecklist,
  type BookingListItem,
  type ItineraryDayInput,
  type SavedBooking,
} from '@/lib/booking-items';
import type { LocalRange } from '@/lib/stay-local';
import { DEFAULT_FLIGHT_ORIGIN, showTravelEsim, travelpayoutsEnabled } from '@/lib/travelpayouts';
import type { TripStop } from '@/types/trip';

interface BookingsTabProps {
  tripId: string;
  adults: number;
  kids: number;
  origin?: string;
  stops: TripStop[];
  stayLocal?: LocalRange | null;
  originCountry?: string | null;
  destinationCountry?: string | null;
  tripType?: string;
}

function upsertSaved(list: SavedBooking[], next: SavedBooking): SavedBooking[] {
  const index = list.findIndex((row) => row.item_key === next.item_key);
  if (index === -1) return [...list, next];
  const copy = list.slice();
  copy[index] = { ...copy[index], ...next };
  return copy;
}

function countryFromStops(stops: TripStop[], fallback?: string | null): string | null {
  const named = fallback?.trim();
  if (named) return named;
  for (const stop of stops) {
    const country = stop.country?.trim();
    if (country) return country;
    const fromPlace = stop.destination.split(',').slice(1).join(',').trim();
    if (fromPlace) return fromPlace;
  }
  return null;
}

function partnerButtons(
  item: BookingListItem,
  tripId: string,
  tripType?: string,
  destinationCountry?: string | null,
  showAviasales?: boolean
) {
  if (!item.link || !item.destination) return null;
  const shared = {
    destination: item.destination,
    startDate: item.startDate,
    endDate: item.endDate,
    adults: item.adults,
    origin: item.origin,
    tripId,
    tripType,
  };
  if (item.link === 'hotels') {
    return (
      <>
        <AffiliateLink {...shared} type="hotels" partner="expedia" className="bookings-btn bookings-btn-primary">
          Expedia
        </AffiliateLink>
        <AffiliateLink {...shared} type="hotels" partner="booking" className="bookings-btn">
          Booking.com
        </AffiliateLink>
      </>
    );
  }
  if (item.link === 'flights') {
    return (
      <>
        <AffiliateLink {...shared} type="flights" className="bookings-btn bookings-btn-primary">
          Search flights
        </AffiliateLink>
        {showAviasales && (
          <AffiliateLink
            {...shared}
            type="flights"
            partner="aviasales"
            country={destinationCountry ?? undefined}
            className="bookings-btn"
          >
            Aviasales
          </AffiliateLink>
        )}
      </>
    );
  }
  return (
    <>
      <AffiliateLink {...shared} type="tours" partner="viator" className="bookings-btn bookings-btn-primary">
        Find a tour
      </AffiliateLink>
      {travelpayoutsEnabled() && (
        <AffiliateLink {...shared} type="tours" partner="klook" className="bookings-btn">
          Klook
        </AffiliateLink>
      )}
    </>
  );
}

export default function BookingsTab({
  tripId,
  adults,
  kids,
  origin,
  stops,
  stayLocal,
  originCountry,
  destinationCountry,
  tripType,
}: BookingsTabProps) {
  const [days, setDays] = useState<ItineraryDayInput[]>([]);
  const [saved, setSaved] = useState<SavedBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [setupError, setSetupError] = useState<string | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftDay, setDraftDay] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [confirmRemoveFile, setConfirmRemoveFile] = useState<string | null>(null);
  const esimCountry = countryFromStops(stops, destinationCountry);

  const stopsKey = stops
    .map((stop) => `${stop.id}|${stop.city ?? ''}|${stop.startDate}|${stop.endDate}|${stop.nights ?? ''}`)
    .join(';');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([
      fetch(`/api/trips/${tripId}/itinerary`).then(async (res) => ({
        status: res.status,
        body: (await res.json().catch(() => ({}))) as { days?: ItineraryDayInput[]; error?: string },
      })),
      fetch(`/api/trips/${tripId}/bookings`).then(async (res) => ({
        status: res.status,
        body: (await res.json().catch(() => ({}))) as { items?: SavedBooking[]; error?: string },
      })),
    ])
      .then(([itinerary, bookings]) => {
        if (cancelled) return;
        setDays(Array.isArray(itinerary.body.days) ? itinerary.body.days : []);
        setSaved(Array.isArray(bookings.body.items) ? bookings.body.items : []);
        setSetupError(bookings.status === 503 ? bookings.body.error ?? 'Bookings are not set up yet.' : null);
      })
      .catch(() => {
        if (!cancelled) setRowError('Could not load bookings.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tripId, stopsKey]);

  const items = useMemo(
    () =>
      listBookingItems(
        deriveBookingItems({ stops, days, adults, kids, origin, stayLocal }),
        saved
      ),
    [stops, days, adults, kids, origin, stayLocal, saved]
  );

  const prep = useMemo(
    () => prepChecklist({ stayLocal, originCountry, destinationCountry }),
    [stayLocal, originCountry, destinationCountry]
  );

  const flightItem = items.find((item) => item.link === 'flights');
  const flightOrigin = flightItem?.origin?.trim() || DEFAULT_FLIGHT_ORIGIN;
  const flightDestination = flightItem?.destination ?? '';
  const [showAviasales, setShowAviasales] = useState(false);

  useEffect(() => {
    if (!travelpayoutsEnabled() || !flightDestination) {
      setShowAviasales(false);
      return;
    }
    let cancelled = false;
    const params = new URLSearchParams({ origin: flightOrigin, destination: flightDestination });
    if (esimCountry) params.set('country', esimCountry);
    fetch(`/api/affiliate/airport?${params}`)
      .then(async (res) => (res.ok ? ((await res.json()) as { origin?: string | null; destination?: string | null }) : null))
      .then((body) => {
        if (!cancelled) setShowAviasales(Boolean(body?.origin && body?.destination));
      })
      .catch(() => {
        if (!cancelled) setShowAviasales(false);
      });
    return () => {
      cancelled = true;
    };
  }, [flightOrigin, flightDestination, esimCountry]);

  async function saveStatus(itemKey: string, status: SavedBooking['status'], extra?: { title?: string; day_label?: string }) {
    setBusyKey(itemKey);
    setRowError(null);
    try {
      const res = await fetch(`/api/trips/${tripId}/bookings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ item_key: itemKey, status, ...extra }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setSetupError(res.status === 503 ? body.error ?? 'Bookings are not set up yet.' : null);
        setRowError(body.error ?? 'Could not save that.');
        return false;
      }
      setSaved((current) =>
        upsertSaved(current, {
          item_key: itemKey,
          status,
          title: extra?.title,
          day_label: extra?.day_label,
        })
      );
      return true;
    } catch {
      setRowError('Could not save that.');
      return false;
    } finally {
      setBusyKey(null);
    }
  }

  async function attachFile(itemKey: string, file: File) {
    setBusyKey(itemKey);
    setRowError(null);
    try {
      const form = new FormData();
      form.set('item_key', itemKey);
      form.set('file', file);
      const res = await fetch(`/api/trips/${tripId}/bookings`, { method: 'POST', body: form });
      const body = (await res.json().catch(() => ({}))) as {
        error?: string;
        item?: { file_name?: string; signed_url?: string | null; status?: SavedBooking['status'] };
      };
      if (!res.ok || !body.item) {
        setSetupError(res.status === 503 ? body.error ?? 'Bookings are not set up yet.' : null);
        setRowError(body.error ?? 'Could not attach that file.');
        return;
      }
      setSaved((current) =>
        upsertSaved(current, {
          item_key: itemKey,
          status: body.item?.status ?? 'to_book',
          file_name: body.item?.file_name ?? file.name,
          signed_url: body.item?.signed_url ?? null,
        })
      );
    } catch {
      setRowError('Could not attach that file.');
    } finally {
      setBusyKey(null);
    }
  }

  async function removeBooking(itemKey: string, removeFileOnly: boolean) {
    setBusyKey(itemKey);
    setRowError(null);
    try {
      const res = await fetch(`/api/trips/${tripId}/bookings`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ item_key: itemKey, remove_file: removeFileOnly }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setSetupError(res.status === 503 ? body.error ?? 'Bookings are not set up yet.' : null);
        setRowError(body.error ?? (removeFileOnly ? 'Could not remove that file.' : 'Could not delete that booking.'));
        return;
      }
      if (removeFileOnly) {
        setSaved((current) =>
          current.map((row) =>
            row.item_key === itemKey ? { ...row, file_name: null, signed_url: null } : row
          )
        );
        setConfirmRemoveFile(null);
        return;
      }
      setSaved((current) => current.filter((row) => row.item_key !== itemKey));
      setConfirmDelete(null);
    } catch {
      setRowError(removeFileOnly ? 'Could not remove that file.' : 'Could not delete that booking.');
    } finally {
      setBusyKey(null);
    }
  }

  async function addCustom(event: FormEvent) {
    event.preventDefault();
    const title = draftTitle.trim();
    if (!title) {
      setRowError('Add a name for this booking.');
      return;
    }
    const itemKey = `custom:${crypto.randomUUID()}`;
    const day = draftDay.trim();
    const ok = await saveStatus(itemKey, 'to_book', { title, day_label: day || undefined });
    if (!ok) return;
    setDraftTitle('');
    setDraftDay('');
    setAdding(false);
  }

  return (
    <div className="bookings-tab">
      <style>{`
        .bookings-tab { color: #1C1917; }
        .bookings-lead { font-size: 14px; color: #57534E; line-height: 1.55; margin: 0 0 1rem; }
        .bookings-banner {
          font-size: 13px; color: #92400E; background: #FFFBEB; border: 1px solid #FDE68A;
          border-radius: 8px; padding: 10px 12px; margin-bottom: 1rem; line-height: 1.5;
        }
        .bookings-error { font-size: 13px; color: #B91C1C; margin: 0 0 1rem; }
        .bookings-list { display: flex; flex-direction: column; gap: 10px; }
        .bookings-card { background: #fff; border: 1px solid #EAE3D5; border-radius: 12px; padding: 14px; }
        .bookings-card-top { display: flex; justify-content: space-between; gap: 12px; align-items: flex-start; }
        .bookings-kicker {
          font-family: monospace; font-size: 10px; letter-spacing: 0.08em; text-transform: uppercase; color: #78716C;
        }
        .bookings-title { font-size: 15px; font-weight: 600; margin: 3px 0 0; }
        .bookings-sub { font-size: 13px; color: #57534E; margin: 4px 0 0; }
        .bookings-status {
          flex-shrink: 0; border-radius: 999px; padding: 4px 10px; font-size: 12px; font-weight: 600;
          border: 1px solid #EAE3D5; background: #F5F0E8; color: #57534E;
        }
        .bookings-status.is-booked { background: #DCFCE7; border-color: #86EFAC; color: #15803D; }
        .bookings-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; align-items: center; }
        .bookings-btn, .bookings-text-btn {
          display: inline-flex; align-items: center; justify-content: center; min-height: 44px;
          padding: 8px 14px; border-radius: 999px; font-size: 13px; font-weight: 600; cursor: pointer;
          border: 1px solid #1C1917; background: #fff; color: #1C1917; text-decoration: none;
        }
        .bookings-btn-primary { background: #1C1917; color: #fff; }
        .bookings-text-btn { background: transparent; }
        .bookings-file { display: inline-flex; flex-direction: column; gap: 4px; font-size: 12px; color: #44403C; }
        .bookings-file-link { font-size: 13px; color: #1E3A8A; }
        .bookings-confirm { font-size: 13px; color: #44403C; }
        .bookings-add {
          margin-top: 12px; background: transparent; border: 1px dashed #D6CFC4; border-radius: 12px;
          min-height: 44px; width: 100%; font-size: 14px; font-weight: 600; color: #44403C; cursor: pointer;
        }
        .bookings-form { display: flex; flex-direction: column; gap: 8px; margin-top: 12px; }
        .bookings-form label { display: flex; flex-direction: column; gap: 4px; font-size: 13px; color: #44403C; }
        .bookings-form input {
          min-height: 44px; border: 1px solid #D6CFC4; border-radius: 8px; padding: 8px 12px; font-size: 14px;
        }
        .bookings-prep { margin-top: 1.75rem; background: #fff; border: 1px solid #EAE3D5; border-radius: 12px; overflow: hidden; }
        .bookings-prep h2 {
          margin: 0; padding: 12px 14px 0; font-size: 12px; font-family: monospace; letter-spacing: 0.08em;
          text-transform: uppercase; color: #78716C; font-weight: 500;
        }
        .bookings-check {
          display: flex; align-items: center; gap: 10px; padding: 9px 12px; border-top: 1px solid #F5F0E8;
          cursor: pointer; font-size: 13px;
        }
        .bookings-check.is-done { color: #78716C; text-decoration: line-through; }
        .bookings-esim { padding: 12px; border-top: 1px solid #F5F0E8; }
        .bookings-disclosure { font-size: 12px; color: #78716C; line-height: 1.55; margin-top: 1.25rem; }
      `}</style>

      <p className="bookings-lead">
        Each stay, flight, and bookable outing is one row. Mark it booked and keep the confirmation here.
      </p>
      {setupError && <div className="bookings-banner">{setupError}</div>}
      {rowError && <p className="bookings-error">{rowError}</p>}
      {loading ? (
        <p className="bookings-lead">Loading bookings…</p>
      ) : (
        <div className="bookings-list">
          {items.map((item) => {
            const busy = busyKey === item.itemKey;
            return (
              <article key={item.itemKey} className="bookings-card">
                <div className="bookings-card-top">
                  <div>
                    <div className="bookings-kicker">
                      {item.kind === 'stay'
                        ? 'Stay'
                        : item.kind === 'flights'
                          ? 'Flights'
                          : item.kind === 'activity'
                            ? 'Activity'
                            : 'Your booking'}
                    </div>
                    <h2 className="bookings-title">{item.title}</h2>
                    {item.subtitle && <p className="bookings-sub">{item.subtitle}</p>}
                  </div>
                  <span className={`bookings-status${item.status === 'booked' ? ' is-booked' : ''}`}>
                    {item.status === 'booked' ? 'Booked' : 'To book'}
                  </span>
                </div>
                <div className="bookings-actions">
                  {partnerButtons(item, tripId, tripType, esimCountry, showAviasales)}
                  <button
                    type="button"
                    className="bookings-text-btn"
                    disabled={busy}
                    onClick={() =>
                      saveStatus(item.itemKey, item.status === 'booked' ? 'to_book' : 'booked', {
                        title: item.kind === 'custom' ? item.title : undefined,
                        day_label: item.kind === 'custom' ? item.dayLabel || undefined : undefined,
                      })
                    }
                  >
                    {item.status === 'booked' ? 'Mark as to book' : 'Mark as booked'}
                  </button>
                  <label className="bookings-file">
                    {item.fileName ? 'Replace confirmation' : 'Attach confirmation'}
                    <input
                      type="file"
                      accept="application/pdf,.pdf,image/jpeg,image/png,image/webp"
                      disabled={busy}
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        event.target.value = '';
                        if (file) void attachFile(item.itemKey, file);
                      }}
                    />
                  </label>
                  {item.fileName && (
                    item.signedUrl ? (
                      <a className="bookings-file-link" href={item.signedUrl} target="_blank" rel="noopener noreferrer">
                        {item.fileName}
                      </a>
                    ) : (
                      <span className="bookings-file-link">{item.fileName}</span>
                    )
                  )}
                  {item.fileName && confirmRemoveFile === item.itemKey && (
                    <>
                      <span className="bookings-confirm">Remove this file?</span>
                      <button
                        type="button"
                        className="bookings-text-btn"
                        disabled={busy}
                        onClick={() => void removeBooking(item.itemKey, true)}
                      >
                        Remove
                      </button>
                      <button
                        type="button"
                        className="bookings-text-btn"
                        disabled={busy}
                        onClick={() => setConfirmRemoveFile(null)}
                      >
                        Cancel
                      </button>
                    </>
                  )}
                  {item.fileName && confirmRemoveFile !== item.itemKey && (
                    <button
                      type="button"
                      className="bookings-text-btn"
                      disabled={busy}
                      onClick={() => {
                        setConfirmDelete(null);
                        setConfirmRemoveFile(item.itemKey);
                      }}
                    >
                      Remove file
                    </button>
                  )}
                  {item.kind === 'custom' && confirmDelete === item.itemKey && (
                    <>
                      <span className="bookings-confirm">Delete this booking?</span>
                      <button
                        type="button"
                        className="bookings-text-btn"
                        disabled={busy}
                        onClick={() => void removeBooking(item.itemKey, false)}
                      >
                        Delete
                      </button>
                      <button
                        type="button"
                        className="bookings-text-btn"
                        disabled={busy}
                        onClick={() => setConfirmDelete(null)}
                      >
                        Cancel
                      </button>
                    </>
                  )}
                  {item.kind === 'custom' && confirmDelete !== item.itemKey && (
                    <button
                      type="button"
                      className="bookings-text-btn"
                      disabled={busy}
                      onClick={() => {
                        setConfirmRemoveFile(null);
                        setConfirmDelete(item.itemKey);
                      }}
                    >
                      Delete
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {adding ? (
        <form className="bookings-form" onSubmit={addCustom}>
          <label>
            Booking name
            <input
              value={draftTitle}
              onChange={(event) => setDraftTitle(event.target.value)}
              placeholder="Restaurant reservation"
              maxLength={120}
              required
            />
          </label>
          <label>
            Day, if it has one
            <input
              value={draftDay}
              onChange={(event) => setDraftDay(event.target.value)}
              placeholder="Day 2"
              maxLength={40}
            />
          </label>
          <div className="bookings-actions">
            <button type="submit" className="bookings-btn bookings-btn-primary" disabled={busyKey != null}>
              Add booking
            </button>
            <button type="button" className="bookings-text-btn" onClick={() => setAdding(false)}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <button type="button" className="bookings-add" onClick={() => setAdding(true)}>
          + Add a booking
        </button>
      )}

      <section className="bookings-prep" aria-label="Before you go">
        <h2>Before you go</h2>
        {prep.map((item) => {
          const done = saved.some((row) => row.item_key === item.itemKey && row.status === 'done');
          return (
            <label key={item.itemKey} className={`bookings-check${done ? ' is-done' : ''}`}>
              <input
                type="checkbox"
                checked={done}
                onChange={() => saveStatus(item.itemKey, done ? 'to_book' : 'done')}
              />
              {item.label}
            </label>
          );
        })}
        {travelpayoutsEnabled() &&
          showTravelEsim({ stayLocal, originCountry, destinationCountry: esimCountry }) &&
          esimCountry && (
            <div className="bookings-esim">
              <AffiliateLink
                type="esim"
                partner="airalo"
                destination={esimCountry}
                tripId={tripId}
                tripType={tripType}
                className="bookings-btn"
              >
                Get an eSIM for {esimCountry}
              </AffiliateLink>
            </div>
          )}
      </section>

      <p className="bookings-disclosure">
        Where Next may earn a commission if you book through these partner links, at no extra cost to you.
        Payment happens on the partner site.
      </p>
    </div>
  );
}
