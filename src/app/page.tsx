'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CONTACT_EMAIL } from '@/lib/contact';
import SafeMarkdown from '@/components/SafeMarkdown';
import { 
  Plane, 
  DollarSign, 
  MapPin, 
  Calendar,
  Star,
  ArrowRight,
  CheckCircle,
  Globe,
  Compass,
  TrendingUp,
  BarChart3,
  MessageCircle,
  CreditCard,
  Heart,
} from 'lucide-react';
import { useApp } from '@/contexts/AppContext';
import TravelImageCarousel from '@/components/marketing/TravelImageCarousel';
import PrivacyChoices from '@/components/PrivacyChoices';
import {
  buildPlanTripHrefFromHints,
  guessHomeTripHints,
  guessStylePaceFromText,
} from '@/lib/home-trip-hints';

function extractItineraryDays(aiText: string, maxRows = 5): { label: string; detail: string }[] {
  const rows: { label: string; detail: string }[] = [];
  const re = /(?:^|\n)\s*Day\s*(\d+)\s*[:.\-–—]\s*([^\n]+)/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(aiText)) !== null && rows.length < maxRows) {
    const n = m[1];
    const detail = m[2].trim();
    if (detail.length < 3) continue;
    rows.push({ label: `Day ${n}`, detail });
  }
  return rows;
}

