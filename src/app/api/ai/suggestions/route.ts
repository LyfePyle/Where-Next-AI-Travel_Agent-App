import { NextResponse } from 'next/server';
import OpenAI from 'openai';
import { TripPrefsSchema, normalizePrefs } from '@/lib/trip-prefs';
import { aiDateLine } from '@/lib/date-range';
import { suggestionCache, generateCacheKey, cacheMetrics } from '@/lib/cache';
import { typicalWeatherForMonth } from '@/lib/typical-weather';
import { getCurrencyForLocale, getExchangeRate } from '@/lib/exchange';
import { clientIpKey } from '@/lib/client-ip';
import { rateLimit } from '@/lib/rate-limit';
import { hasCompareIntent } from '@/lib/compare-intent';
import { fetchCompareSummary } from '@/lib/compare-summary';
import { applyStayTierToSuggestions, hotelBandForPlace, planCostBreakdown, planningBudgetUsd } from '@/lib/budget-fit';
import { routeFlightsUsd } from '@/lib/flight-estimate';
import {
  OPENAI_PLANNER_DETAILS_MODEL,
  OPENAI_PLANNER_MODEL,
  OPENAI_PLANNER_REASONING,
} from '@/lib/openai-model';
import seedSuggestions from '@/data/seed/suggestions.json';
import {
  broadPlaceName,
  distinctStopMixes,
  fillRoutesForPlace,
  isBroadDestination,
  needsTownMixes,
  routeFitsRegion,
} from '@/lib/broad-destination';
import { dedupeNearDuplicateSuggestions } from '@/lib/suggestion-dedupe';
import { readPersistedSuggestions, writePersistedSuggestions } from '@/lib/suggestion-persist';
import { capStopsForRange, splitNightsAcrossStops, stopCountRange, trimStopsForNights } from '@/lib/trip-stop-scale';
import {
  checkRouteAgainstRequest,
  countryRouteRules,
  isCountryDestination,
  requestRuleText,
  askedToStayInOneArea,
  askedCountryCount,
} from '@/lib/follow-request';
import { wantsMultiCountryTrip } from '@/lib/home-trip-hints';
import { cleanCityName } from '@/lib/place-display-name';
import {
  isStayLocalTripType,
  isHomePlace,
  normalizeStayLocalSuggestion,
  parseLocalRange,
  stayLocalSystemPrompt,
  stayLocalUserPrompt,
  type LocalRange,
} from '@/lib/stay-local';

export const runtime = 'nodejs';

const openai = process.env.OPENAI_API_KEY
  ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
  : null;

function uniqueTowns(stops: unknown, regionName: string): string[] {
  if (!Array.isArray(stops)) return [];
  const region = regionName.trim().toLowerCase();
  const towns: string[] = [];
  const seen = new Set<string>();
  for (const stop of stops) {
    const town = cleanCityName(String(stop || ''));
    const key = town.toLowerCase();
    if (!town || key === region || seen.has(key)) continue;
    seen.add(key);
    towns.push(town);
  }
  return towns;
}

function labelSuggestion(suggestion: any, regionName = ''): any {
  if (!suggestion || typeof suggestion !== 'object') return suggestion;
  const stops = uniqueTowns(suggestion.stops, regionName);
  const city = cleanCityName(String(suggestion.city || suggestion.destination || ''));
  const destination = cleanCityName(String(suggestion.destination || city));
  const nextCity =
    regionName && city.toLowerCase() === regionName.trim().toLowerCase() && stops[0]
      ? stops[0]
      : city;
  return {
    ...suggestion,
    city: nextCity,
    destination,
    stops: stops.length ? stops : suggestion.stops,
  };
}

function isBroadRoute(suggestion: any, minStops = 2): boolean {
  return Array.isArray(suggestion?.stops) && suggestion.stops.length >= minStops;
}

function withNightsSplit(suggestion: any, nights: number, capToRange = false): any {
  const rawStops = Array.isArray(suggestion?.stops) ? suggestion.stops.map((stop: unknown) => String(stop || '').trim()).filter(Boolean) : [];
  if (rawStops.length < 2) return suggestion;
  const stops = capToRange
    ? capStopsForRange(rawStops, nights, suggestion.city)
    : trimStopsForNights(rawStops, nights, suggestion.city);
  if (stops.length < 2) {
    return {
      ...suggestion,
      stops,
      city: stops[0] || suggestion.city,
      stopNights: stops.length ? [Math.max(1, Math.round(nights) || 1)] : undefined,
    };
  }
  return { ...suggestion, stops, stopNights: splitNightsAcrossStops(nights, stops, suggestion.city) };
}

function plannerCallOptions(kind: 'routes' | 'details' | 'stay-local') {
  if (kind === 'details') {
    return {
      model: OPENAI_PLANNER_DETAILS_MODEL,
      reasoning_effort: 'none',
      max_completion_tokens: 2500,
    } as any;
  }
  return {
    model: OPENAI_PLANNER_MODEL,
    reasoning_effort: OPENAI_PLANNER_REASONING,
    max_completion_tokens: kind === 'stay-local' ? 4000 : 12000,
  } as any;
}

function stopsForPricing(suggestion: any, country: string, nights: number) {
  const stops = Array.isArray(suggestion?.stops)
    ? suggestion.stops.map((stop: unknown) => String(stop || '').trim()).filter(Boolean)
    : [];
  const split = Array.isArray(suggestion?.stopNights) ? suggestion.stopNights : [];
  if (stops.length >= 2) {
    return stops.map((city: string, index: number) => ({
      city,
      destination: country ? `${city}, ${country}` : city,
      country,
      nights: Number(split[index]) > 0 ? Number(split[index]) : Math.max(2, Math.round(nights / stops.length)),
    }));
  }
  const city = String(suggestion?.city || suggestion?.destination || '').trim();
  return city
    ? [{ city, destination: country ? `${city}, ${country}` : city, country, nights: Math.max(1, nights) }]
    : [];
}

