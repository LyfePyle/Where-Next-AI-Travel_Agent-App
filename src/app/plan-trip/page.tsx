'use client';

/**
 * Plan trip — origin (home city) vs destination (where to go) are separate.
 * Origin → `from` param for flights. Destination → `stops` / `destination` for AI.
 */

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import PlaceSuggestInput from '@/components/PlaceSuggestInput';
import VibeIcon from '@/components/VibeIcon';
import type { PlaceSuggestion } from '@/lib/place-suggest';
import type { HomePlace } from '@/lib/trip-context';
import StopsBuilder, { makeEmptyStop } from '@/components/StopsBuilder';
import { cleanDestinationText, isRegionDestination } from '@/lib/home-trip-hints';
import { regionTownsFor } from '@/lib/region-places';
import { parsePlanTripSearchParams } from '@/lib/plan-trip-params';
import { appendDateSearchParams, type AppliedDates, type FlexibleLength } from '@/lib/date-range';
import DateRangePicker from '@/components/DateRangePicker';
import { nightsBetween } from '@/lib/trip-stops';
import {
  applyConfirmedPlace,
  gateForValidation,
  stopAlreadyConfirmed,
  stopFromPickedSuggestion,
  type PlaceValidationBody,
} from '@/lib/place-confirmation';
import { planTripStepNumber, type PlanTripStepId } from '@/lib/plan-trip-steps';
import { suggestedTripBudgetUsd } from '@/lib/budget-fit';
import type { ValidatedPlace } from '@/lib/validate-place';
import type { TripStop } from '@/types/trip';

type ConfirmGate = {
  kind: 'choose' | 'edit';
  stopId: string;
  label: string;
  message: string;
  candidates: ValidatedPlace[];
  region?: boolean;
};

const VIBES = [
  { value: 'adventure', label: 'Adventure' },
  { value: 'relaxing', label: 'Relaxing' },
  { value: 'cultural', label: 'Cultural' },
  { value: 'foodie', label: 'Foodie' },
  { value: 'romantic', label: 'Romantic' },
  { value: 'family', label: 'Family' },
  { value: 'budget', label: 'Budget' },
  { value: 'luxury', label: 'Luxury' },
  { value: 'nightlife', label: 'Nightlife' },
  { value: 'nature', label: 'Nature' },
  { value: 'beach', label: 'Beach' },
  { value: 'city', label: 'City breaks' },
  { value: 'spiritual', label: 'Spiritual' },
  { value: 'photography', label: 'Photography' },
  { value: 'hiking', label: 'Hiking' },
  { value: 'wellness', label: 'Wellness' },
];

const MAX_VIBES = 3;

type TripStyle = 'single' | 'multi' | 'surprise' | 'local';
type LocalRange = 'in-town' | 'day' | 'weekend';

const TRIP_STYLES: { value: TripStyle; label: string; sub: string; icon: string }[] = [
  { value: 'single', label: 'One destination', sub: 'A single place to explore', icon: '📍' },
  { value: 'multi', label: 'Multi-city', sub: 'Several cities in one trip', icon: '🧭' },
  { value: 'surprise', label: 'Surprise me', sub: 'Let the AI choose', icon: '✦' },
  { value: 'local', label: 'Stay local', sub: 'No flights from home', icon: '🏡' },
];

const LOCAL_RANGES: { value: LocalRange; label: string; sub: string }[] = [
  { value: 'in-town', label: 'In town', sub: 'A plan in your own city' },
  { value: 'day', label: 'Day trips', sub: 'Within about 2 hours' },
  { value: 'weekend', label: 'Weekend away', sub: 'About 5 hours by car, ferry, or train' },
];