export default function NewHomePage() {
  const router = useRouter();
  const { user, isInitialized } = useApp();
  const [isLoading, setIsLoading] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [aiResponse, setAiResponse] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [weatherData, setWeatherData] = useState<any>(null);
  const [currencyData, setCurrencyData] = useState<any>(null);
  const [currentWeatherCity, setCurrentWeatherCity] = useState(0);
  const [currentCurrencyPair, setCurrentCurrencyPair] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveConflictId, setSaveConflictId] = useState<string | null>(null);

  const planHints = useMemo(() => {
    const hints = guessHomeTripHints(prompt, aiResponse || '');
    const { style, pace } = guessStylePaceFromText(`${prompt}\n${aiResponse || ''}`);
    return {
      ...hints,
      tripLength: hints.tripLengthLabel,
      budgetNum: hints.budgetAmount,
      budgetLabel: `$${(hints.budgetAmount * 0.85).toLocaleString()}–$${(hints.budgetAmount * 1.15).toLocaleString()}`,
      style,
      pace,
      itineraryRows: aiResponse ? extractItineraryDays(aiResponse) : [],
    };
  }, [prompt, aiResponse]);

  const routeStops = useMemo(() => {
    const d = planHints.destination;
    if (!d || d === 'Your trip') {
      return ['Start', 'Highlights', 'Neighborhoods', 'Finish'];
    }
    return [`Arrive ${d}`, `${d} core`, `Local gems`, `Wrap up`];
  }, [planHints.destination]);

  const weatherCities = [
    { city: 'Paris', country: 'France' },
    { city: 'Tokyo', country: 'Japan' },
    { city: 'New York', country: 'USA' },
    { city: 'London', country: 'UK' },
    { city: 'Sydney', country: 'Australia' },
    { city: 'Dubai', country: 'UAE' },
  ];

  const currencyPairs = [
    { from: 'USD', to: 'EUR', amount: 100 },
    { from: 'USD', to: 'GBP', amount: 100 },
    { from: 'USD', to: 'JPY', amount: 100 },
    { from: 'EUR', to: 'USD', amount: 100 },
    { from: 'CAD', to: 'USD', amount: 100 },
    { from: 'AUD', to: 'USD', amount: 100 },
  ];

  const testWeatherAPI = async (cityData = weatherCities[currentWeatherCity]) => {
    try {
      const weatherResponse = await fetch(
        `/api/utils/weather?city=${encodeURIComponent(cityData.city)}&country=${encodeURIComponent(cityData.country)}`
      );
      if (!weatherResponse.ok) return;
      const weather = await weatherResponse.json();
      setWeatherData({ ...weather.data, city: cityData.city, country: cityData.country });
    } catch {
      // Non-fatal — home page works without live weather
    }
  };

  const testCurrencyAPI = async (pairData = currencyPairs[currentCurrencyPair]) => {
    try {
      const currencyResponse = await fetch('/api/utils/currency', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(pairData)
      });
      if (currencyResponse.ok) {
        const currency = await currencyResponse.json();
        setCurrencyData({ ...currency.data, ...pairData });
      }
    } catch (error) {
      console.error('Currency API error:', error);
    }
  };

  const testAPIs = async () => {
    setIsLoading(true);
    
    try {
      await testWeatherAPI();
      await testCurrencyAPI();
    } catch (error) {
      console.error('API test error:', error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    testAPIs();

    const currencyInterval = setInterval(() => {
      setCurrentCurrencyPair(prev => {
        const newIndex = (prev + 1) % currencyPairs.length;
        testCurrencyAPI(currencyPairs[newIndex]);
        return newIndex;
      });
    }, 6000);

    return () => {
      clearInterval(currencyInterval);
    };
  }, []);

  const handlePromptSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed) {
      return;
    }

    setAiError(null);
    setAiResponse(null);
    setSaveError(null);
    setIsGenerating(true);

    try {
      const response = await fetch('/api/ai/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: trimmed }),
      });

      const payload = await response.json();

      if (!response.ok || !payload?.ok) {
        throw new Error('plan-failed');
      }

      setAiResponse(payload.data?.response || 'No response received.');
    } catch {
      setAiError('Something went wrong planning that trip. Please try again.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleOpenRouteMap = () => {
    const hints = guessHomeTripHints(prompt, aiResponse || '');
    router.push(
      buildPlanTripHrefFromHints(hints, {
        additionalDetails: prompt.trim() || undefined,
      })
    );
  };

  async function handleSaveTrip() {
    if (!aiResponse || !prompt.trim()) return;

    setSaving(true);
    setSaveError(null);
    setSaveConflictId(null);

    try {
      const destMatch =
        prompt.match(/\bto\s+([A-Z][a-zA-Z\s,]+?)(?:\s+for|\s+under|\s+in|\s*$)/i) ??
        prompt.match(/([A-Z][a-zA-Z\s]+)/);
      const destination = destMatch?.[1]?.trim() ?? prompt.slice(0, 60);

      const budgetMatch = prompt.match(/\$\s*([\d,]+)/);
      const estimatedCost = budgetMatch
        ? parseInt(budgetMatch[1].replace(/,/g, ''), 10)
        : 2000;

      const res = await fetch('/api/trips/saved', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          destination,
          estimatedCost,
          source: 'ai_home',
          reason: aiResponse.slice(0, 500),
          title: `AI trip to ${destination}`,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (res.status === 401) {
        setSaveError('Please sign in to save trips.');
        return;
      }
      if (res.status === 409) {
        setSaveConflictId(typeof data.tripId === 'string' ? data.tripId : '');
        return;
      }
      if (res.status === 429) {
        setSaveError('Free plan limit reached. Upgrade to save more trips.');
        return;
      }
      if (!res.ok) {
        setSaveError(data.error ?? 'Failed to save trip.');
        return;
      }

      const id = data.trip?.id;
      if (!id) {
        setSaveError('Saved, but no trip id returned. Try your dashboard.');
        return;
      }
      router.push(
        `/trip-details/${id}?budgetAmount=${encodeURIComponent(String(estimatedCost))}`
      );
    } catch {
      setSaveError('Something went wrong. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-cream">
      
      {/* Chat-First Hero */}
      <section className="relative overflow-x-clip bg-cream py-12 sm:py-16 md:py-24 lg:py-28">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 relative w-full min-w-0">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
            <div className="relative z-10 text-left min-w-0">
              <p className="inline-flex items-center gap-2 px-4 py-2 bg-white shadow-sm rounded-full text-sm font-semibold text-ink border border-line">
                <MessageCircle className="h-4 w-4" />
                Trip planning you can actually change
              </p>
              <h2 className="font-serif font-medium text-3xl md:text-5xl lg:text-6xl text-ink mt-5 mb-4 leading-[1.05]">
                Plan a multi-stop trip.
                <span className="block text-ink">Then just tell it what to fix.</span>
              </h2>
              <p className="text-lg md:text-xl text-body mb-8 max-w-2xl">
                Where Next helps you discover destinations, chain dates across countries, and build a day-by-day starting point — then refine everything in chat, not by starting over.
              </p>

              <form onSubmit={handlePromptSubmit} className="max-w-3xl">
                <div className="bg-white backdrop-blur border border-line rounded-2xl p-2.5 shadow-2xl space-y-3">
                  <div className="flex flex-col sm:flex-row items-stretch gap-3">
                    <div className="relative flex-1 min-w-0">
                      <input
                        value={prompt}
                        onChange={(event) => setPrompt(event.target.value)}
                        placeholder="e.g. 3 weeks in Indonesia and Thailand — temples, food, not too rushed"
                        className="wn-input"
                      />
                    </div>
                    {isGenerating ? (
                      <button
                        type="button"
                        disabled
                        className="wn-btn min-h-[44px] shrink-0 cursor-not-allowed disabled:opacity-50"
                      >
                        Planning...
                      </button>
                    ) : prompt.trim() ? (
                      <button
                        type="submit"
                        className="wn-btn min-h-[44px] inline-flex items-center justify-center shrink-0 px-6 py-3 min-h-[44px] text-base md:text-lg touch-manipulation cursor-pointer"
                      >
                        Plan my trip
                      </button>
                    ) : (
                      <Link
                        href="/plan-trip"
                        className="wn-btn min-h-[44px] inline-flex items-center justify-center shrink-0 px-6 py-3 min-h-[44px] text-base md:text-lg touch-manipulation cursor-pointer no-underline"
                      >
                        Plan my trip
                      </Link>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2 text-sm text-ink px-0.5">
                    {[
                      'I don\'t know where to go yet — help me narrow it down',
                      '6 countries in Southeast Asia, ~6 weeks, mid budget',
                      'A week in Tokyo for food, mid budget',
                      'Italy for two weeks — romantic, not rushed',
                    ].map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => setPrompt(chip)}
                        className="wn-chip min-h-[44px] text-left"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                </div>
                {!prompt.trim() && !isGenerating && (
                  <p className="mt-2 text-sm text-muted">
                    Tap a suggestion above or type in the box — then Plan my trip runs AI here, or opens the full planner.
                  </p>
                )}
                {isInitialized && (
                  <div className="mt-4 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
                    {user ? (
                      <Link
                        href="/dashboard"
                        className="wn-btn min-h-[44px] inline-flex items-center justify-center gap-2 text-sm px-5 py-2.5 shrink-0"
                      >
                        Go to My trips
                      </Link>
                    ) : (
                      <>
                        <Link
                          href="/auth/register"
                          className="wn-btn min-h-[44px] inline-flex items-center justify-center gap-2 text-sm px-5 py-2.5 shrink-0"
                        >
                          Sign up free →
                        </Link>
                        <Link
                          href="/auth/login"
                          className="text-sm font-medium text-muted hover:text-ink transition-colors py-1"
                        >
                          Already have an account? Sign in
                        </Link>
                      </>
                    )}
                  </div>
                )}
              </form>

              {(aiResponse || aiError) && (
                <div className="mt-10 max-w-5xl text-left">
                  <div className="rounded-3xl border border-line bg-white shadow-lg overflow-hidden">
                    <div className="flex flex-col lg:flex-row">
                      <div className="flex-1 p-6 lg:p-8">
                        <div className="flex items-center justify-between mb-4">
                          <div className="text-sm font-semibold text-ink">
                            {aiError ? 'We hit a snag' : 'Your AI Trip Plan'}
                          </div>
                          <div className={`text-xs px-3 py-1 rounded-full ${
                            aiError ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-700'
                          }`}>
                            {aiError ? 'Error' : 'AI Generated'}
                          </div>
                        </div>
                        {aiError ? (
                          <p className="whitespace-pre-line text-base leading-relaxed text-red-700">
                            {aiError}
                          </p>
                        ) : (
                          <SafeMarkdown text={aiResponse ?? ''} />
                        )}
                      </div>

                      <div className="lg:w-80 bg-cream border-t lg:border-t-0 lg:border-l border-line p-6">
                        <div className="text-xs font-semibold text-body mb-3">Quick Snapshot</div>
                        <div className="grid grid-cols-2 gap-3">
                          {[
                            { label: 'Trip Length', value: planHints.tripLength },
                            { label: 'Budget', value: planHints.budgetLabel },
                            { label: 'Style', value: planHints.style },
                            { label: 'Pace', value: planHints.pace }
                          ].map((item) => (
                            <div key={item.label} className="rounded-2xl bg-white border border-line p-3 shadow-sm">
                              <div className="text-[11px] text-muted">{item.label}</div>
                              <div className="text-sm font-semibold text-ink mt-1">{item.value}</div>
                            </div>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={handleOpenRouteMap}
                          className="wn-btn min-h-[44px] mt-4 w-full px-4 py-3 text-sm text-center"
                        >
                          Suggested Route Map
                        </button>
                      </div>
                    </div>

                    {!aiError && (
                      <div className="border-t border-line bg-white px-6 lg:px-8 py-6">
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                          <div className="lg:col-span-2">
                            <div className="flex items-center justify-between mb-3">
                              <div className="text-sm font-semibold text-ink">Route Overview</div>
                              <div className="text-xs text-muted">Map preview</div>
                            </div>
                            <div className="relative rounded-3xl bg-cream border border-line p-6 min-h-[220px] overflow-hidden">
                              <div className="absolute inset-0 opacity-10">
                                <div className="absolute left-8 top-10 h-24 w-24 rounded-full bg-ink"></div>
                                <div className="absolute right-10 top-16 h-32 w-32 rounded-full bg-ink"></div>
                                <div className="absolute left-1/2 bottom-8 h-20 w-20 rounded-full bg-emerald-300"></div>
                              </div>
                              <div className="relative">
                                <div className="flex items-center justify-between text-xs text-body mb-4">
                                  <span>Start</span>
                                  <span>Highlights</span>
                                  <span>Finish</span>
                                </div>
                                <div className="flex items-center gap-4">
                                  {routeStops.map((stop, index) => (
                                    <div key={`${stop}-${index}`} className="flex-1 min-w-0">
                                      <div className="h-2 rounded-full bg-ink"></div>
                                      <div className="mt-2 text-xs text-body font-medium truncate" title={stop}>
                                        {index + 1}. {stop}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                                <div className="mt-6 grid grid-cols-2 gap-3 text-xs text-body">
                                  <div className="rounded-2xl bg-white border border-line px-3 py-2">
                                    ✈️ Flights: 2 hops
                                  </div>
                                  <div className="rounded-2xl bg-white border border-line px-3 py-2">
                                    🚉 Overland: 9 legs
                                  </div>
                                  <div className="rounded-2xl bg-white border border-line px-3 py-2">
                                    🧭 Highlights: 6
                                  </div>
                                  <div className="rounded-2xl bg-white border border-line px-3 py-2">
                                    ⛰️ Adventure score: 8.7
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>

                          <div className="space-y-4">
                            <div className="rounded-3xl border border-line bg-white p-5 shadow-sm">
                              <div className="text-sm font-semibold text-ink mb-3">Budget Split</div>
                              <div className="space-y-3">
                                {[
                                  { label: 'Flights', value: 45, color: 'bg-ink' },
                                  { label: 'Stays', value: 30, color: 'bg-ink' },
                                  { label: 'Experiences', value: 15, color: 'bg-emerald-500' },
                                  { label: 'Food', value: 10, color: 'bg-amber-500' }
                                ].map((item) => (
                                  <div key={item.label}>
                                    <div className="flex items-center justify-between text-xs text-body mb-1">
                                      <span>{item.label}</span>
                                      <span>{item.value}%</span>
                                    </div>
                                    <div className="h-2 rounded-full bg-cream">
                                      <div className={`h-2 rounded-full ${item.color}`} style={{ width: `${item.value}%` }} />
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>

                            <div className="rounded-3xl border border-line bg-white p-5 shadow-sm">
                              <div className="text-sm font-semibold text-ink mb-3">Travel Energy</div>
                              <div className="flex items-end gap-3 h-28">
                                {[40, 65, 55, 80, 60].map((height, index) => (
                                  <div key={`energy-${index}`} className="flex-1">
                                    <div
                                      className="w-full rounded-2xl bg-ink"
                                      style={{ height: `${height}%` }}
                                    />
                                  </div>
                                ))}
                              </div>
                              <div className="mt-3 text-xs text-muted">Daily activity rhythm</div>
                            </div>
                          </div>
                        </div>

                        <div className="border-t border-line px-6 lg:px-8 py-5 bg-cream">
                          <div className="flex flex-col sm:flex-row flex-wrap gap-3 sm:items-center sm:justify-between">
                            <p className="text-sm text-body">
                              Like this plan? Save it to your account or start booking.
                            </p>
                            <div className="flex flex-wrap gap-2 items-center">
                              <button
                                type="button"
                                onClick={handleSaveTrip}
                                disabled={saving || !aiResponse}
                                className="wn-btn min-h-[44px] flex items-center gap-2 px-5 py-2.5 text-sm disabled:opacity-40 disabled:cursor-not-allowed"
                              >
                                {saving ? (
                                  <>
                                    <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24" aria-hidden>
                                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                                    </svg>
                                    Saving…
                                  </>
                                ) : (
                                  <>
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.75} aria-hidden>
                                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
                                    </svg>
                                    Save this trip
                                  </>
                                )}
                              </button>
                              <Link
                                href="/plan-trip"
                                className="wn-btn-outline min-h-[44px] inline-flex items-center justify-center px-4 py-2.5 text-sm"
                              >
                                Book flights
                              </Link>
                              <Link
                                href="/dashboard"
                                className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl text-sm font-semibold text-body hover:text-ink underline-offset-4 hover:underline"
                              >
                                View dashboard
                              </Link>
                            </div>
                          </div>
                          {saveError && (
                            <p className="text-sm text-red-500 mt-2">
                              {saveError}{' '}
                              {/sign in/i.test(saveError) && (
                                <Link href="/auth/login?next=/" className="font-semibold text-ink hover:underline">
                                  Sign in
                                </Link>
                              )}
                            </p>
                          )}
                          {saveConflictId !== null && (
                            <div className="mt-2 text-sm text-ink">
                              <p className="mb-2">This trip is already in your saved trips.</p>
                              <div className="flex flex-wrap gap-2">
                                {saveConflictId && (
                                  <Link href={`/my-trip/${saveConflictId}`} className="wn-btn-outline">
                                    Open saved trip
                                  </Link>
                                )}
                                <button
                                  type="button"
                                  className="wn-btn"
                                  onClick={async () => {
                                    const destMatch =
                                      prompt.match(/\bto\s+([A-Z][a-zA-Z\s,]+?)(?:\s+for|\s+under|\s+in|\s*$)/i) ??
                                      prompt.match(/([A-Z][a-zA-Z\s]+)/);
                                    const destination = destMatch?.[1]?.trim() ?? prompt.slice(0, 60);
                                    const budgetMatch = prompt.match(/\$\s*([\d,]+)/);
                                    const estimatedCost = budgetMatch
                                      ? parseInt(budgetMatch[1].replace(/,/g, ''), 10)
                                      : 2000;
                                    const retry = await fetch('/api/trips/saved', {
                                      method: 'POST',
                                      headers: { 'Content-Type': 'application/json' },
                                      credentials: 'include',
                                      body: JSON.stringify({
                                        destination,
                                        estimatedCost,
                                        source: 'ai_home',
                                        reason: (aiResponse || '').slice(0, 500),
                                        title: `AI trip to ${destination}`,
                                        saveAnyway: true,
                                      }),
                                    });
                                    const retryData = await retry.json().catch(() => ({}));
                                    if (retry.ok && retryData.trip?.id) {
                                      router.push(`/trip-details/${retryData.trip.id}`);
                                    }
                                  }}
                                >
                                  Save anyway
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Removed stats row per request */}
            </div>

            <div className="relative min-w-0">
              <div className="relative space-y-4">
                <div className="rounded-3xl border border-line bg-white p-6 shadow-2xl">
                  <div className="flex items-center justify-between mb-4">
                    <div className="text-sm font-semibold text-ink">See it change in chat</div>
                    <span className="text-xs text-ink bg-cream px-2 py-1 rounded-full">How it works</span>
                  </div>
                  <div className="space-y-3 text-sm">
                    <div className="flex justify-end">
                      <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-ink px-4 py-2.5 text-[13px] leading-snug text-white">
                        Swap Chiang Mai for Chiang Rai — same number of nights
                      </div>
                    </div>
                    <div className="flex justify-start">
                      <div className="max-w-[90%] rounded-2xl rounded-tl-sm bg-cream border border-line text-ink px-4 py-2.5 text-[13px] leading-snug">
                        Done — Chiang Rai is in. Day 2–4 blocks updated; dates still flow to Siem Reap.
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-ink px-4 py-2.5 text-[13px] leading-snug text-white">
                        Put Langkawi last
                      </div>
                    </div>
                    <div className="flex justify-start">
                      <div className="max-w-[90%] rounded-2xl rounded-tl-sm bg-cream border border-line text-ink px-4 py-2.5 text-[13px] leading-snug">
                        Moved Langkawi to the final stop. Route and nights recalculated.
                      </div>
                    </div>
                  </div>
                  <div className="mt-5 flex items-center gap-3 text-xs text-muted">
                    <MessageCircle className="h-4 w-4 text-ink" />
                    Stops • dates • day blocks — all editable
                  </div>
                </div>

                <div className="rounded-3xl border border-line bg-white p-5 shadow-lg">
                  <div className="text-xs text-muted mb-2">6-stop route</div>
                  <div className="text-sm font-semibold text-ink leading-relaxed">
                    Jakarta → Bali → Chiang Rai → Siem Reap → Phuket → Langkawi
                  </div>
                  <div className="mt-2 text-xs text-muted">Dates cascade automatically</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Flow Strip removed per request */}

      {/* Where To Go Next */}
      <section className="py-12 md:py-16 lg:py-20 bg-cream">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-8 md:mb-12">
            <div className="text-center md:text-left">
              <h2 className="font-serif font-medium text-2xl md:text-3xl lg:text-4xl text-ink mb-3">
                Need a starting point?
              </h2>
              <p className="text-lg text-body max-w-2xl">
                Pick a destination — we&apos;ll pre-fill the planner with highlights, sample days, and vibe tags. Not a finished trip, just a real head start.
              </p>
            </div>
            <Link
              href="/plan-trip"
              className="wn-btn-outline min-h-[44px]"
            >
              Start planning
              <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </div>
          <div className="pb-12">
            <TravelImageCarousel />
          </div>
        </div>
      </section>

      {/* Feature Highlights - Benefits Not Tech */}
      <section id="features" className="py-12 md:py-20 lg:py-24 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12 md:mb-16 lg:mb-20">
            <h2 className="font-serif font-medium text-2xl md:text-4xl lg:text-5xl text-ink mb-4 md:mb-6">
              Built for real trips, not PDFs
            </h2>
            <p className="text-lg md:text-xl text-body max-w-3xl mx-auto">
              Most planners give you a wall of text. Where Next gives you a trip you can work with.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 md:gap-8">
            <div className="text-center group hover:scale-[1.02] transition-all duration-300 flex flex-col">
              <div className="w-20 h-20 lg:w-24 lg:h-24 bg-cream rounded-3xl flex items-center justify-center mx-auto mb-6 lg:mb-8 group-hover:bg-cream transition-colors">
                <Compass className="h-10 w-10 lg:h-12 lg:w-12 text-ink" />
              </div>
              <h3 className="font-serif font-medium text-2xl lg:text-3xl text-ink mb-4 lg:mb-6">Discover, then narrow down</h3>
              <p className="text-base lg:text-lg text-body leading-relaxed flex-grow">
                Not sure where to go? Describe your vibe, budget, and timing — the AI suggests options and tradeoffs, instead of jumping straight to &ldquo;here&apos;s Bali.&rdquo;
              </p>
            </div>

            <div className="text-center group hover:scale-[1.02] transition-all duration-300 flex flex-col">
              <div className="w-20 h-20 lg:w-24 lg:h-24 bg-cream rounded-3xl flex items-center justify-center mx-auto mb-6 lg:mb-8 group-hover:bg-cream transition-colors">
                <Globe className="h-10 w-10 lg:h-12 lg:w-12 text-ink" />
              </div>
              <h3 className="font-serif font-medium text-2xl lg:text-3xl text-ink mb-4 lg:mb-6">Multi-country trips that flow</h3>
              <p className="text-base lg:text-lg text-body leading-relaxed flex-grow">
                Add stops across borders; nights and dates cascade automatically. No spreadsheet math when you shift one city.
              </p>
            </div>

            <div className="text-center group hover:scale-[1.02] transition-all duration-300 flex flex-col">
              <div className="w-20 h-20 lg:w-24 lg:h-24 bg-cream rounded-3xl flex items-center justify-center mx-auto mb-6 lg:mb-8 group-hover:bg-cream transition-colors">
                <Calendar className="h-10 w-10 lg:h-12 lg:w-12 text-ink" />
              </div>
              <h3 className="font-serif font-medium text-2xl lg:text-3xl text-ink mb-4 lg:mb-6">A starting point you can edit</h3>
              <p className="text-base lg:text-lg text-body leading-relaxed flex-grow">
                Day-by-day blocks (morning / afternoon / evening) you add, remove, or tweak — not a single blob of AI prose.
              </p>
            </div>

            <div className="text-center group hover:scale-[1.02] transition-all duration-300 flex flex-col">
              <div className="w-20 h-20 lg:w-24 lg:h-24 bg-cream rounded-3xl flex items-center justify-center mx-auto mb-6 lg:mb-8 group-hover:bg-cream transition-colors">
                <MessageCircle className="h-10 w-10 lg:h-12 lg:w-12 text-ink" />
              </div>
              <h3 className="font-serif font-medium text-2xl lg:text-3xl text-ink mb-4 lg:mb-6">Just tell it what to change</h3>
              <p className="text-base lg:text-lg text-body leading-relaxed flex-grow">
                &ldquo;Swap these two cities.&rdquo; &ldquo;Add fishing on day 3.&rdquo; &ldquo;Move Langkawi last.&rdquo; Chat updates the plan — you don&apos;t replan from scratch.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Founder note + tech credits */}
      <section className="py-16 bg-cream">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="font-serif font-medium text-2xl md:text-3xl text-ink mb-6">Why I built this</h2>
          <p className="text-base md:text-lg text-body leading-relaxed mb-4">
            I planned my own Indonesia trip with AI — one of the best trips I&apos;ve taken — and spent way too long copying suggestions into spreadsheets, fixing dates by hand, and re-prompting when I changed my mind.
          </p>
          <p className="text-base md:text-lg text-body leading-relaxed mb-6">
            Where Next is the tool I wished I had: honest suggestions, multi-stop dates that stay in sync, and a chat that actually edits your trip instead of generating a new essay.
          </p>
          <p className="text-sm text-muted mb-10">— Evan, solo founder · pre-launch</p>
          <p className="text-body text-sm font-medium mb-4">Built with</p>
          <div className="flex flex-wrap justify-center items-center gap-10 lg:gap-14">
            <span className="text-xl font-bold tracking-tight text-ink">OpenAI</span>
            <span className="text-xl font-bold tracking-tight text-[#3ecf8e]">Supabase</span>
          </div>
        </div>
      </section>

      <section className="py-12 lg:py-16 bg-cream">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Header with Golden Ratio spacing */}
          <div className="text-center mb-8 lg:mb-10">
            <h2 className="font-serif font-medium text-4xl lg:text-5xl xl:text-6xl text-ink mb-4 lg:mb-6">
              From plan to trip hub
            </h2>
            <p className="text-lg lg:text-xl xl:text-2xl text-body max-w-3xl lg:max-w-4xl mx-auto leading-relaxed">
              Save your route, refine it in chat, and book through partners when you&apos;re ready.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8 max-w-6xl mx-auto">
            <div className="bg-white rounded-3xl p-8 lg:p-10 text-center shadow-lg flex flex-col">
              <div className="w-20 h-20 lg:w-24 lg:h-24 bg-cream rounded-3xl flex items-center justify-center mx-auto mb-6 lg:mb-8">
                <MessageCircle className="h-10 w-10 lg:h-12 lg:w-12 text-ink" />
              </div>
              <h3 className="font-serif font-medium text-2xl lg:text-3xl text-ink mb-4 lg:mb-6">Chat that edits your trip</h3>
              <p className="text-base lg:text-lg text-body leading-relaxed mb-6 lg:mb-8 flex-grow">
                Reorder stops, change nights, add activities — in plain English, inside your saved trip.
              </p>
              <div className="flex justify-center mt-auto">
                <Link href="/auth/login?next=/dashboard" className="wn-btn min-h-[44px] inline-flex items-center justify-center w-48 h-12 px-6 py-3">
                  See Trip Hub
                  <ArrowRight className="ml-2 h-5 w-5" />
                </Link>
              </div>
            </div>

            <div className="bg-white rounded-3xl p-8 lg:p-10 text-center shadow-lg flex flex-col">
              <div className="w-20 h-20 lg:w-24 lg:h-24 bg-cream rounded-3xl flex items-center justify-center mx-auto mb-6 lg:mb-8">
                <Plane className="h-10 w-10 lg:h-12 lg:w-12 text-ink" />
              </div>
              <h3 className="font-serif font-medium text-2xl lg:text-3xl text-ink mb-4 lg:mb-6">Book when you&apos;re ready</h3>
              <p className="text-base lg:text-lg text-body leading-relaxed mb-6 lg:mb-8 flex-grow">
                We link out to Expedia, Booking.com, Viator, Klook, World Nomads, and Carla — we don&apos;t sell tickets or rooms ourselves.
              </p>
              <div className="flex justify-center mt-auto">
                <Link href="/plan-trip" className="wn-btn min-h-[44px] inline-flex items-center justify-center w-48 h-12 px-6 py-3">
                  Plan a trip
                  <ArrowRight className="ml-2 h-5 w-5" />
                </Link>
              </div>
            </div>

            <div className="bg-white rounded-3xl p-8 lg:p-10 text-center shadow-lg flex flex-col">
              <div className="w-20 h-20 lg:w-24 lg:h-24 bg-cream rounded-3xl flex items-center justify-center mx-auto mb-6 lg:mb-8">
                <DollarSign className="h-10 w-10 lg:h-12 lg:w-12 text-ink" />
              </div>
              <h3 className="font-serif font-medium text-2xl lg:text-3xl text-ink mb-4 lg:mb-6">Budget that follows the trip</h3>
              <p className="text-base lg:text-lg text-body leading-relaxed mb-6 lg:mb-8 flex-grow">
                Pre-fill from your saved route and adjust as the plan changes — no separate spreadsheet.
              </p>
              <div className="flex justify-center mt-auto">
                <Link href="/budget" className="wn-btn min-h-[44px] inline-flex items-center justify-center w-48 h-12 px-6 py-3">
                  Try budget
                  <ArrowRight className="ml-2 h-5 w-5" />
                </Link>
              </div>
            </div>

            <div className="bg-white rounded-3xl p-8 lg:p-10 text-center shadow-lg flex flex-col">
              <div className="w-20 h-20 lg:w-24 lg:h-24 bg-cream rounded-3xl flex items-center justify-center mx-auto mb-6 lg:mb-8">
                <MapPin className="h-10 w-10 lg:h-12 lg:w-12 text-ink" />
              </div>
              <h3 className="font-serif font-medium text-2xl lg:text-3xl text-ink mb-4 lg:mb-6">On-the-ground utilities</h3>
              <p className="text-base lg:text-lg text-body leading-relaxed mb-6 lg:mb-8 flex-grow">
                Weather, currency, and walking tours — tied to where you&apos;re actually going.
              </p>
              <div className="flex justify-center mt-auto">
                <Link href="/tools" className="wn-btn min-h-[44px] inline-flex items-center justify-center w-48 h-12 px-6 py-3">
                  Explore tools
                  <ArrowRight className="ml-2 h-5 w-5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="py-12 lg:py-16 bg-white">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <div className="mb-8">
            <h2 className="font-serif font-medium text-3xl lg:text-5xl text-ink mb-4">
              Ready to Start Your Journey?
            </h2>
            <p className="text-lg lg:text-xl text-body font-medium bg-cream rounded-2xl px-6 py-3 inline-block leading-relaxed">
              Save your trip, refine it in chat, book when you&apos;re ready.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
            <Link href="/dashboard" className="wn-btn-outline min-h-[44px] w-48">
              Open Dashboard
            </Link>
            <Link
              href="/plan-trip"
              className="wn-btn min-h-[44px] inline-flex items-center justify-center w-48 h-12 px-6 py-3"
            >
              Start Planning
              <ArrowRight className="ml-2 h-5 w-5" />
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-line bg-cream py-10 text-ink">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-8">
            <div className="flex items-center justify-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-lg bg-slate-900 flex items-center justify-center shrink-0">
                <svg className="w-6 h-6 text-white" width="24" height="24" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.75} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <span className="text-3xl font-bold">Where Next</span>
            </div>
            <p className="text-muted text-base leading-relaxed max-w-2xl mx-auto mb-4">
              Discover destinations, build a route, refine it in chat — then book with partners when you&apos;re ready.
            </p>
            <a href={`mailto:${CONTACT_EMAIL}`} className="inline-flex h-12 w-12 items-center justify-center rounded-full border border-line bg-white text-ink" aria-label="Email">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>
            </a>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 mb-8">
            <div className="text-center">
              <h3 className="font-serif font-medium text-lg mb-3 text-ink">Product</h3>
              <ul className="space-y-3 list-none p-0 m-0">
                <li><Link href="/plan-trip" className="text-muted hover:text-ink transition-colors text-base block">Trip Planning</Link></li>
                <li><Link href="/budget" className="text-muted hover:text-ink transition-colors text-base block">Budget Tracker</Link></li>
              </ul>
            </div>
            <div className="text-center">
              <h3 className="font-serif font-medium text-lg mb-3 text-ink">Company</h3>
              <ul className="space-y-3 list-none p-0 m-0">
                <li><Link href="/about" className="text-muted hover:text-ink transition-colors text-base block">About Us</Link></li>
              </ul>
            </div>
            <div className="text-center">
              <h3 className="font-serif font-medium text-lg mb-3 text-ink">Support</h3>
              <ul className="space-y-3 list-none p-0 m-0">
                <li><Link href="/privacy" className="text-muted hover:text-ink transition-colors text-base block">Privacy Policy</Link></li>
                <li><PrivacyChoices className="text-muted hover:text-ink transition-colors text-base" /></li>
                <li><Link href="/terms" className="text-muted hover:text-ink transition-colors text-base block">Terms of Service</Link></li>
              </ul>
            </div>
            <div className="text-center">
              <h3 className="font-serif font-medium text-lg mb-3 text-ink">Resources</h3>
              <ul className="space-y-3 list-none p-0 m-0">
                <li><Link href="/tools" className="text-muted hover:text-ink transition-colors text-base block">Travel Tools</Link></li>
                <li><Link href="/itineraries" className="text-muted hover:text-ink transition-colors text-base block">Itineraries</Link></li>
                <li><Link href="/walking-tour" className="text-muted hover:text-ink transition-colors text-base block">Walking Tours</Link></li>
                <li><Link href="/dashboard" className="text-muted hover:text-ink transition-colors text-base block">My trips</Link></li>
              </ul>
            </div>
          </div>

          <div className="border-t border-line pt-6">
            <div className="flex flex-col sm:flex-row justify-between items-center gap-3 text-muted text-sm">
              <div>&copy; {new Date().getFullYear()} Where Next. All rights reserved.</div>
              <div className="inline-flex items-center gap-1.5">
                Made with <Heart className="h-4 w-4 fill-current" aria-hidden="true" /> for travelers
              </div>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