function applyOwnPrices(suggestion: any, prefs: ReturnType<typeof normalizePrefs>) {
  const country = String(suggestion?.country || prefs.destination || '').trim();
  const stops = stopsForPricing(suggestion, country, prefs.tripDuration);
  if (!stops.length) return suggestion;
  const travelers = prefs.adults + prefs.kids;
  const flights = routeFlightsUsd({
    origin: prefs.from,
    stops,
    travelers,
  });
  const breakdown = planCostBreakdown({
    stops,
    travelers,
    flightsUsd: flights,
    stayTier: 'mid',
    origin: prefs.from,
  });
  const hotelBand = hotelBandForPlace(
    [stops[0].city, stops[0].country].filter(Boolean).join(', '),
    'mid'
  );
  const flightTotal = breakdown.flights;
  return {
    ...suggestion,
    estimatedTotal: breakdown.total,
    flightBand: { min: flightTotal, max: flightTotal },
    flightBandScope: 'party',
    hotelBand: {
      min: hotelBand.min,
      max: hotelBand.max,
      style: hotelBand.style,
      area: hotelBand.area,
    },
  };
}

function skeletonRoute(raw: any) {
  const stops = Array.isArray(raw?.stops)
    ? raw.stops.map((stop: unknown) => String(stop || '').trim()).filter(Boolean)
    : [];
  const city = String(raw?.city || stops[0] || raw?.destination || '').trim();
  const whyItFits = String(raw?.whyItFits || '').trim();
  return {
    ...raw,
    city,
    destination: String(raw?.destination || stops.join(', ') || city).trim(),
    country: String(raw?.country || '').trim(),
    stops: stops.length ? stops : raw?.stops,
    whyItFits,
    description: String(raw?.description || whyItFits).trim(),
    highlights: Array.isArray(raw?.highlights) ? raw.highlights : [],
    itineraryTeaser: Array.isArray(raw?.itineraryTeaser) ? raw.itineraryTeaser : [],
    fitScore: 0,
    hideFitScore: true,
    crowdLevel: raw?.crowdLevel || 'Medium',
    seasonality: raw?.seasonality || '',
    weather: raw?.weather || { condition: 'Check the season for your dates', icon: '🌤️' },
  };
}

async function fillStayLocalDetails(place: any): Promise<any> {
  if (!openai) return place;
  try {
    const completion = await openai.chat.completions.create({
      ...plannerCallOptions('details'),
      messages: [
        {
          role: 'system',
          content:
            'Fill in card details for one stay-local place. Do not change the destination, city, country, whyItFits, or groundTravel. Do not mention flights. Return ONLY a JSON object with description (max 140 chars), highlights (3-4 items, max 3 words each), and itineraryTeaser (2-3 short day previews).',
        },
        {
          role: 'user',
          content: JSON.stringify({
            destination: place.destination,
            city: place.city,
            country: place.country,
            whyItFits: place.whyItFits,
            groundTravel: place.groundTravel,
          }),
        },
      ],
    });
    if (completion.usage) console.info('planner detail usage', completion.usage);
    const text = completion.choices[0]?.message?.content ?? '';
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start < 0 || end < 0) return place;
    const details = JSON.parse(text.slice(start, end + 1));
    return {
      ...place,
      description: String(details.description || place.description || place.whyItFits || '').trim(),
      highlights: Array.isArray(details.highlights)
        ? details.highlights.map((item: unknown) => String(item || '')).filter(Boolean)
        : place.highlights,
      itineraryTeaser: Array.isArray(details.itineraryTeaser)
        ? details.itineraryTeaser.map((item: unknown) => String(item || '')).filter(Boolean)
        : place.itineraryTeaser,
    };
  } catch (err) {
    console.error('Stay-local detail fill failed:', err);
    return place;
  }
}

async function fillRouteDetails(route: any): Promise<any> {
  if (!openai) return route;
  const stops = Array.isArray(route?.stops) ? route.stops : [];
  try {
    const completion = await openai.chat.completions.create({
      ...plannerCallOptions('details'),
      messages: [
        {
          role: 'system',
          content:
            'Fill in card details for one trip route. Do not change the stops, nights, or whyItFits. Do not include prices or hotel ranges. Return ONLY a JSON object with description (max 140 chars), highlights (3-4 items, max 3 words each), itineraryTeaser (2-3 short day previews), and stopPreviews (one object per stop with destination, description max 100 chars, and 3 highlights).',
        },
        {
          role: 'user',
          content: JSON.stringify({
            destination: route.destination,
            country: route.country,
            city: route.city,
            stops,
            stopNights: route.stopNights,
            stopRegions: route.stopRegions,
            whyItFits: route.whyItFits,
          }),
        },
      ],
    });
    if (completion.usage) console.info('planner detail usage', completion.usage);
    const text = completion.choices[0]?.message?.content ?? '';
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start < 0 || end < 0) return route;
    const details = JSON.parse(text.slice(start, end + 1));
    return {
      ...route,
      description: String(details.description || route.description || route.whyItFits || '').trim(),
      highlights: Array.isArray(details.highlights) ? details.highlights.map((item: unknown) => String(item || '')).filter(Boolean) : route.highlights,
      itineraryTeaser: Array.isArray(details.itineraryTeaser)
        ? details.itineraryTeaser.map((item: unknown) => String(item || '')).filter(Boolean)
        : route.itineraryTeaser,
      stopPreviews: Array.isArray(details.stopPreviews) ? details.stopPreviews : route.stopPreviews,
    };
  } catch (err) {
    console.error('Route detail fill failed:', err);
    return route;
  }
}

function suggestionIdentity(suggestion: any): string {
  const stops = Array.isArray(suggestion.stops)
    ? suggestion.stops.map((stop: string) => stop.toLowerCase()).join('>')
    : '';
  return `${String(suggestion.destination || '').toLowerCase()}|${stops}|${String(suggestion.city || '').toLowerCase()}`;
}