export default function PlanTripPage() {
  const router = useRouter();

  const [tripStyle, setTripStyle] = useState<TripStyle>('single');
  const [localRange, setLocalRange] = useState<LocalRange>('day');
  const [origin, setOrigin] = useState('');
  const [originPlace, setOriginPlace] = useState<HomePlace | null>(null);
  const originFromUrl = useRef(false);
  const [destination, setDestination] = useState('');
  const [confirmedStop, setConfirmedStop] = useState<TripStop | null>(null);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [flexibleMonths, setFlexibleMonths] = useState<string[]>([]);
  const [flexibleLength, setFlexibleLength] = useState<FlexibleLength | null>(null);
  const [flexibleNights, setFlexibleNights] = useState<number | null>(null);
  const [adults, setAdults] = useState(2);
  const [kids, setKids] = useState(0);
  const [budget, setBudget] = useState<number | null>(null);
  const [budgetTouched, setBudgetTouched] = useState(false);
  const [vibes, setVibes] = useState<string[]>([]);
  const [additionalDetails, setAdditionalDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [originError, setOriginError] = useState('');
  const [placeGate, setPlaceGate] = useState<ConfirmGate | null>(null);
  const pendingStopsRef = useRef<TripStop[] | null>(null);
  const acceptedRegions = useRef(new Set<string>());
  const [multiStops, setMultiStops] = useState<TripStop[]>(() => [
    makeEmptyStop(0),
    makeEmptyStop(4),
    makeEmptyStop(8),
  ]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const prefill = parsePlanTripSearchParams(
      params,
      VIBES.map((v) => v.value)
    );
    if (prefill.destination) setDestination(prefill.destination);
    if (prefill.tripStyle) setTripStyle(prefill.tripStyle);
    if (prefill.localRange) setLocalRange(prefill.localRange);
    if (prefill.budget != null && prefill.budget > 0) {
      setBudget(prefill.budget);
      setBudgetTouched(true);
    }
    if (prefill.additionalDetails) setAdditionalDetails(prefill.additionalDetails);
    if (prefill.vibes?.length) setVibes(prefill.vibes.slice(0, MAX_VIBES));
    if (prefill.origin) {
      originFromUrl.current = true;
      setOrigin(prefill.origin);
    }
    if (prefill.adults != null) setAdults(prefill.adults);
    if (prefill.kids != null) setKids(prefill.kids);
    if (prefill.dateMode === 'flexible' && prefill.flexibleMonths?.length) {
      setStartDate('');
      setEndDate('');
      setFlexibleMonths(prefill.flexibleMonths);
      setFlexibleLength(prefill.flexibleLength ?? 'week');
      setFlexibleNights(prefill.flexibleNights ?? 7);
    } else {
      if (prefill.startDate) setStartDate(prefill.startDate);
      if (prefill.endDate) setEndDate(prefill.endDate);
    }
    if (prefill.stops && prefill.stops.length >= 2) {
      setMultiStops(prefill.stops);
    } else if (prefill.numberOfStops) {
      setMultiStops(
        Array.from({ length: prefill.numberOfStops }, (_, i) => makeEmptyStop(i * 4))
      );
    }
  }, []);

  useEffect(() => {
    if (originFromUrl.current) return;
    let cancelled = false;
    fetch('/api/profile/home')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { home?: HomePlace | null } | null) => {
        const home = data?.home;
        if (cancelled || !home?.city) return;
        setOrigin((current) => (current.trim() ? current : home.city));
        setOriginPlace((current) => current ?? home);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const isSurprise = tripStyle === 'surprise';
  const isMulti = tripStyle === 'multi';
  const isLocal = tripStyle === 'local';
  const step = (id: PlanTripStepId) => planTripStepNumber(tripStyle, id);

  const suggestionStops = (isMulti
    ? multiStops.filter((stop) => stop.destination.trim())
    : destination.trim()
      ? [{ destination: destination.trim(), startDate, endDate, nights: startDate && endDate ? nightsBetween(startDate, endDate) : flexibleNights ?? 7 }]
      : []
  ).map((stop) => ({
    ...stop,
    nights:
      'nights' in stop && typeof stop.nights === 'number'
        ? stop.nights
        : stop.startDate && stop.endDate
          ? nightsBetween(stop.startDate, stop.endDate)
          : flexibleNights ?? 7,
  }));
  const suggestedBudget =
    suggestionStops.length > 0
      ? suggestedTripBudgetUsd({
          stops: suggestionStops,
          travelers: adults + kids,
          origin,
        })
      : null;

  useEffect(() => {
    if (budgetTouched) return;
    if (suggestedBudget != null) setBudget(suggestedBudget);
  }, [budgetTouched, suggestedBudget]);

  function toggleVibe(value: string) {
    setVibes((prev) => {
      if (prev.includes(value)) return prev.filter((v) => v !== value);
      if (prev.length >= MAX_VIBES) return prev;
      return [...prev, value];
    });
  }

  function typedStops(): TripStop[] {
    if (isSurprise || (isLocal && localRange !== 'in-town')) return [];
    if (isLocal) {
      const cleaned = cleanDestinationText(origin);
      if (!cleaned) return [];
      return [
        {
          id: 'stop-home',
          destination: cleaned,
          startDate: startDate || '',
          endDate: endDate || '',
        },
      ];
    }
    if (isMulti) {
      const filled = multiStops.filter((stop) => stop.destination.trim());
      if (filled.length > 0) return filled;
    }
    const cleaned = cleanDestinationText(destination);
    if (!cleaned) return [];
    if (
      confirmedStop &&
      cleanDestinationText(confirmedStop.destination) === cleaned &&
      stopAlreadyConfirmed(confirmedStop)
    ) {
      return [{ ...confirmedStop, destination: cleaned, startDate: startDate || '', endDate: endDate || '' }];
    }
    return [
      {
        id: 'stop-main',
        destination: cleaned,
        startDate: startDate || '',
        endDate: endDate || '',
      },
    ];
  }

  function rememberConfirmed(stops: TripStop[]) {
    if (isMulti && multiStops.some((stop) => stop.destination.trim())) {
      setMultiStops((prev) =>
        prev.map((stop) => stops.find((next) => next.id === stop.id) ?? stop)
      );
      return;
    }
    const only = stops[0];
    if (only?.destination) setDestination(only.destination);
  }

  async function resolveTypedStops(
    stops: TripStop[]
  ): Promise<
    | { ok: true; stops: TripStop[] }
    | { ok: false; gate: ConfirmGate; stops: TripStop[] }
  > {
    const next = stops.map((stop) => ({
      ...stop,
      destination: cleanDestinationText(stop.destination),
    }));
    for (const stop of next) {
      if (stopAlreadyConfirmed(stop)) continue;
      if (acceptedRegions.current.has(stop.destination.trim().toLowerCase())) continue;
      if (isRegionDestination(stop.destination) && !regionTownsFor(stop.destination)) continue;
      const res = await fetch('/api/places/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ destination: stop.destination }),
      });
      const data = (await res.json().catch(() => ({}))) as PlaceValidationBody;
      if (data.region && data.ok) {
        acceptedRegions.current.add(stop.destination.trim().toLowerCase());
        continue;
      }
      const gate = gateForValidation(data, stop.destination);
      if (gate.type === 'confident') {
        Object.assign(stop, applyConfirmedPlace(stop, gate.place));
        continue;
      }
      if (gate.type === 'choose') {
        return {
          ok: false,
          stops: next,
          gate: {
            kind: 'choose',
            stopId: stop.id,
            label: stop.destination,
            message: data.region
              ? `${stop.destination} covers a few towns. Pick one, or plan the whole area.`
              : 'Is this the place you meant?',
            candidates: gate.candidates,
            region: Boolean(data.region),
          },
        };
      }
      return {
        ok: false,
        stops: next,
        gate: {
          kind: 'edit',
          stopId: stop.id,
          label: stop.destination,
          message: gate.message,
          candidates: [],
        },
      };
    }
    return { ok: true, stops: next };
  }

  function pushPlan(resolvedStops: TripStop[]) {
    const params = new URLSearchParams();
    params.set('from', origin.trim());
    if (originPlace && originPlace.city === origin.trim()) {
      if (originPlace.lat != null) params.set('originLat', String(originPlace.lat));
      if (originPlace.lng != null) params.set('originLng', String(originPlace.lng));
      if (originPlace.country) params.set('originCountry', originPlace.country);
    }
    void fetch('/api/profile/home', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        city: origin.trim(),
        lat: originPlace?.city === origin.trim() ? originPlace.lat : null,
        lng: originPlace?.city === origin.trim() ? originPlace.lng : null,
        country: originPlace?.city === origin.trim() ? originPlace.country : null,
        saveIfEmpty: true,
      }),
    }).catch(() => {});

    // Trip style → backend tripType. "surprise" has no destination, single trip.
    if (isLocal) {
      params.set('tripType', 'stay-local');
      params.set('localRange', localRange);
      if (localRange === 'in-town' && origin.trim()) {
        const homeStop = {
          id: 'stop-home',
          destination: origin.trim(),
          startDate: startDate || '',
          endDate: endDate || '',
        };
        params.set('destination', origin.trim());
        params.set('stops', JSON.stringify([homeStop]));
      }
    } else if (isMulti) {
      params.set('tripType', 'multi-city');
      params.set('numberOfStops', String(Math.max(2, multiStops.length)));
    } else {
      params.set('tripType', 'single');
    }

    // Destination only applies to single + multi (a region is fine for multi).
    if (!isSurprise && !isLocal && resolvedStops.length > 0) {
      if (isMulti) {
        params.set('stops', JSON.stringify(resolvedStops));
        params.set('destination', resolvedStops.map((s) => s.destination).join(' → '));
        const first = resolvedStops[0];
        const last = resolvedStops[resolvedStops.length - 1];
        if (!flexibleMonths.length) {
          if (startDate) params.set('startDate', startDate);
          else if (first.startDate) params.set('startDate', first.startDate);
          if (endDate) params.set('endDate', endDate);
          else if (last.endDate) params.set('endDate', last.endDate);
        }
      } else {
        params.set('stops', JSON.stringify(resolvedStops));
        params.set('destination', resolvedStops.map((s) => s.destination).join(' → '));
      }
    }

    appendDateSearchParams(params, {
      startDate,
      endDate,
      flexibleMonths,
      flexibleLength,
      nights:
        flexibleMonths.length && flexibleNights
          ? flexibleNights
          : startDate && endDate
            ? nightsBetween(startDate, endDate)
            : null,
    });
    if (vibes.length) params.set('vibes', vibes.join(','));
    if (additionalDetails.trim()) params.set('additionalDetails', additionalDetails.trim());

    params.set('adults', String(adults));
    params.set('kids', String(kids));
    if (budget != null && budget > 0) params.set('budgetAmount', String(budget));

    router.push(`/suggestions?${params.toString()}`);
  }

  async function continueWith(stops: TripStop[]) {
    if (stops.length === 0) {
      pushPlan([]);
      return;
    }
    pendingStopsRef.current = stops;
    const resolved = await resolveTypedStops(stops);
    if (!resolved.ok) {
      pendingStopsRef.current = resolved.stops;
      rememberConfirmed(resolved.stops);
      setPlaceGate(resolved.gate);
      setSubmitting(false);
      return;
    }
    rememberConfirmed(resolved.stops);
    setPlaceGate(null);
    pushPlan(resolved.stops);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    if (!origin.trim()) {
      setOriginError('Please enter your home city.');
      return;
    }
    setOriginError('');
    setPlaceGate(null);
    const planned = typedStops();
    for (let i = 1; i < planned.length; i += 1) {
      const prev = (planned[i - 1].city || planned[i - 1].destination).split(',')[0].trim().toLowerCase();
      const here = (planned[i].city || planned[i].destination).split(',')[0].trim().toLowerCase();
      if (prev && prev === here) {
        setPlaceGate({
          kind: 'edit',
          stopId: planned[i].id,
          label: planned[i].destination,
          message: `${planned[i].city || planned[i].destination} is already the stop before this one.`,
        });
        return;
      }
    }
    setSubmitting(true);
    void continueWith(planned).catch(() => {
      setSubmitting(false);
      setPlaceGate({
        kind: 'edit',
        stopId: '',
        label: destination.trim() || 'that place',
        message: "We couldn't check that place. Edit the name and try again.",
        candidates: [],
      });
    });
  }

  function acceptCandidate(place: ValidatedPlace) {
    const pending = pendingStopsRef.current;
    if (!pending || !placeGate) return;
    const next = pending.map((stop) =>
      stop.id === placeGate.stopId ? applyConfirmedPlace(stop, place) : stop
    );
    setSubmitting(true);
    setPlaceGate(null);
    void continueWith(next);
  }

  const tripNights =
    startDate && endDate
      ? nightsBetween(startDate, endDate)
      : flexibleMonths.length && flexibleNights
        ? flexibleNights
        : null;

  function applyDates(next: AppliedDates) {
    setStartDate(next.startDate);
    setEndDate(next.endDate);
    setFlexibleMonths(next.flexibleMonths);
    setFlexibleLength(next.flexibleLength);
    setFlexibleNights(next.flexibleMonths.length ? next.nights : null);
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'var(--wn-cream)',
        fontFamily: "Georgia, 'Times New Roman', serif",
      }}
    >
      <div
        style={{
          background: 'var(--wn-ink)',
          color: '#fff',
          padding: '3rem 1.5rem 2.5rem',
          textAlign: 'center',
        }}
      >
        <div style={{ maxWidth: 560, margin: '0 auto' }}>
          <div
            style={{
              fontFamily: 'monospace',
              fontSize: 11,
              textTransform: 'uppercase',
              letterSpacing: '0.12em',
              color: 'rgba(255,255,255,0.4)',
              marginBottom: 12,
            }}
          >
            AI-powered travel planning
          </div>
          <h1
            style={{
              fontSize: 'clamp(2rem,5vw,2.75rem)',
              fontWeight: 400,
              letterSpacing: '-0.02em',
              lineHeight: 1.15,
              marginBottom: 12,
            }}
          >
            Where do you want to go?
          </h1>
          <p
            style={{
              fontSize: 15,
              color: 'rgba(255,255,255,0.5)',
              lineHeight: 1.6,
              maxWidth: 400,
              margin: '0 auto',
            }}
          >
            Tell us where you&apos;re based and we&apos;ll find the best trips for you — or name a
            destination and we&apos;ll plan the perfect itinerary.
          </p>
        </div>
      </div>

      <div style={{ maxWidth: 600, margin: '0 auto', padding: '2rem 1.25rem 4rem' }}>
        <form onSubmit={handleSubmit} noValidate>
          <FormSection
            step={step('kind')}
            title="What kind of trip?"
            subtitle="Pick a style — you can change it any time"
          >
            <div className="grid grid-cols-2 gap-2.5">
              {TRIP_STYLES.map((style) => {
                const active = tripStyle === style.value;
                return (
                  <button
                    key={style.value}
                    type="button"
                    onClick={() => setTripStyle(style.value)}
                    style={{
                      padding: '16px 10px',
                      borderRadius: 12,
                      border: `1.5px solid ${active ? 'var(--wn-ink)' : 'var(--wn-line)'}`,
                      background: active ? 'var(--wn-ink)' : '#fff',
                      color: active ? '#fff' : 'var(--wn-subtle)',
                      cursor: 'pointer',
                      fontFamily: 'inherit',
                      textAlign: 'center',
                      transition: 'all 0.15s',
                    }}
                  >
                    <div style={{ fontSize: 22, marginBottom: 6 }}>{style.icon}</div>
                    <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 2 }}>
                      {style.label}
                    </div>
                    <div
                      style={{
                        fontSize: 10,
                        fontFamily: 'monospace',
                        color: active ? 'rgba(255,255,255,0.6)' : 'var(--wn-muted)',
                        lineHeight: 1.3,
                      }}
                    >
                      {style.sub}
                    </div>
                  </button>
                );
              })}
            </div>
          </FormSection>

          <FormSection
            step={step('origin')}
            title="Where are you based?"
            subtitle="Your home city — used for travel times and flights"
          >
            <div>
              <PlaceSuggestInput
                aria-label="Home city"
                placeholder="e.g. Vancouver, London, Sydney…"
                value={origin}
                useIpBias
                onChange={(value) => {
                  setOrigin(value);
                  setOriginError('');
                  setOriginPlace((current) => (current && current.city === value ? current : null));
                }}
                onPick={(suggestion: PlaceSuggestion) => {
                  setOriginPlace({
                    city: suggestion.label,
                    lat: suggestion.lat,
                    lng: suggestion.lng,
                    country: suggestion.country,
                  });
                }}
                className="wn-input"
                style={{
                  ...inputStyle,
                  borderColor: originError ? 'var(--wn-danger)' : undefined,
                }}
              />
              {originError && (
                <p
                  style={{
                    fontSize: 12,
                    color: 'var(--wn-danger)',
                    marginTop: 6,
                    fontFamily: 'monospace',
                  }}
                >
                  {originError}
                </p>
              )}
            </div>
          </FormSection>

          {isLocal && (
            <FormSection
              step={step('range')}
              title="How far?"
              subtitle="Travel is a drive, ferry, or train."
            >
              <div className="grid grid-cols-1 gap-2.5">
                {LOCAL_RANGES.map((range) => {
                  const active = localRange === range.value;
                  return (
                    <button
                      key={range.value}
                      type="button"
                      onClick={() => setLocalRange(range.value)}
                      style={{
                        padding: '14px 16px',
                        borderRadius: 12,
                        border: `1.5px solid ${active ? 'var(--wn-ink)' : 'var(--wn-line)'}`,
                        background: active ? 'var(--wn-ink)' : '#fff',
                        color: active ? '#fff' : 'var(--wn-subtle)',
                        cursor: 'pointer',
                        fontFamily: 'inherit',
                        textAlign: 'left',
                      }}
                    >
                      <div style={{ fontSize: 14, fontWeight: 600 }}>{range.label}</div>
                      <div
                        style={{
                          fontSize: 12,
                          fontFamily: 'monospace',
                          color: active ? 'rgba(255,255,255,0.65)' : 'var(--wn-muted)',
                          marginTop: 2,
                        }}
                      >
                        {range.sub}
                      </div>
                    </button>
                  );
                })}
              </div>
            </FormSection>
          )}

          {!isSurprise && !isLocal && (
            <FormSection
              step={step('destination')}
              title={isMulti ? 'Which region or cities?' : 'Where do you want to go?'}
              subtitle={
                isMulti
                  ? 'Name a country or region (e.g. Southeast Asia) — or leave blank for ideas'
                  : 'Leave blank and our AI will suggest the best destinations for you'
              }
              optional
            >
              <PlaceSuggestInput
                aria-label="Destination"
                placeholder={
                  isMulti
                    ? 'e.g. Southeast Asia, Italy, Japan… or leave blank'
                    : 'e.g. Thailand, Japan, New York… or leave blank'
                }
                value={destination}
                onChange={(value) => {
                  setDestination(value);
                  setConfirmedStop(null);
                  setPlaceGate(null);
                }}
                onPick={(suggestion: PlaceSuggestion) => {
                  setConfirmedStop(
                    stopFromPickedSuggestion(
                      {
                        id: 'stop-main',
                        destination: '',
                        startDate: startDate || '',
                        endDate: endDate || '',
                      },
                      suggestion
                    )
                  );
                }}
                className="wn-input"
                style={inputStyle}
              />
              {destination.trim() ? (
                <div
                  style={{
                    marginTop: 8,
                    fontSize: 12,
                    color: 'var(--wn-ink)',
                    fontFamily: 'monospace',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <span>✓</span>{' '}
                  {isMulti
                    ? `AI will plan multi-city trips around ${destination.trim()}`
                    : `AI will show trip options within ${destination.trim()}`}
                </div>
              ) : (
                <div
                  style={{
                    marginTop: 8,
                    fontSize: 12,
                    color: 'var(--wn-muted)',
                    fontFamily: 'monospace',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <span>✦</span> AI will suggest the best{' '}
                  {isMulti ? 'multi-city routes' : 'destinations'} from{' '}
                  {origin.trim() || 'your city'}
                </div>
              )}
            </FormSection>
          )}

          {isMulti && (
            <FormSection
              step={step('dates')}
              title="When are you travelling?"
              optional
              subtitle="Set a trip length and we'll even-split nights across your stops — then drag to adjust"
            >
              <DateRangePicker
                startDate={startDate}
                endDate={endDate}
                flexibleMonths={flexibleMonths}
                flexibleLength={flexibleLength}
                nights={tripNights}
                onApply={applyDates}
              />
            </FormSection>
          )}

          {isMulti && (
            <FormSection
              step={step('stops')}
              title="Your stops"
              subtitle={
                startDate && tripNights
                  ? 'Home is the field above. Drag nights between Stop 1, Stop 2, and the rest.'
                  : 'Home is the field above. The first city here is Stop 1.'
              }
              optional
            >
              <StopsBuilder
                stops={multiStops}
                onChange={(stops) => {
                  setMultiStops(stops);
                  setPlaceGate(null);
                }}
                maxStops={8}
                totalNights={tripNights}
                tripStart={startDate}
              />
            </FormSection>
          )}

          {!isMulti && (
          <FormSection
            step={step('dates')}
            title="When are you travelling?"
            optional
            subtitle="Helps the AI check seasonality and pricing"
          >
            <DateRangePicker
              startDate={startDate}
              endDate={endDate}
              flexibleMonths={flexibleMonths}
              flexibleLength={flexibleLength}
              nights={tripNights}
              onApply={applyDates}
            />
          </FormSection>
          )}

          <FormSection step={step('party')} title="Who's travelling?">
            <div className="grid grid-cols-1 min-[480px]:grid-cols-2 gap-3">
              <Counter
                label="Adults"
                sub="Age 18+"
                value={adults}
                min={1}
                max={9}
                onChange={setAdults}
              />
              <Counter
                label="Children"
                sub="Under 18"
                value={kids}
                min={0}
                max={8}
                onChange={setKids}
              />
            </div>
          </FormSection>

          <FormSection step={step('budget')} title="What's your budget?" optional>
            <div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'baseline',
                  marginBottom: 12,
                }}
              >
                <span style={{ fontSize: 13, color: 'var(--wn-muted)' }}>
                  Total budget (USD) for all travellers
                  {!budgetTouched && budget != null ? ' · suggested' : ''}
                </span>
                <span
                  style={{
                    fontSize: 22,
                    fontWeight: 700,
                    fontFamily: SANS,
                    color: 'var(--wn-ink)',
                  }}
                >
                  {budget != null ? `$${budget.toLocaleString()}` : 'Optional'}
                </span>
              </div>
              <input
                type="range"
                min={500}
                max={Math.max(20000, suggestedBudget ?? 20000, budget ?? 0)}
                step={250}
                value={budget ?? suggestedBudget ?? 500}
                onChange={(e) => {
                  setBudgetTouched(true);
                  setBudget(Number(e.target.value));
                }}
                className="w-full cursor-pointer min-h-[44px]"
                style={{ height: 6, opacity: 1 }}
              />
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  marginTop: 6,
                  fontSize: 11,
                  color: 'var(--wn-muted)',
                  fontFamily: SANS,
                }}
              >
                <span>$500</span>
                <span>${Math.max(20000, suggestedBudget ?? 20000).toLocaleString()}</span>
              </div>
              {budget != null && adults + kids > 0 && (
                <div
                  style={{
                    marginTop: 8,
                    fontSize: 12,
                    color: 'var(--wn-muted)',
                    fontFamily: SANS,
                  }}
                >
                  ≈ ${Math.round(budget / (adults + kids)).toLocaleString()} per person
                  {!budgetTouched ? ' · suggested for this trip length and destination' : ''}
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  setBudgetTouched(true);
                  setBudget(null);
                }}
                className="wn-btn-text mt-2"
              >
                Leave budget blank
              </button>
            </div>
          </FormSection>

          <FormSection
            step={step('vibes')}
            title="What's your vibe?"
            optional
            subtitle={`Pick up to ${MAX_VIBES} to help the AI match your style`}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {VIBES.map((v) => {
                const selected = vibes.includes(v.value);
                const atMax = vibes.length >= MAX_VIBES;
                const disabled = !selected && atMax;
                return (
                  <button
                    key={v.value}
                    type="button"
                    onClick={() => toggleVibe(v.value)}
                    disabled={disabled}
                    className={selected ? 'wn-chip is-selected' : 'wn-chip'}
                    style={{
                      cursor: disabled ? 'not-allowed' : 'pointer',
                      opacity: disabled ? 0.6 : 1,
                      color: !selected && disabled ? 'var(--wn-muted)' : undefined,
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <VibeIcon name={v.value} />
                      {v.label}
                    </span>
                  </button>
                );
              })}
            </div>
            {vibes.length >= MAX_VIBES && (
              <div
                style={{
                  marginTop: 8,
                  fontSize: 12,
                  color: 'var(--wn-muted)',
                  fontFamily: SANS,
                }}
              >
                Maximum {MAX_VIBES} selected
              </div>
            )}
          </FormSection>

          <FormSection
            step={step('details')}
            title="Anything else we should know?"
            optional
            subtitle="Special requests — e.g. no flying, travelling with elderly parents, honeymoon"
          >
            <textarea
              value={additionalDetails}
              onChange={(e) => setAdditionalDetails(e.target.value)}
              placeholder="e.g. Train only, no flights • Celebrating our anniversary • Need step-free access"
              rows={3}
              maxLength={400}
              className="wn-input"
              style={{
                ...inputStyle,
                resize: 'vertical',
                lineHeight: 1.5,
                minHeight: 80,
              }}
            />
            <div
              style={{
                marginTop: 6,
                fontSize: 11,
                color: 'var(--wn-muted)',
                fontFamily: 'monospace',
                textAlign: 'right',
              }}
            >
              {additionalDetails.length}/400
            </div>
          </FormSection>

          {placeGate && (
            <div
              style={{
                marginBottom: 16,
                padding: 16,
                borderRadius: 12,
                border: '1px solid #FDE68A',
                background: '#FFFBEB',
              }}
            >
              <p style={{ margin: 0, fontSize: 15, fontWeight: 600, color: '#92400E' }}>
                {placeGate.kind === 'choose' ? placeGate.message : placeGate.message}
              </p>
              {placeGate.kind === 'choose' && (
                <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--wn-muted)' }}>
                  {placeGate.label}
                </p>
              )}
              {placeGate.kind === 'choose' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12 }}>
                  {placeGate.candidates.map((candidate) => (
                    <button
                      key={`${candidate.lat},${candidate.lng}`}
                      type="button"
                      onClick={() => acceptCandidate(candidate)}
                      style={{
                        textAlign: 'left',
                        padding: '10px 12px',
                        borderRadius: 8,
                        border: '1px solid #FDE68A',
                        background: '#fff',
                        cursor: 'pointer',
                        fontFamily: 'inherit',
                      }}
                    >
                      {candidate.place}, {candidate.country}
                    </button>
                  ))}
                  {placeGate.region && (
                    <button
                      type="button"
                      onClick={() => {
                        acceptedRegions.current.add(placeGate.label.trim().toLowerCase());
                        const pending = pendingStopsRef.current ?? [];
                        setSubmitting(true);
                        setPlaceGate(null);
                        void continueWith(pending);
                      }}
                      style={{
                        textAlign: 'left',
                        padding: '10px 12px',
                        borderRadius: 8,
                        border: '1px solid var(--wn-ink)',
                        background: 'var(--wn-ink)',
                        color: '#fff',
                        cursor: 'pointer',
                        fontFamily: 'inherit',
                      }}
                    >
                      Plan the whole area
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setPlaceGate({
                        kind: 'edit',
                        stopId: placeGate.stopId,
                        label: placeGate.label,
                        message: placeGate.region
                          ? `Pick a town in ${placeGate.label}, or plan the whole area.`
                          : `None of these match "${placeGate.label}". Edit the name and try again.`,
                        candidates: [],
                      })
                    }
                    style={{
                      textAlign: 'left',
                      padding: '10px 12px',
                      borderRadius: 8,
                      border: '1px solid var(--wn-line)',
                      background: '#fff',
                      cursor: 'pointer',
                      fontFamily: 'inherit',
                      color: 'var(--wn-body)',
                    }}
                  >
                    None of these
                  </button>
                </div>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="wn-btn"
            style={{
              width: '100%',
              padding: '16px 24px',
              background: submitting ? 'var(--wn-muted)' : undefined,
              fontFamily: 'inherit',
              fontSize: 15,
              cursor: submitting ? 'not-allowed' : 'pointer',
              gap: 10,
            }}
          >
            {submitting ? (
              'Getting AI suggestions…'
            ) : (
              <>
                <span>✦</span>
                {isLocal
                  ? localRange === 'in-town'
                    ? `Plan my days in ${origin.trim() || 'town'}`
                    : localRange === 'day'
                      ? `Find day trips from ${origin.trim() || 'home'}`
                      : `Find a weekend away from ${origin.trim() || 'home'}`
                  : isSurprise
                  ? 'Surprise me — find my perfect trip'
                  : isMulti
                    ? destination.trim()
                      ? `Plan my multi-city trip around ${destination.trim()}`
                      : 'Find me a multi-city adventure'
                    : destination.trim()
                      ? `Plan my trip to ${destination.trim()}`
                      : 'Find me the perfect trip'}
              </>
            )}
          </button>

          <p
            style={{
              textAlign: 'center',
              fontSize: 12,
              color: 'var(--wn-muted)',
              marginTop: 12,
              fontFamily: 'monospace',
            }}
          >
            Takes 10–15 seconds • Powered by AI
          </p>
        </form>
      </div>
    </div>
  );
}

const SANS =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

const inputStyle: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  fontFamily: "Georgia, 'Times New Roman', serif",
};

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: 11,
  fontFamily: 'monospace',
  textTransform: 'uppercase',
  letterSpacing: '0.06em',
  color: 'var(--wn-muted)',
  marginBottom: 6,
};

