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
import { applyStayTierToSuggestions, planningBudgetUsd } from '@/lib/budget-fit';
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
import { splitNightsAcrossStops, stopCountRange, trimStopsForNights } from '@/lib/trip-stop-scale';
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

function withNightsSplit(suggestion: any, nights: number): any {
  const rawStops = Array.isArray(suggestion?.stops) ? suggestion.stops.map((stop: unknown) => String(stop || '').trim()).filter(Boolean) : [];
  if (rawStops.length < 2) return suggestion;
  const stops = trimStopsForNights(rawStops, nights, suggestion.city);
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
  prefs: ReturnType<typeof normalizePrefs>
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
    : suggestion;
  const enriched = await enrichWeather(shaped, prefs.startDate || undefined);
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
        for (const s of cachedSuggestions as any[]) {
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
  const isMulti = !stayLocalRange && (prefs.tripType === 'multi-city' || prefs.tripType === 'multi-country');
  const townMix = !stayLocalRange && needsTownMixes(prefs.destination);
  const scaleStops = !stayLocalRange && isBroadDestination(prefs.destination);
  const stopRange = stopCountRange(prefs.tripDuration);
  const regionName = townMix ? broadPlaceName(String(prefs.destination || '')) : '';
  const cityName = !townMix && prefs.destination ? broadPlaceName(String(prefs.destination)) : '';
  const numStopsRaw = (isMulti && prefs.numberOfStops)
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
TRIP TYPE: ${prefs.tripType === 'multi-country' ? 'Multi-country/region' : 'Multi-city (one country)'}. User wants ${stopsLabel}.
- Each suggestion = ONE complete itinerary (${stopsInstruction}).
- destination = short title, e.g. "Paris, Lyon & Nice" or "London, Paris & Amsterdam"
- city = first or main city; country = main country or region name for multi-country
- Include a "stops" array: ordered list of city names, e.g. ["Paris", "Lyon", "Nice"]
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
- One option can stay in a neighbourhood base such as Le Marais, Montmartre, or Saint-Germain.
- Other options add a real day-trip or overnight, such as Versailles, Giverny, or the Loire Valley.
- destination title must name that difference, e.g. "Paris and Versailles" or "Montmartre base".
- Do not return "Cultural Paris Escape" and "Parisian Cultural Journey" as two cards.
- Return fewer than 4 cards if there are not four real differences.`
    : '';

  const broadInstruction = scaleStops
    ? `
The chosen place is a region, island, or country, not a single city.
Return 4 different ways to do this trip inside it. Each option is a different mix of towns.
- Trip length is ${prefs.tripDuration} nights. Use ${stopRange.min === stopRange.max ? `${stopRange.min}` : `${stopRange.min}-${stopRange.max}`} stops.
- stops: ${stopRange.min === stopRange.max ? `${stopRange.min}` : `${stopRange.min} to ${stopRange.max}`} English town names, different on every option
- Stay inside ${regionName || prefs.destination}. Do not add towns from another region or country unless the title says so, e.g. "Swiss & French Alps".
- destination: a short English title of that route, e.g. "Ubud, Amed, Nusa Lembongan and Canggu"
- city: the first town, in English. Never "Pulau Bali" or the region name alone.
- country: the country in English
- stopNights: nights in each stop, adding up to ${prefs.tripDuration}. Give culture bases and islands 5-6 nights, short beach towns 3-4 nights, and every stop at least 2 nights.
- stopPreviews: one object per stop, with destination (the town name), description (max 100 chars, unique to that town), highlights (3 items specific to that town), and hotelBand {min,max,style,area}. Do not copy the route description or the same highlights onto every town.`
    : '';

  const flightSystemPrompt = `You are an expert travel planner. Output ${scaleStops || isMulti ? 'exactly 4' : '2 to 4'} ${hasChosenDestination ? 'trip itinerary options' : 'travel destination suggestions'} as a JSON array.
CRITICAL RULES:
1. estimatedTotal = TOTAL trip cost for ALL ${totalTravelers} travelers combined
2. flightBand = round-trip airfare for ALL ${totalTravelers} travelers combined, matching a search for that party
3. hotelBand = per night costs for the room
4. fitScore: 80-95 based on preference match
5. crowdLevel: exactly "Low", "Medium", or "High"
6. description: max 140 chars, 1 sentence
7. whyItFits: max 180 chars, 1 sentence
8. highlights: 3-4 items, max 3 words each
9. itineraryTeaser: 2-3 short day previews, e.g. "Day 1: Old Town walk" — max 55 chars each
10. weather: provide placeholder only — real weather is fetched server-side
${prefs.maxFlightTime ? `10. Prefer destinations within ${prefs.maxFlightTime} hours flight time from ${prefs.from}` : ''}
${multiInstruction}
${destinationInstruction}
${cityInstruction}
${broadInstruction}

Output ONLY a raw JSON array of ${scaleStops || isMulti ? '4' : '2 to 4'} objects — no wrapper, no markdown, no explanation.
Each object must have: id, destination, country, city, fitScore, description, weather{temp,condition,icon}, crowdLevel, seasonality, estimatedTotal, flightBand{min,max}, hotelBand{min,max,style,area}, highlights, whyItFits, itineraryTeaser (array of 2-3 day-preview strings)${isMulti || scaleStops ? ', stops (array of English town names), stopNights (array of nights per stop), stopPreviews (one unique preview per stop)' : ''}`;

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
    prefs.additionalDetails ? `Special requests: ${prefs.additionalDetails}` : '',
  ].filter(Boolean).join('\n');

  const encoder = new TextEncoder();
  const collected: any[] = [];

  const stream = new ReadableStream({
    async start(controller) {
      const enqueue = (obj: object) =>
        controller.enqueue(encoder.encode(JSON.stringify(obj) + '\n'));

      try {
        const compareSummary = await maybeEnqueueCompare(prefs, enqueue);

        const aiStream = await openai!.chat.completions.create({
          model: 'gpt-4o-mini',
          temperature: skipCache ? 0.85 : 0.7,
          max_tokens: stayLocalRange ? 3200 : scaleStops ? 4500 : 2200,
          stream: true,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        });

        let buffer = '';
        for await (const chunk of aiStream) {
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
              const s = labelSuggestion(JSON.parse(objStr), regionName);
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
                const priced = await prepareSuggestion(withNightsSplit(s, prefs.tripDuration), exchange, prefs);
                collected.push(priced);
                enqueue({ type: 'suggestion', data: priced, source: 'openai' });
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
              const s = labelSuggestion(raw, regionName);
              if (stayLocalRange && collected.length >= stayLocalCap) break;
              if (townMix && (!isBroadRoute(s, stopRange.min) || !routeFitsRegion(String(prefs.destination || ''), s.stops, s.country, s.destination))) continue;
              s.id = s.id || `ai_${Date.now()}_${collected.length}`;
              const priced = await prepareSuggestion(withNightsSplit(s, prefs.tripDuration), exchange, prefs);
              collected.push(priced);
              enqueue({ type: 'suggestion', data: priced, source: 'openai' });
              await new Promise((r) => setTimeout(r, 120));
            }
          } catch (e) {
            console.error('Full buffer parse failed:', e);
          }
        }

        if (townMix && distinctStopMixes(collected) < 3) {
          try {
            const again = await openai!.chat.completions.create({
              model: 'gpt-4o-mini',
              temperature: 0.4,
              max_tokens: 2200,
              messages: [
                {
                  role: 'system',
                  content: `${systemPrompt}\nThe last answer was only one place. Return 4 routes with different English town names in stops.`,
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
              const s = labelSuggestion(raw, regionName);
              if (!s?.destination || !s?.city || !isBroadRoute(s, stopRange.min)) continue;
              if (!routeFitsRegion(String(prefs.destination || ''), s.stops, s.country, s.destination)) continue;
              const key = suggestionIdentity(s);
              if (seen.has(key)) continue;
              seen.add(key);
              s.id = s.id || `ai_retry_${collected.length}`;
              const priced = await prepareSuggestion(withNightsSplit(s, prefs.tripDuration), exchange, prefs);
              collected.push(priced);
              enqueue({ type: 'suggestion', data: priced, source: 'openai' });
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
              fitScore: 82,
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
            const priced = await prepareSuggestion(withNightsSplit(s, prefs.tripDuration), exchange, prefs);
            collected.push(priced);
            enqueue({ type: 'suggestion', data: priced, source: 'fallback' });
          }
        }

        if (!townMix && !stayLocalRange && collected.length > 0) {
          const distinct = dedupeNearDuplicateSuggestions(collected, cityName);
          collected.splice(0, collected.length, ...distinct);
        }

        if (!townMix && !stayLocalRange && hasChosenDestination && collected.length < 2) {
          try {
            const again = await openai!.chat.completions.create({
              model: 'gpt-4o-mini',
              temperature: 0.5,
              max_tokens: 2200,
              messages: [
                {
                  role: 'system',
                  content: `${systemPrompt}\nThe last titles were the same trip renamed. Return different options: a neighbourhood base, or the city plus Versailles, Giverny, or the Loire Valley. Fewer cards is better than repeats.`,
                },
                { role: 'user', content: userPrompt },
              ],
            });
            const text = again.choices[0]?.message?.content ?? '';
            const start = text.indexOf('[');
            const end = text.lastIndexOf(']');
            const parsed = start >= 0 ? JSON.parse(text.slice(start, end + 1)) : [];
            for (const raw of Array.isArray(parsed) ? parsed : []) {
              const s = labelSuggestion(raw, '');
              if (!s?.destination || !s?.city) continue;
              s.id = s.id || `ai_city_${collected.length}`;
              const priced = await prepareSuggestion(s, exchange, prefs);
              collected.push(priced);
              enqueue({ type: 'suggestion', data: priced, source: 'openai' });
            }
            const distinct = dedupeNearDuplicateSuggestions(collected, cityName);
            collected.splice(0, collected.length, ...distinct);
          } catch (retryErr) {
            console.error('City suggestion retry failed:', retryErr);
          }
        }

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