function getDefaultSuggestions() {
  const list = Array.isArray(seedSuggestions)
    ? seedSuggestions
    : Object.values(seedSuggestions as Record<string, unknown[]>).flat();
  return list.slice(0, 4);
}

async function enrichWeather(suggestion: any, startDate?: string): Promise<any> {
  try {
    const cityName = suggestion.city || suggestion.destination;
    if (!cityName) return suggestion;
    const weather = await typicalWeatherForMonth(cityName, suggestion.country, startDate);
    if (!weather) {
      return {
        ...suggestion,
        weather: {
          condition: 'Check the season for your dates',
          icon: '🌤️',
          summary: 'Check the season for your dates',
          source: 'typical',
        },
      };
    }
    return {
      ...suggestion,
      weather: {
        temp: weather.temp,
        condition: weather.condition,
        icon: weather.icon,
        summary: weather.summary,
        source: 'typical',
      },
    };
  } catch {
    return suggestion;
  }
}

/** Correct AI totals when it treated the user's trip budget as per-person. */
function normalizeEstimatedTotal(
  estimatedTotal: unknown,
  budgetAmount: number | undefined,
  travelers: number
): number | undefined {
  const total =
    typeof estimatedTotal === 'number' && Number.isFinite(estimatedTotal)
      ? estimatedTotal
      : undefined;
  if (total == null || travelers <= 1) return total;

  const budget = budgetAmount && budgetAmount > 0 ? budgetAmount : undefined;
  if (!budget) return total;

  const doubled = budget * travelers;
  if (total >= doubled * 0.85 && total <= doubled * 1.15) {
    return Math.round(total / travelers);
  }
  return total;
}

function applyCurrency(
  suggestion: any,
  exchange: { rate: number; target: string; source: 'live' | 'fallback' }
): any {
  const rate = exchange.rate || 1;
  const currency = exchange.target || 'USD';

  const convert = (value: unknown) =>
    typeof value === 'number' ? Math.round(value * rate) : value;

  return {
    ...suggestion,
    currency,
    exchangeRate: rate,
    exchangeSource: exchange.source,
    estimatedTotal: convert(suggestion.estimatedTotal),
    flightBand: suggestion.flightBand
      ? {
          ...suggestion.flightBand,
          min: convert(suggestion.flightBand.min),
          max: convert(suggestion.flightBand.max),
        }
      : suggestion.flightBand,
    hotelBand: suggestion.hotelBand
      ? {
          ...suggestion.hotelBand,
          min: convert(suggestion.hotelBand.min),
          max: convert(suggestion.hotelBand.max),
        }
      : suggestion.hotelBand,
  };
}

async function prepareSuggestion(
  suggestion: any,
  exchange: { rate: number; target: string; source: 'live' | 'fallback' },
  prefs: ReturnType<typeof normalizePrefs>,
  skipWeather = false
): Promise<any> {
  const shaped = isStayLocalTripType(prefs.tripType)
    ? {
        ...normalizeStayLocalSuggestion(
          suggestion,
          parseLocalRange(prefs.localRange) ?? 'day',
          prefs.from
        ),
        from: prefs.from,
      }
    : applyOwnPrices(suggestion, prefs);
  const enriched = skipWeather
    ? {
        ...shaped,
        weather: shaped.weather || {
          condition: 'Check the season for your dates',
          icon: '🌤️',
          summary: 'Check the season for your dates',
          source: 'typical',
        },
      }
    : await enrichWeather(shaped, prefs.startDate || undefined);
  const travelers = prefs.adults + prefs.kids;
  const withPartyFlights = partyFlightBand(enriched, travelers);
  const stopsForHotels = Array.isArray(prefs.stops) && prefs.stops.length
    ? prefs.stops
    : prefs.destination
      ? [{ destination: prefs.destination }]
      : [];
  const withHotelTiers = (
    stopsForHotels.length > 0
      ? applyStayTierToSuggestions(withPartyFlights, stopsForHotels, 'mid')
      : withPartyFlights
  ) as typeof withPartyFlights;
  const normalizedTotal = normalizeEstimatedTotal(
    withHotelTiers.estimatedTotal,
    prefs.budgetAmount,
    travelers
  );
  return applyCurrency(
    normalizedTotal != null ? { ...withHotelTiers, estimatedTotal: normalizedTotal } : withHotelTiers,
    exchange
  );
}

/** Store airfare as the total for every traveller, matching Expedia and Aviasales. */
function partyFlightBand(suggestion: any, travelers: number): any {
  const band = suggestion?.flightBand;
  if (!band || typeof band.min !== 'number' || typeof band.max !== 'number') return suggestion;
  if (suggestion.flightBandScope === 'party') return suggestion;
  const count = Math.max(1, Math.round(travelers) || 1);
  const mid = (band.min + band.max) / 2;
  const total = typeof suggestion.estimatedTotal === 'number' ? suggestion.estimatedTotal : null;
  const alreadyParty =
    count > 1 && total != null && mid * count > total * 0.9 && mid <= total;
  if (alreadyParty || count === 1) {
    return { ...suggestion, flightBandScope: 'party' };
  }
  return {
    ...suggestion,
    flightBand: { ...band, min: Math.round(band.min * count), max: Math.round(band.max * count) },
    flightBandScope: 'party',
  };
}

async function maybeEnqueueCompare(
  prefs: ReturnType<typeof normalizePrefs>,
  enqueue: (obj: object) => void
): Promise<unknown> {
  if (
    !openai ||
    isStayLocalTripType(prefs.tripType) ||
    !hasCompareIntent(prefs.additionalDetails, prefs.destination ?? undefined)
  ) {
    return null;
  }
  const summary = await fetchCompareSummary(openai, prefs);
  if (summary) {
    enqueue({ type: 'compare', data: summary });
  }
  return summary ?? null;
}