function FormSection({
  step,
  title,
  subtitle,
  optional,
  children,
}: {
  step: number;
  title: string;
  subtitle?: string;
  optional?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="wn-card" style={{ marginBottom: 16, padding: '1.5rem' }}>
      <div style={{ marginBottom: 16 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            marginBottom: subtitle ? 4 : 0,
          }}
        >
          <span
            style={{
              width: 24,
              height: 24,
              borderRadius: '50%',
              background: 'var(--wn-ink)',
              color: '#fff',
              fontFamily: 'monospace',
              fontSize: 11,
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            {step}
          </span>
          <h2 style={{ fontSize: 15, fontWeight: 600, color: 'var(--wn-ink)', margin: 0, fontFamily: SANS }}>
            {title}
            {optional && (
              <span
                style={{
                  fontWeight: 400,
                  fontSize: 12,
                  color: 'var(--wn-muted)',
                  marginLeft: 6,
                  fontFamily: 'monospace',
                }}
              >
                optional
              </span>
            )}
          </h2>
        </div>
        {subtitle && (
          <p style={{ fontSize: 12, color: 'var(--wn-muted)', margin: '0 0 0 34px', lineHeight: 1.5, fontFamily: SANS }}>
            {subtitle}
          </p>
        )}
      </div>
      {children}
    </div>
  );
}

function Counter({
  label,
  sub,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  sub: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
}) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '12px 14px',
        border: '1.5px solid var(--wn-line)',
        borderRadius: 10,
        background: 'var(--wn-card)',
        color: 'var(--wn-ink)',
      }}
    >
      <div>
        <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--wn-ink)' }}>{label}</div>
        <div style={{ fontSize: 11, color: 'var(--wn-muted)', fontFamily: 'monospace' }}>{sub}</div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <button
          type="button"
          aria-label={`Decrease ${label}`}
          onClick={() => onChange(Math.max(min, value - 1))}
          disabled={value <= min}
          style={counterBtnStyle(value <= min)}
        >
          −
        </button>
        <span
          style={{
            fontSize: 18,
            fontWeight: 700,
            minWidth: 22,
            textAlign: 'center',
            lineHeight: 1,
            fontFamily: 'var(--font-geist-mono), ui-monospace, monospace',
            // Same ink as labels/inputs — OS dark mode otherwise inherits light --foreground.
            color: 'var(--wn-ink)',
            WebkitTextFillColor: 'var(--wn-ink)',
          }}
        >
          {value}
        </span>
        <button
          type="button"
          aria-label={`Increase ${label}`}
          onClick={() => onChange(Math.min(max, value + 1))}
          disabled={value >= max}
          style={counterBtnStyle(value >= max)}
        >
          +
        </button>
      </div>
    </div>
  );
}

const counterBtnStyle = (disabled: boolean): React.CSSProperties => ({
  width: 44,
  height: 44,
  minWidth: 44,
  minHeight: 44,
  borderRadius: '50%',
  border: disabled ? '1.5px solid var(--wn-line)' : '1.5px solid var(--wn-ink)',
  background: disabled ? 'var(--wn-cream)' : '#fff',
  color: disabled ? 'var(--wn-muted)' : 'var(--wn-ink)',
  fontSize: 20,
  fontWeight: 600,
  lineHeight: 1,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  cursor: disabled ? 'not-allowed' : 'pointer',
  opacity: disabled ? 0.45 : 1,
  boxShadow: disabled ? 'none' : '0 1px 2px rgba(28,25,23,0.08)',
  WebkitTapHighlightColor: 'transparent',
});
