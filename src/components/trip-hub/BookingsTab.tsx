'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import AffiliateLink from '@/components/AffiliateLink';
import {
  bookedDateStamp,
  bookingIsForStop,
  deriveBookingItems,
  listBookingItems,
  prepChecklist,
  type BookingListItem,
  type ItineraryDayInput,
  type SavedBooking,
} from '@/lib/booking-items';
import { ensureLandCrossings } from '@/lib/ensure-land-crossings';
import type { LocalRange } from '@/lib/stay-local';
import { DEFAULT_FLIGHT_ORIGIN, showTravelEsim, travelpayoutsEnabled } from '@/lib/travelpayouts';
import type { TripStop } from '@/types/trip';

interface BookingsTabProps {
  tripId: string;
  adults: number;
  kids: number;
  origin?: string;
  originLat?: number | null;
  originLng?: number | null;
  stops: TripStop[];
  stayLocal?: LocalRange | null;
  storedLegs?: unknown;
  returnFrom?: { city: string; country?: string | null; lat?: number | null; lng?: number | null } | null;
  originCountry?: string | null;
  destinationCountry?: string | null;
  tripType?: string;
  /** Stay plus the legs that arrive and leave this stop. */
  focusStopId?: string;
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
  showAviasales?: boolean,
  kids = 0
) {
  if (!item.link) return null;
  if (!item.destination && item.link !== 'flights') return null;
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
        <AffiliateLink {...shared} type="hotels" partner="expedia" className="bookings-menu-item">
          Expedia
        </AffiliateLink>
        <AffiliateLink {...shared} type="hotels" partner="booking" kids={kids} className="bookings-menu-item">
          Booking.com
        </AffiliateLink>
      </>
    );
  }
  if (item.link === 'cars') {
    return (
      <AffiliateLink {...shared} type="cars" partner="carla" className="bookings-menu-item">
        Carla
      </AffiliateLink>
    );
  }
  if (item.link === 'insurance') {
    return (
      <AffiliateLink {...shared} type="insurance" partner="worldnomads" className="bookings-menu-item">
        World Nomads
      </AffiliateLink>
    );
  }
  if (item.link === 'flights') {
    const flightShared = {
      ...shared,
      flightTrip: item.flightTrip,
      returnFrom: item.returnFrom,
    };
    const aviasales = (showAviasales || (item.asiaRegional && travelpayoutsEnabled())) && (
      <AffiliateLink
        {...flightShared}
        type="flights"
        partner="aviasales"
        country={destinationCountry ?? undefined}
        className="bookings-menu-item"
      >
        Aviasales
      </AffiliateLink>
    );
    const expedia = (
      <AffiliateLink {...flightShared} type="flights" className="bookings-menu-item">
        Expedia
      </AffiliateLink>
    );
    return item.asiaRegional ? (
      <>
        {aviasales}
        {expedia}
      </>
    ) : (
      <>
        {expedia}
        {aviasales}
      </>
    );
  }
  const klookFirst = item.kind === 'ferry' || item.title === 'Private driver / transfer';
  return (
    <>
      {klookFirst && travelpayoutsEnabled() && (
        <AffiliateLink {...shared} type="tours" partner="klook" className="bookings-menu-item">
          Klook
        </AffiliateLink>
      )}
      <AffiliateLink {...shared} type="tours" partner="viator" className="bookings-menu-item">
        Viator
      </AffiliateLink>
      {!klookFirst && travelpayoutsEnabled() && (
        <AffiliateLink {...shared} type="tours" partner="klook" className="bookings-menu-item">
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
  originLat,
  originLng,
  stops,
  stayLocal,
  storedLegs,
  returnFrom,
  originCountry,
  destinationCountry,
  tripType,
  focusStopId,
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
  const [findKey, setFindKey] = useState<string | null>(null);
  const [moreKey, setMoreKey] = useState<string | null>(null);
  const [crossingsReady, setCrossingsReady] = useState(0);
  const [crossingsLoaded, setCrossingsLoaded] = useState(false);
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

  useEffect(() => {
    let cancelled = false;
    setCrossingsLoaded(false);
    void ensureLandCrossings([
      { lat: originLat, lng: originLng },
      ...stops.map((stop) => ({ lat: stop.lat, lng: stop.lng })),
    ]).finally(() => {
      if (!cancelled) {
        setCrossingsReady((count) => count + 1);
        setCrossingsLoaded(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [originLat, originLng, stopsKey]);

  const items = useMemo(
    () =>
      listBookingItems(
        deriveBookingItems({ stops, days, adults, kids, origin, originLat, originLng, stayLocal, storedLegs, returnFrom }),
        saved
      ),
    [stops, days, adults, kids, origin, originLat, originLng, stayLocal, storedLegs, returnFrom, saved, crossingsReady]
  );
  const visibleItems = focusStopId
    ? items.filter((item) => bookingIsForStop(item, focusStopId))
    : items;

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

  useEffect(() => {
    function onPointer(event: PointerEvent) {
      const target = event.target;
      if (target instanceof Element && target.closest('.bookings-menu')) return;
      setFindKey(null);
      setMoreKey(null);
    }
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, []);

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
        .bookings-card { background: #fff; border: 1px solid #EAE3D5; border-radius: 16px; padding: 1.15rem 1.2rem; }
        .bookings-card-top { display: flex; justify-content: space-between; gap: 12px; align-items: flex-start; }
        .bookings-kicker {
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
          font-size: 12px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: #78716C;
        }
        .bookings-title { font-family: Georgia, "Times New Roman", serif; font-size: 16px; font-weight: 500; margin: 3px 0 0; }
        .bookings-sub { font-size: 13px; color: #57534E; margin: 4px 0 0; }
        .bookings-status {
          flex-shrink: 0; border-radius: 999px; padding: 4px 10px; font-size: 12px; font-weight: 600;
          border: 1px solid #EAE3D5; background: #F5F0E8; color: #57534E;
        }
        .bookings-status.is-booked { background: transparent; border-color: transparent; color: #78716C; padding-left: 0; padding-right: 0; }
        .bookings-card.is-shifted { background: #FFFBEB; border-color: #FDE68A; }
        .bookings-shift { margin: 0 0 8px; font-size: 13px; line-height: 1.45; color: #92400E; }
        .bookings-booked-mark { color: #1C1917; margin-right: 0.35em; }
        .bookings-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; align-items: center; }
        .bookings-menu { position: relative; flex: 0 0 auto; }
        .bookings-find, .bookings-more, .bookings-ferry, .bookings-btn, .bookings-text-btn, .bookings-add, .bookings-menu-item {
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
        }
        .bookings-find, .bookings-more {
          min-height: 40px; border-radius: 999px; font-size: 14px; font-weight: 600; cursor: pointer;
        }
        .bookings-find {
          border: 0; background: #1C1917; color: #fff; padding: 0 16px;
          display: inline-flex; align-items: center; text-decoration: none; min-height: 44px;
        }
        .bookings-ferry {
          display: inline-flex; align-items: center; justify-content: center; min-height: 44px;
          padding: 0 16px; border-radius: 999px; border: 1px solid #1C1917; background: transparent;
          color: #1C1917; font-size: 14px; font-weight: 600; text-decoration: none;
        }
        .bookings-more {
          width: 40px; border: 1px solid #EAE3D5; background: #fff; color: #1C1917; font-size: 18px; line-height: 1;
        }
        .bookings-popover {
          position: absolute; z-index: 20; top: calc(100% + 6px); min-width: 200px;
          background: #fff; border: 1px solid #EAE3D5; border-radius: 12px;
          box-shadow: 0 8px 24px rgba(28,25,23,0.08); padding: 6px; display: flex; flex-direction: column;
        }
        .bookings-popover.is-find { left: 0; }
        .bookings-popover.is-more { right: 0; }
        .bookings-menu-item {
          display: flex; align-items: center; width: 100%; min-height: 40px; padding: 8px 10px;
          border: 0; border-radius: 8px; background: transparent; color: #1C1917; font-size: 14px;
          font-weight: 500; text-align: left; text-decoration: none; cursor: pointer;
        }
        .bookings-menu-item:hover { background: #F5F0E8; }
        .bookings-file-input { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); border: 0; }
        .bookings-btn, .bookings-text-btn {
          display: inline-flex; align-items: center; justify-content: center; min-height: 44px;
          padding: 8px 14px; border-radius: 999px; font-size: 13px; font-weight: 600; cursor: pointer;
          border: 1px solid #1C1917; background: #fff; color: #1C1917; text-decoration: none;
        }
        .bookings-btn-primary { background: #1C1917; color: #fff; }
        .bookings-text-btn { background: transparent; }
        .bookings-file { display: inline-flex; flex-direction: column; gap: 4px; font-size: 12px; color: #44403C; }
        .bookings-file-link { display: inline-block; margin-top: 4px; font-size: 13px; color: #1C1917; font-weight: 600; }
        .bookings-confirm { font-size: 13px; color: #44403C; }
        .bookings-add {
          margin-top: 12px; background: transparent; border: 1px solid #1C1917; border-radius: 999px;
          min-height: 44px; width: 100%; font-size: 14px; font-weight: 600; color: #1C1917; cursor: pointer;
        }
        .bookings-form { display: flex; flex-direction: column; gap: 8px; margin-top: 12px; }
        .bookings-form label { display: flex; flex-direction: column; gap: 4px; font-size: 13px; color: #44403C; }
        .bookings-form input {
          min-height: 44px; border: 1px solid #EAE3D5; border-radius: 12px; padding: 10px 12px; font-size: 16px;
          background: #fff; color: #1C1917;
        }
        .bookings-prep { margin-top: 1.75rem; background: #fff; border: 1px solid #EAE3D5; border-radius: 16px; overflow: hidden; }
        .bookings-prep h2 {
          margin: 0; padding: 12px 14px 0; font-size: 12px;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
          letter-spacing: 0.06em; text-transform: uppercase; color: #78716C; font-weight: 600;
        }
        .bookings-check {
          display: flex; align-items: center; gap: 10px; padding: 9px 12px; border-top: 1px solid #F5F0E8;
          cursor: pointer; font-size: 13px;
        }
        .bookings-check.is-done { color: #78716C; text-decoration: line-through; }
        .bookings-esim { padding: 12px; border-top: 1px solid #F5F0E8; }
        .bookings-disclosure { font-size: 12px; color: #78716C; line-height: 1.55; margin-top: 1.25rem; }
      `}</style>

      {!focusStopId && (
        <p className="bookings-lead">
          Stays, flights, ferries, and anything you need to book ahead. Mark it booked and keep the confirmation here.
        </p>
      )}
      {setupError && <div className="bookings-banner">{setupError}</div>}
      {rowError && <p className="bookings-error">{rowError}</p>}
      {loading || !crossingsLoaded ? (
        <p className="bookings-lead">Loading bookings…</p>
      ) : (
        <div className="bookings-list">
          {visibleItems.map((item) => {
            const busy = busyKey === item.itemKey;
            return (
              <article key={item.itemKey} className={`bookings-card${item.dateNote ? ' is-shifted' : ''}`}>
                <div className="bookings-card-top">
                  <div>
                    <div className="bookings-kicker">
                      {item.kind === 'stay'
                        ? 'Stay'
                        : item.kind === 'flights'
                          ? 'Flights'
                          : item.kind === 'ferry'
                            ? 'Ferry'
                            : item.kind === 'car'
                              ? 'Car'
                              : item.kind === 'train'
                                ? 'Train'
                              : item.kind === 'insurance'
                                ? 'Insurance'
                                : item.kind === 'activity'
                                  ? 'Activity'
                                  : 'Your booking'}
                    </div>
                    <h2 className="bookings-title">{item.title}</h2>
                    {item.subtitle && <p className="bookings-sub">{item.subtitle}</p>}
                    {item.dateNote && <p className="bookings-shift">{item.dateNote}</p>}
                    {item.fileName && (
                      item.signedUrl ? (
                        <a className="bookings-file-link" href={item.signedUrl} target="_blank" rel="noopener noreferrer">
                          {item.fileName}
                        </a>
                      ) : (
                        <p className="bookings-sub">{item.fileName}</p>
                      )
                    )}
                  </div>
                  <span className={`bookings-status${item.status === 'booked' ? ' is-booked' : ''}`}>
                    {item.status === 'booked' ? (
                      <>
                        <span className="bookings-booked-mark">✓</span>
                        Booked
                      </>
                    ) : (
                      'To book'
                    )}
                  </span>
                </div>
                <div className="bookings-actions">
                  {item.link === 'ferry' && item.href ? (
                    <a
                      className="bookings-ferry"
                      href={item.href}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      BC Ferries
                    </a>
                  ) : item.link ? (
                    <div className="bookings-menu">
                      <button
                        type="button"
                        className="bookings-find"
                        aria-expanded={findKey === item.itemKey}
                        onClick={() => {
                          setMoreKey(null);
                          setFindKey((current) => (current === item.itemKey ? null : item.itemKey));
                        }}
                      >
                        Find
                      </button>
                      {findKey === item.itemKey && (
                        <div className="bookings-popover is-find" role="menu">
                          {partnerButtons(item, tripId, tripType, esimCountry, showAviasales, kids)}
                        </div>
                      )}
                    </div>
                  ) : null}
                  <button
                    type="button"
                    className="bookings-text-btn"
                    disabled={busy}
                    onClick={() => {
                      void saveStatus(item.itemKey, item.status === 'booked' ? 'to_book' : 'booked', {
                        title: item.kind === 'custom' ? item.title : undefined,
                        day_label:
                          item.kind === 'custom'
                            ? item.dayLabel || undefined
                            : item.status === 'booked'
                              ? undefined
                              : bookedDateStamp(item.startDate, item.endDate) || undefined,
                      });
                    }}
                  >
                    {item.status === 'booked' ? 'Mark as to book' : 'Mark as booked'}
                  </button>
                  <div className="bookings-menu">
                    <button
                      type="button"
                      className="bookings-more"
                      aria-label="More booking actions"
                      aria-expanded={moreKey === item.itemKey}
                      onClick={() => {
                        setFindKey(null);
                        setMoreKey((current) => (current === item.itemKey ? null : item.itemKey));
                      }}
                    >
                      ⋯
                    </button>
                    {moreKey === item.itemKey && (
                      <div className="bookings-popover is-more" role="menu">
                        <button
                          type="button"
                          className="bookings-menu-item"
                          disabled={busy}
                          onClick={() => {
                            setMoreKey(null);
                            document.getElementById(`booking-file-${item.itemKey}`)?.click();
                          }}
                        >
                          {item.fileName ? 'Replace confirmation' : 'Attach confirmation'}
                        </button>
                        {item.fileName && confirmRemoveFile !== item.itemKey && (
                          <button
                            type="button"
                            className="bookings-menu-item"
                            disabled={busy}
                            onClick={() => setConfirmRemoveFile(item.itemKey)}
                          >
                            Remove file
                          </button>
                        )}
                        {item.fileName && confirmRemoveFile === item.itemKey && (
                          <>
                            <span className="bookings-confirm" style={{ padding: '6px 10px' }}>Remove this file?</span>
                            <button
                              type="button"
                              className="bookings-menu-item"
                              disabled={busy}
                              onClick={() => {
                                setMoreKey(null);
                                void removeBooking(item.itemKey, true);
                              }}
                            >
                              Remove
                            </button>
                            <button type="button" className="bookings-menu-item" onClick={() => setConfirmRemoveFile(null)}>
                              Cancel
                            </button>
                          </>
                        )}
                        {item.kind === 'custom' && confirmDelete !== item.itemKey && (
                          <button
                            type="button"
                            className="bookings-menu-item"
                            disabled={busy}
                            onClick={() => setConfirmDelete(item.itemKey)}
                          >
                            Delete
                          </button>
                        )}
                        {item.kind === 'custom' && confirmDelete === item.itemKey && (
                          <>
                            <span className="bookings-confirm" style={{ padding: '6px 10px' }}>Delete this booking?</span>
                            <button
                              type="button"
                              className="bookings-menu-item"
                              disabled={busy}
                              onClick={() => {
                                setMoreKey(null);
                                void removeBooking(item.itemKey, false);
                              }}
                            >
                              Delete
                            </button>
                            <button type="button" className="bookings-menu-item" onClick={() => setConfirmDelete(null)}>
                              Cancel
                            </button>
                          </>
                        )}
                      </div>
                    )}
                    <input
                      id={`booking-file-${item.itemKey}`}
                      className="bookings-file-input"
                      type="file"
                      accept="application/pdf,.pdf,image/jpeg,image/png,image/webp"
                      disabled={busy}
                      tabIndex={-1}
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        event.target.value = '';
                        if (file) void attachFile(item.itemKey, file);
                      }}
                    />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {!focusStopId && (adding ? (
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
      ))}

      {!focusStopId && (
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
      )}

      <p className="bookings-disclosure">
        Where Next may earn a commission if you book through these partner links, at no extra cost to you.
        Payment happens on the partner site.
      </p>
    </div>
  );
}