export async function POST(req: Request) {
  const limit = rateLimit({
    key: `ai-suggestions:${clientIpKey(req)}`,
    limit: 10,
    windowMs: 60 * 1000,
  });

  if (!limit.ok) {
    return NextResponse.json(
      { error: 'Rate limit exceeded. Try again soon.' },
      {
        status: 429,
        headers: {
          'Retry-After': String(limit.retryAfter),
          'X-RateLimit-Limit': '10',
          'X-RateLimit-Remaining': String(limit.remaining),
          'X-RateLimit-Reset': String(Math.floor(limit.resetAt / 1000)),
        },
      }
    );
  }

  let json: any;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = TripPrefsSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid input', issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const prefs = normalizePrefs(parsed.data);
  const locale = req.headers.get('accept-language')?.split(',')[0] ?? 'en-US';
  const targetCurrency = getCurrencyForLocale(locale);
  const exchange = await getExchangeRate('USD', targetCurrency);

  const stopsKey =
    prefs.stops?.map((s) => `${s.destination}:${s.startDate ?? ''}:${s.endDate ?? ''}`).join('|') ??
    '';

  const cacheKey = generateCacheKey.suggestions({
    from: prefs.from,
    budget: prefs.budgetAmount || 2000,
    vibes: prefs.vibes,
    adults: prefs.adults,
    kids: prefs.kids,
    tripType: isStayLocalTripType(prefs.tripType)
      ? `stay-local:${parseLocalRange(prefs.localRange) ?? 'day'}`
      : prefs.tripType ?? 'single',
    numberOfStops: prefs.numberOfStops,
    destination: prefs.destination ?? undefined,
    stopsKey,
    dateKey:
      prefs.dateMode === 'flexible'
        ? `flex:${(prefs.flexibleMonths ?? []).join(',')}:${prefs.tripDuration}`
        : prefs.startDate && prefs.endDate
          ? `${prefs.startDate}:${prefs.endDate}`
          : undefined,
    details: prefs.additionalDetails?.trim() || undefined,
  });

  const skipCache = parsed.data.skipCache === true;
  const memoryHit = skipCache ? null : suggestionCache.get(cacheKey);
  const persisted = skipCache || memoryHit ? null : await readPersistedSuggestions(cacheKey);
  const cachedSuggestions = memoryHit ?? persisted?.suggestions ?? null;
  if (cachedSuggestions) {
    cacheMetrics.recordHit();
    if (!memoryHit) suggestionCache.set(cacheKey, cachedSuggestions);
    const stream = new ReadableStream({
      async start(controller) {
        const enc = new TextEncoder();
        const enqueue = (obj: object) =>
          controller.enqueue(enc.encode(JSON.stringify(obj) + '\n'));
        if (persisted?.compareSummary) {
          enqueue({ type: 'compare', data: persisted.compareSummary });
        }
        const cached = cachedSuggestions as any[];
        const cachedPass = cached.some(
          (suggestion) =>
            checkRouteAgainstRequest(suggestion, {
              destination: prefs.destination,
              nights: prefs.tripDuration,
              details: prefs.additionalDetails ?? undefined,
            }).ok
        );
        if (!cachedPass && cached.length) {
          enqueue({
            type: 'refine',
            message: "Tell us more about what you want and we'll refine this.",
          });
        }
        for (const s of cached) {
          const priced = await prepareSuggestion(s, exchange, prefs);
          enqueue({ type: 'suggestion', data: priced, source: 'cache' });
          await new Promise((r) => setTimeout(r, 80));
        }
        enqueue({ type: 'done' });
        controller.close();
      },
    });
    return new Response(stream, {
      headers: { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-cache', 'X-Accel-Buffering': 'no' },
    });
  }

  cacheMetrics.recordMiss();

  const useAI = process.env.ENABLE_AI_SUGGESTIONS !== 'false' && openai !== null;

  if (!useAI) {
    const stream = new ReadableStream({
      async start(controller) {
        const enc = new TextEncoder();
        if (isStayLocalTripType(prefs.tripType)) {
          controller.enqueue(enc.encode(JSON.stringify({ type: 'error', message: 'Stay-local ideas need the AI planner.' }) + '\n'));
          controller.enqueue(enc.encode(JSON.stringify({ type: 'done' }) + '\n'));
          controller.close();
          return;
        }
        for (const s of getDefaultSuggestions()) {
          const priced = await prepareSuggestion(s, exchange, prefs);
          controller.enqueue(enc.encode(JSON.stringify({ type: 'suggestion', data: priced, source: 'fallback' }) + '\n'));
          await new Promise((r) => setTimeout(r, 100));
        }
        controller.enqueue(enc.encode(JSON.stringify({ type: 'done' }) + '\n'));
        controller.close();
      },
    });
    return new Response(stream, {
      headers: { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-cache' },
    });
  }

  const totalTravelers = prefs.adults + prefs.kids;
  const planningStops =
    prefs.stops?.filter((stop) => stop.destination?.trim()) ??
    (prefs.destination?.trim()
      ? [{ destination: prefs.destination.trim(), startDate: prefs.startDate, endDate: prefs.endDate }]
      : []);
  const planningBudget = planningBudgetUsd({
    budget: prefs.budgetAmount,
    stops: planningStops.map((stop) => ({
      destination: stop.destination,
      startDate: stop.startDate ?? undefined,
      endDate: stop.endDate ?? undefined,
    })),
    travelers: totalTravelers,
    origin: prefs.from,
  });
  const leftoverBudget =
    prefs.budgetAmount && planningBudget && prefs.budgetAmount > planningBudget
      ? prefs.budgetAmount - planningBudget
      : 0;
  const budgetBreakdown = prefs.budgetDaily && prefs.budgetFlights && prefs.budgetHotels
    ? { daily: prefs.budgetDaily, flights: prefs.budgetFlights, hotels: prefs.budgetHotels, total: prefs.budgetAmount }
    : null;

  const stayLocalRange: LocalRange | null = isStayLocalTripType(prefs.tripType)
    ? parseLocalRange(prefs.localRange) ?? 'day'
    : null;
  const stayLocalCap = stayLocalRange === 'in-town' ? 1 : 6;
  const multiCountry =
    !stayLocalRange &&
    (prefs.tripType === 'multi-country' ||
      wantsMultiCountryTrip(prefs.destination, prefs.additionalDetails));
  const isMulti =
    !stayLocalRange &&
    (multiCountry || prefs.tripType === 'multi-city' || prefs.tripType === 'multi-country');
  const townMix = !stayLocalRange && !multiCountry && needsTownMixes(prefs.destination);
  const scaleStops = !stayLocalRange && !multiCountry && isBroadDestination(prefs.destination);
  const stopRange = stopCountRange(prefs.tripDuration);
  const countryTrip = isCountryDestination(prefs.destination);
  const requestRule = requestRuleText(prefs.additionalDetails ?? undefined);
  const countrySpreadRule =
    countryTrip && prefs.tripDuration >= 14 && !askedToStayInOneArea(prefs.additionalDetails ?? undefined)
      ? `
This is a whole-country trip of ${prefs.tripDuration} nights.
- Spread stops over different regions or islands. Do not stay on one island unless the traveller asked to stay in one area.
- Do not fill a route with several beach towns from the same area.
- Return stopRegions: the island or region for each stop, in the same order as stops.
- Stay inside ${prefs.destination}. Do not add towns from another country.
- Use ${stopRange.min === stopRange.max ? stopRange.min : `${stopRange.min}-${stopRange.max}`} stops.
${countryRouteRules(prefs.additionalDetails ?? undefined)}`
      : countryTrip
        ? countryRouteRules(prefs.additionalDetails ?? undefined)
        : '';
  const regionName = townMix ? broadPlaceName(String(prefs.destination || '')) : '';
  const cityName = !townMix && prefs.destination ? broadPlaceName(String(prefs.destination)) : '';
  const askedCountries = askedCountryCount(prefs.additionalDetails ?? undefined, prefs.destination);
  const numStopsRaw = multiCountry
    ? Math.min(15, Math.max(askedCountries ?? 2, prefs.numberOfStops ?? askedCountries ?? 2))
    : (isMulti && prefs.numberOfStops)
      ? Math.min(15, Math.max(2, prefs.numberOfStops))
      : scaleStops
        ? stopRange.target
        : 2;
  const stopsLabel = numStopsRaw === 7 ? '6-9 stops' : numStopsRaw >= 10 ? '10+ stops' : `${numStopsRaw} stops`;
  const stopsInstruction =
    numStopsRaw === 7 ? '6 to 9 cities/stops' : numStopsRaw >= 10 ? '10 or more cities/stops' : `${numStopsRaw} cities/stops`;
  const userStops =
    prefs.stops?.filter((s) => s.destination?.trim()) ??
    (prefs.destination?.trim()
      ? [{ destination: prefs.destination.trim(), startDate: prefs.startDate, endDate: prefs.endDate }]
      : []);
  const hasChosenDestination = userStops.length > 0;
  const chosenDestinationsLine = userStops
    .map((s, i) => {
      const dates =
        s.startDate && s.endDate ? ` (${s.startDate} to ${s.endDate})` : '';
      return `${i + 1}. ${s.destination}${dates}`;
    })
    .join('\n');

  const multiInstruction = isMulti
    ? `
TRIP TYPE: ${multiCountry ? 'Multi-country/region' : 'Multi-city (one country)'}. User wants ${stopsLabel}.
- Each suggestion = ONE complete itinerary (${stopsInstruction}).
- destination = short title, e.g. "Paris, Lyon & Nice" or "London, Paris & Amsterdam"
- city = first or main city; country = main country or region name for multi-country
- Include a "stops" array: ordered list of city names, e.g. ["Paris", "Lyon", "Nice"]
${multiCountry ? `- Every route covers ${askedCountries ?? numStopsRaw} countries, with at least one town in each.
- The asked country count overrides any 4-5 stop range. Use at least ${askedCountries ?? numStopsRaw} stops.
- stopCountries: the country for each stop, same order as stops.` : ''}
- estimatedTotal and bands = for the ENTIRE multi-stop trip; description/whyItFits = describe the itinerary as a whole.
- Include "stopPreviews": array with one object per city in "stops", each with destination (city name), description (max 100 chars, unique to that city), highlights (3 items specific to that city), hotelBand {min,max,style,area} for that city. Do not copy the itinerary description or the same highlights onto every city.`
    : '';

  const destinationInstruction = hasChosenDestination
    ? `
USER HAS ALREADY CHOSEN WHERE TO GO. Do NOT suggest unrelated countries or cities.
- Output distinct trip OPTIONS / itineraries that honor these chosen stops (routes, pacing, neighborhoods, side trips).
- Every suggestion MUST prominently feature the user's destination(s): ${userStops.map((s) => s.destination).join(' → ')}.
- For multi-stop input, respect the order and suggest how to split time between stops.
- destination field = itinerary title; city/country = primary place in that option.`
    : '';

  const cityInstruction = hasChosenDestination && !scaleStops && !isMulti
    ? `
This is a single-city trip in ${cityName || prefs.destination}. Each option must be a different trip, not a renamed copy.
- One option can stay in one neighbourhood of the city.
- Other options add a real day trip or overnight nearby.
- destination title must name that difference.
- Do not return two cards that are the same trip renamed.
- Return fewer than 4 cards if there are not four real differences.`
    : '';

  const broadInstruction = scaleStops
    ? `
The chosen place is a region, island, or country, not a single city.
Return 4 different ways to do this trip inside it. Each option is a different mix of towns.
- Trip length is ${prefs.tripDuration} nights. Use ${stopRange.min === stopRange.max ? `${stopRange.min}` : `${stopRange.min}-${stopRange.max}`} stops.
- stops: ${stopRange.min === stopRange.max ? `${stopRange.min}` : `${stopRange.min} to ${stopRange.max}`} English town names, different on every option. Never use an island or region name as a stop.
- Stay inside ${regionName || prefs.destination}. Do not add towns from another region or country unless the title says so, e.g. "Swiss & French Alps".
- destination: a short English title of that route, e.g. "First town, second town, third town and fourth town"
- city: the first town, in English. Never "Pulau Bali" or the region name alone.
- country: the country in English
- stopNights: nights in each stop, adding up to ${prefs.tripDuration}. Give culture bases and islands 5-6 nights, short beach towns 3-4 nights, and every stop at least 2 nights.`
    : '';

  const flightSystemPrompt = `You are an expert travel planner. Output ${scaleStops || isMulti ? 'exactly 4' : '2 to 4'} ${hasChosenDestination ? 'trip itinerary options' : 'travel destination suggestions'} as a JSON array.
Return routes only. Do not write descriptions, highlights, hotel notes, prices, weather, or day teasers.
whyItFits: one sentence, max 180 chars. Name which stop covers which request.
${prefs.maxFlightTime ? `Prefer destinations within ${prefs.maxFlightTime} hours flight time from ${prefs.from}` : ''}
${multiInstruction}
${destinationInstruction}
${cityInstruction}
${broadInstruction}
${requestRule}
${countrySpreadRule}

Output ONLY a raw JSON array of ${scaleStops || isMulti ? '4' : '2 to 4'} objects — no wrapper, no markdown, no explanation.
Each object must have: destination, country, city, whyItFits${isMulti || scaleStops ? ', stops (array of English town names), stopNights (array of nights per stop)' : ''}${scaleStops || countryTrip ? ', stopRegions (island or region for each stop, same order as stops)' : ''}${multiCountry ? ', stopCountries (country for each stop, same order as stops)' : ''}`;

  const systemPrompt = stayLocalRange
    ? stayLocalSystemPrompt(stayLocalRange, prefs.from)
    : flightSystemPrompt;

  const userPrompt = stayLocalRange
    ? stayLocalUserPrompt({
        range: stayLocalRange,
        from: prefs.from,
        startDate: prefs.startDate,
        endDate: prefs.endDate,
        tripDuration: prefs.tripDuration,
        dateMode: prefs.dateMode,
        flexibleMonths: prefs.flexibleMonths,
        flexibleLength: prefs.flexibleLength,
        adults: prefs.adults,
        kids: prefs.kids,
        budgetAmount: prefs.budgetAmount,
        vibes: prefs.vibes,
        additionalDetails: prefs.additionalDetails,
      })
    : [
    `Origin: ${prefs.from}`,
    hasChosenDestination ? `Chosen destination(s) — MUST appear in every suggestion:\n${chosenDestinationsLine}` : null,
    aiDateLine(prefs),
    `Travelers: ${prefs.adults} adults${prefs.kids ? ` + ${prefs.kids} kids` : ''}`,
    isMulti ? `Trip type: ${prefs.tripType === 'multi-country' ? 'Multiple countries/region' : 'Multiple cities in one country'} — ${stopsLabel}` : null,
    `Budget style: ${prefs.budgetStyle ?? 'comfortable'}`,
    budgetBreakdown
      ? `Budget: $${budgetBreakdown.flights}/person flights, $${budgetBreakdown.hotels}/night hotel, $${budgetBreakdown.daily}/day expenses`
      : planningBudget
        ? leftoverBudget > 0
          ? `Price a realistic mid-range trip for all ${totalTravelers} traveler${totalTravelers === 1 ? '' : 's'} at about $${planningBudget} (NOT per person). The traveller's saved budget is higher, with about $${leftoverBudget} left over. Do not raise hotel, food, or activity prices to spend that leftover.`
          : `Total budget for all ${totalTravelers} traveler${totalTravelers === 1 ? '' : 's'} combined: $${planningBudget} (NOT per person)`
        : `No trip budget was set. Estimate realistic costs for all ${totalTravelers} traveler${totalTravelers === 1 ? '' : 's'}.`,
    `Interests: ${prefs.vibes?.length ? prefs.vibes.join(', ') : 'general travel'}`,
    prefs.additionalDetails ? `Traveller request, treat as a rule: ${prefs.additionalDetails}` : '',
  ].filter(Boolean).join('\n');

  const encoder = new TextEncoder();
  const collected: any[] = [];

  const stream = new ReadableStream({
    async start(controller) {
      const enqueue = (obj: object) =>
        controller.enqueue(encoder.encode(JSON.stringify(obj) + '\n'));

      try {
        const compareSummary = await maybeEnqueueCompare(prefs, enqueue);
        const routeCheckOpts = {
          destination: prefs.destination,
          nights: prefs.tripDuration,
          details: prefs.additionalDetails ?? undefined,
          tripType: multiCountry ? 'multi-country' : prefs.tripType,
          numberOfStops: prefs.numberOfStops ?? askedCountries,
        };
        const sent = new Set<string>();
        const detailJobs: Promise<void>[] = [];
        let retried = false;
        const emitSuggestion = (suggestion: any, source: string) => {
          const key = suggestionIdentity(suggestion);
          if (sent.has(key) || sent.size >= (stayLocalRange ? stayLocalCap : 4)) return;
          sent.add(key);
          enqueue({ type: 'suggestion', data: suggestion, source });
        };
        const emitUpdate = (suggestion: any, source: string) => {
          enqueue({ type: 'suggestion', data: suggestion, source });
        };
        const startDetailFill = (suggestion: any, source: string) => {
          detailJobs.push(
            (async () => {
              const detailed = stayLocalRange
                ? await fillStayLocalDetails(suggestion)
                : await fillRouteDetails(suggestion);
              const priced = await prepareSuggestion(detailed, exchange, prefs);
              const index = collected.findIndex(
                (item) => suggestionIdentity(item) === suggestionIdentity(suggestion)
              );
              if (index >= 0) collected[index] = priced;
              emitUpdate(priced, source);
            })()
          );
        };
        const considerSuggestion = (suggestion: any, source: string) => {
          collected.push(suggestion);
          if (checkRouteAgainstRequest(suggestion, routeCheckOpts).ok) {
            emitSuggestion(suggestion, source);
            startDetailFill(suggestion, source);
          }
        };

        const aiStream = (await openai!.chat.completions.create({
          ...plannerCallOptions(stayLocalRange ? 'stay-local' : 'routes'),
          stream: true,
          stream_options: { include_usage: true },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        })) as unknown as AsyncIterable<{
          choices: Array<{ delta?: { content?: string } }>;
          usage?: { prompt_tokens?: number; completion_tokens?: number };
        }>;

        let buffer = '';
        for await (const chunk of aiStream) {
          if (chunk.usage) {
            console.info('planner route usage', chunk.usage);
          }
          buffer += chunk.choices[0]?.delta?.content ?? '';

          let found = true;
          while (found) {
            found = false;
            const start = buffer.indexOf('{');
            if (start === -1) break;

            let depth = 0, end = -1;
            for (let i = start; i < buffer.length; i++) {
              if (buffer[i] === '{') depth++;
              else if (buffer[i] === '}' && --depth === 0) { end = i; break; }
            }
            if (end === -1) break;

            const objStr = buffer.slice(start, end + 1);
            buffer = buffer.slice(end + 1);

            try {
              const s = labelSuggestion(skeletonRoute(JSON.parse(objStr)), regionName);
              if (s.destination && s.city) {
                if (
                  stayLocalRange &&
                  stayLocalRange !== 'in-town' &&
                  (isHomePlace(s.city, prefs.from) || isHomePlace(s.destination, prefs.from))
                ) {
                  found = true;
                  continue;
                }
                if (stayLocalRange && collected.length >= stayLocalCap) {
                  found = true;
                  continue;
                }
                if (townMix && (!isBroadRoute(s, stopRange.min) || !routeFitsRegion(String(prefs.destination || ''), s.stops, s.country, s.destination))) {
                  found = true;
                  continue;
                }
                s.id = s.id || `ai_${Date.now()}_${collected.length}`;
                const priced = await prepareSuggestion(withNightsSplit(s, prefs.tripDuration, scaleStops && !multiCountry), exchange, prefs, true);
                considerSuggestion(priced, 'openai');
                found = true;
              }
            } catch { /* incomplete fragment */ }
          }
        }

        // Fallback: parse full buffer if incremental extraction got nothing
        if (collected.length === 0 && buffer.trim()) {
          try {
            const clean = buffer.trim().replace(/^```json\n?|```\n?$/g, '');
            let all = JSON.parse(clean);
            if (!Array.isArray(all)) all = all.suggestions ?? [];
            for (const raw of all) {
              const s = labelSuggestion(skeletonRoute(raw), regionName);
              if (stayLocalRange && collected.length >= stayLocalCap) break;
              if (townMix && (!isBroadRoute(s, stopRange.min) || !routeFitsRegion(String(prefs.destination || ''), s.stops, s.country, s.destination))) continue;
              s.id = s.id || `ai_${Date.now()}_${collected.length}`;
              const priced = await prepareSuggestion(withNightsSplit(s, prefs.tripDuration, scaleStops && !multiCountry), exchange, prefs, true);
              considerSuggestion(priced, 'openai');
              await new Promise((r) => setTimeout(r, 120));
            }
          } catch (e) {
            console.error('Full buffer parse failed:', e);
          }
        }

        const passingNow = collected.filter(
          (suggestion) => checkRouteAgainstRequest(suggestion, routeCheckOpts).ok
        );
        if (!stayLocalRange && ((townMix && distinctStopMixes(collected) < 3) || passingNow.length === 0)) {
          retried = true;
          try {
            const again = await openai!.chat.completions.create({
              ...plannerCallOptions('routes'),
              messages: [
                {
                  role: 'system',
                  content: `${systemPrompt}\nThe last answer missed the request, stayed in one area, or used the wrong number of stops. Return 4 routes that follow every rule. This is the only retry.`,
                },
                { role: 'user', content: userPrompt },
              ],
            });
            const text = again.choices[0]?.message?.content ?? '';
            const start = text.indexOf('[');
            const end = text.lastIndexOf(']');
            const parsed = start >= 0 ? JSON.parse(text.slice(start, end + 1)) : [];
            const seen = new Set(collected.map(suggestionIdentity));
            for (const raw of Array.isArray(parsed) ? parsed : []) {
              const s = labelSuggestion(skeletonRoute(raw), regionName);
              if (!s?.destination || !s?.city) continue;
              if (townMix && (!isBroadRoute(s, stopRange.min) || !routeFitsRegion(String(prefs.destination || ''), s.stops, s.country, s.destination))) continue;
              const key = suggestionIdentity(s);
              if (seen.has(key)) continue;
              seen.add(key);
              s.id = s.id || `ai_retry_${collected.length}`;
              const priced = await prepareSuggestion(withNightsSplit(s, prefs.tripDuration, scaleStops && !multiCountry), exchange, prefs, true);
              considerSuggestion(priced, 'openai');
            }
          } catch (retryErr) {
            console.error('Broad suggestion retry failed:', retryErr);
          }
        }

        if (townMix && distinctStopMixes(collected) < 3) {
          const seen = new Set(collected.map(suggestionIdentity));
          for (const route of fillRoutesForPlace(String(prefs.destination || ''), prefs.tripDuration)) {
            if (distinctStopMixes(collected) >= 3) break;
            const s = labelSuggestion({
              ...route,
              fitScore: 0,
              hideFitScore: true,
              description: `One way to spend the trip: ${route.stops.join(' and ')}.`,
              whyItFits: 'A different mix of towns in the place you chose.',
              highlights: route.stops.slice(0, 3),
              crowdLevel: 'Medium',
              seasonality: '',
              estimatedTotal: prefs.budgetAmount || 3000,
              hotelBand: { min: 80, max: 180, style: 'Mid-range', area: route.city },
              itineraryTeaser: route.stops.map((stop, index) => `Day ${index + 1}: ${stop}`),
            }, regionName);
            const key = suggestionIdentity(s);
            if (seen.has(key)) continue;
            seen.add(key);
            s.id = `fill_${collected.length}`;
            const priced = await prepareSuggestion(withNightsSplit(s, prefs.tripDuration, scaleStops && !multiCountry), exchange, prefs, true);
            considerSuggestion(priced, 'fallback');
          }
        }

        if (!townMix && !stayLocalRange && collected.length > 0) {
          const distinct = dedupeNearDuplicateSuggestions(collected, cityName);
          collected.splice(0, collected.length, ...distinct);
        }

        const passing = collected.filter(
          (suggestion) => checkRouteAgainstRequest(suggestion, routeCheckOpts).ok
        );
        const ranked = [...collected].sort((a, b) => {
          const aCheck = checkRouteAgainstRequest(a, routeCheckOpts);
          const bCheck = checkRouteAgainstRequest(b, routeCheckOpts);
          if (aCheck.ok !== bCheck.ok) return aCheck.ok ? -1 : 1;
          return aCheck.notes.length - bCheck.notes.length || (b.fitScore ?? 0) - (a.fitScore ?? 0);
        });
        if (townMix && ranked.length >= 3) {
          collected.splice(0, collected.length, ...ranked.slice(0, 4));
          if (!passing.length) {
            enqueue({
              type: 'refine',
              message: "Tell us more about what you want and we'll refine this.",
            });
          }
          for (const suggestion of collected) {
            const source = suggestion.id?.startsWith?.('fill_') ? 'fallback' : 'openai';
            const alreadySent = sent.has(suggestionIdentity(suggestion));
            emitSuggestion(suggestion, source);
            if (!alreadySent) startDetailFill(suggestion, source);
          }
        } else if (passing.length) {
          collected.splice(0, collected.length, ...passing.slice(0, 4));
          for (const suggestion of collected) {
            const source = suggestion.id?.startsWith?.('fill_') ? 'fallback' : 'openai';
            const alreadySent = sent.has(suggestionIdentity(suggestion));
            emitSuggestion(suggestion, source);
            if (!alreadySent) startDetailFill(suggestion, source);
          }
        } else if (collected.length && !multiCountry) {
          collected.splice(0, collected.length, ...ranked.slice(0, 4));
          enqueue({
            type: 'refine',
            message: "Tell us more about what you want and we'll refine this.",
          });
          for (const suggestion of collected) {
            const source = suggestion.id?.startsWith?.('fill_') ? 'fallback' : 'openai';
            emitSuggestion(suggestion, source);
            startDetailFill(suggestion, source);
          }
        } else if (multiCountry && collected.length) {
          enqueue({
            type: 'error',
            message: 'Could not find a route that covers every country. Try again.',
          });
        }

        if (!retried && !townMix && !stayLocalRange && hasChosenDestination && collected.length < 2) {
          try {
            const again = await openai!.chat.completions.create({
              ...plannerCallOptions('routes'),
              messages: [
                {
                  role: 'system',
                  content: `${systemPrompt}\nThe last titles were the same trip renamed. Return different options: a neighbourhood base, or the city plus a nearby day trip. Fewer cards is better than repeats.`,
                },
                { role: 'user', content: userPrompt },
              ],
            });
            const text = again.choices[0]?.message?.content ?? '';
            const start = text.indexOf('[');
            const end = text.lastIndexOf(']');
            const parsed = start >= 0 ? JSON.parse(text.slice(start, end + 1)) : [];
            for (const raw of Array.isArray(parsed) ? parsed : []) {
              const s = labelSuggestion(skeletonRoute(raw), '');
              if (!s?.destination || !s?.city) continue;
              s.id = s.id || `ai_city_${collected.length}`;
              const priced = await prepareSuggestion(s, exchange, prefs);
              considerSuggestion(priced, 'openai');
            }
            const distinct = dedupeNearDuplicateSuggestions(collected, cityName);
            collected.splice(0, collected.length, ...distinct);
          } catch (retryErr) {
            console.error('City suggestion retry failed:', retryErr);
          }
        }

        if (detailJobs.length) await Promise.all(detailJobs);

        if (collected.length > 0 && (!townMix || distinctStopMixes(collected) >= 3)) {
          suggestionCache.set(cacheKey, collected);
          await writePersistedSuggestions(cacheKey, {
            suggestions: collected,
            compareSummary: compareSummary ?? null,
          });
        } else if (collected.length === 0 && !stayLocalRange) {
          for (const s of getDefaultSuggestions()) {
            const priced = await prepareSuggestion(s, exchange, prefs);
            enqueue({ type: 'suggestion', data: priced, source: 'fallback' });
            await new Promise((r) => setTimeout(r, 100));
          }
        } else if (collected.length === 0) {
          enqueue({ type: 'error', message: 'Could not find stay-local ideas. Try again.' });
        }

        enqueue({ type: 'done', count: collected.length });
      } catch (err: any) {
        console.error('Streaming AI error:', err?.message);
        if (stayLocalRange) {
          enqueue({ type: 'error', message: 'Could not find stay-local ideas. Try again.' });
          enqueue({ type: 'done', count: collected.length, fallback: true });
          controller.close();
          return;
        }
        for (const s of getDefaultSuggestions()) {
          const priced = await prepareSuggestion(s, exchange, prefs);
          enqueue({ type: 'suggestion', data: priced, source: 'fallback' });
          await new Promise((r) => setTimeout(r, 100));
        }
        enqueue({ type: 'done', count: 4, fallback: true });
      }

      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'application/x-ndjson',
      'Cache-Control': 'no-cache',
      'X-Accel-Buffering': 'no',
    },
  });
}
