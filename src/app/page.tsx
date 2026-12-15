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
  CreditCard
} from 'lucide-react';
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
        router.push('/dashboard');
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
                <div className="mt-4 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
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
                </div>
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

      {/* Decorative Break */}
      <div className="h-24 bg-cream"></div>

      {/* Why Choose Where Next Section - Enhanced with Golden Ratio */}
      <section className="py-20 lg:py-32 bg-cream">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Header with Golden Ratio spacing */}
          <div className="text-center mb-16 lg:mb-24">
            <h2 className="font-serif font-medium text-4xl lg:text-5xl xl:text-6xl text-ink mb-4 lg:mb-6">
              From plan to trip hub
            </h2>
            <p className="text-lg lg:text-xl xl:text-2xl text-body max-w-3xl lg:max-w-4xl mx-auto leading-relaxed">
              Save your route, refine it in chat, and book through partners when you&apos;re ready.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8 max-w-6xl mx-auto">
            <div className="bg-white rounded-3xl p-8 lg:p-10 xl:p-12 text-center shadow-lg hover:shadow-2xl transition-all duration-300 hover:scale-[1.02] flex flex-col min-h-[420px] lg:min-h-[480px]">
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

            <div className="bg-white rounded-3xl p-8 lg:p-10 xl:p-12 text-center shadow-lg hover:shadow-2xl transition-all duration-300 hover:scale-[1.02] flex flex-col min-h-[420px] lg:min-h-[480px]">
              <div className="w-20 h-20 lg:w-24 lg:h-24 bg-cream rounded-3xl flex items-center justify-center mx-auto mb-6 lg:mb-8">
                <Plane className="h-10 w-10 lg:h-12 lg:w-12 text-ink" />
              </div>
              <h3 className="font-serif font-medium text-2xl lg:text-3xl text-ink mb-4 lg:mb-6">Book when you&apos;re ready</h3>
              <p className="text-base lg:text-lg text-body leading-relaxed mb-6 lg:mb-8 flex-grow">
                We link out to trusted booking partners like Booking.com, Expedia, GetYourGuide, and Viator — we don&apos;t sell tickets or rooms ourselves.
              </p>
              <div className="flex justify-center mt-auto">
                <Link href="/plan-trip" className="wn-btn min-h-[44px] inline-flex items-center justify-center w-48 h-12 px-6 py-3">
                  Plan a trip
                  <ArrowRight className="ml-2 h-5 w-5" />
                </Link>
              </div>
            </div>

            <div className="bg-white rounded-3xl p-8 lg:p-10 xl:p-12 text-center shadow-lg hover:shadow-2xl transition-all duration-300 hover:scale-[1.02] flex flex-col min-h-[420px] lg:min-h-[480px]">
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

            <div className="bg-white rounded-3xl p-8 lg:p-10 xl:p-12 text-center shadow-lg hover:shadow-2xl transition-all duration-300 hover:scale-[1.02] flex flex-col min-h-[420px] lg:min-h-[480px]">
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

      {/* Decorative Break */}
      <div className="h-16 bg-cream"></div>

      {/* Secondary CTAs Section - Enhanced with Golden Ratio */}
      <section className="py-20 lg:py-32 bg-cream">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          {/* Header with Golden Ratio spacing */}
          <div className="mb-16 lg:mb-24">
            <h2 className="font-serif font-medium text-4xl lg:text-5xl text-ink mb-4 lg:mb-6">
              Ready to Experience Smarter Travel?
            </h2>
            <p className="text-lg lg:text-xl text-body max-w-2xl mx-auto leading-relaxed">
              Try it on a real multi-stop route — free to plan.
            </p>
          </div>
          
          {/* Buttons with Golden Ratio gap and fixed sizes */}
          <div className="flex flex-col sm:flex-row gap-6 lg:gap-8 justify-center items-center mb-12 lg:mb-16">
            <Link 
              href="/dashboard"
              className="wn-btn min-h-[44px] inline-flex items-center justify-center w-48 h-12 px-6 py-3"
            >
              View Demo
              <ArrowRight className="ml-2 h-5 w-5" />
            </Link>
            <Link
              href="/plan-trip"
              className="wn-btn min-h-[44px] inline-flex items-center justify-center w-48 h-12 px-6 py-3"
            >
              Plan a Trip
            </Link>
          </div>

          {/* Newsletter Signup with Golden Ratio spacing */}
          <div className="bg-white rounded-3xl p-8 lg:p-10 shadow-lg hover:shadow-xl transition-all duration-300 max-w-md mx-auto">
            <h3 className="font-serif font-medium text-xl lg:text-2xl text-ink mb-4 lg:mb-6">Get AI Travel Hacks Weekly</h3>
            <p className="text-base lg:text-lg text-body mb-6 lg:mb-8 leading-relaxed">Insider tips, deals, and travel inspiration delivered to your inbox.</p>
            <div className="flex flex-col sm:flex-row gap-3 lg:gap-4">
              <input 
                type="email" 
                placeholder="Enter your email"
                className="wn-input flex-1 px-4 lg:px-5 py-3 border border-line rounded-xl focus:ring-2 focus:ring-ink focus:border-transparent transition-all"
              />
              <button type="button" className="wn-btn min-h-[44px] w-full sm:w-auto">
                Subscribe
              </button>
            </div>
          </div>
        </div>
      </section>


      {/* Decorative Break */}
      <div className="h-16 bg-yellow-100"></div>

      {/* CTA Section - Enhanced with Golden Ratio */}
      <section className="py-20 lg:py-32 bg-white">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          {/* Header with Golden Ratio spacing */}
          <div className="mb-12 lg:mb-16">
            <h2 className="font-serif font-medium text-4xl lg:text-5xl xl:text-6xl text-ink mb-4 lg:mb-6">
              Ready to Start Your Journey?
            </h2>
            <p className="text-lg lg:text-xl xl:text-2xl text-body mb-8 lg:mb-12 font-medium bg-cream rounded-2xl px-6 lg:px-8 py-3 lg:py-4 inline-block leading-relaxed">
              Save your trip, refine it in chat, book when you&apos;re ready.
            </p>
          </div>
          
          {/* Buttons with fixed sizes and Golden Ratio gap */}
          <div className="flex flex-col sm:flex-row gap-6 lg:gap-8 justify-center items-center">
            <Link 
              href="/auth/login?next=/dashboard"
              className="wn-btn-outline min-h-[44px] w-48"
            >
              Open Dashboard
            </Link>
            <Link 
              href="/auth/login?next=/dashboard"
              className="wn-btn min-h-[44px] inline-flex items-center justify-center w-48 h-12 px-6 py-3 border-white"
            >
              Start Planning
              <ArrowRight className="ml-2 h-5 w-5" />
            </Link>
          </div>
        </div>
      </section>


      {/* Decorative Break */}
      <div className="h-16 bg-pink-100"></div>

      {/* Footer */}
      <footer className="border-t border-line bg-cream py-16 text-ink">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Brand Section - Full Width Row */}
          <div className="text-center mb-16">
            <div className="flex items-center justify-center mb-8">
              <Plane className="h-12 w-12 text-ink mr-4" />
              <span className="text-4xl font-bold">Where Next</span>
            </div>
            <p className="text-muted text-xl leading-relaxed max-w-2xl mx-auto mb-8">
              Discover destinations, build a route, refine it in chat — then book with partners when you&apos;re ready.
            </p>
            <div className="flex justify-center gap-4 lg:gap-6">
              <a href={`mailto:${CONTACT_EMAIL}`} className="flex h-12 w-12 items-center justify-center rounded-full border border-line bg-white text-ink" aria-label="Email">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>
              </a>
              <a href="https://x.com/wherenextapp" target="_blank" rel="noopener noreferrer" className="flex h-12 w-12 items-center justify-center rounded-full border border-line bg-white text-ink" aria-label="X (Twitter)">
                <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.704 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" /></svg>
              </a>
              <a href="https://www.facebook.com/wherenextapp" target="_blank" rel="noopener noreferrer" className="flex h-12 w-12 items-center justify-center rounded-full border border-line bg-white text-ink" aria-label="Facebook">
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" /></svg>
              </a>
            </div>
          </div>

          {/* Links Section - 4 Columns */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-12 mb-16">
            {/* Product Links */}
            <div className="text-center">
              <h3 className="font-serif font-medium text-2xl mb-8 text-white">Product</h3>
              <ul className="space-y-4 list-none p-0 m-0">
                <li><Link href="/plan-trip" className="text-muted hover:text-ink transition-colors text-lg block">Trip Planning</Link></li>
                <li><Link href="/budget" className="text-muted hover:text-ink transition-colors text-lg block">Budget Tracker</Link></li>
              </ul>
            </div>

            {/* Company Links */}
            <div className="text-center">
              <h3 className="font-serif font-medium text-2xl mb-8 text-white">Company</h3>
              <ul className="space-y-4 list-none p-0 m-0">
                <li><Link href="/about" className="text-muted hover:text-ink transition-colors text-lg block">About Us</Link></li>
                <li><Link href="/blog" className="text-muted hover:text-ink transition-colors text-lg block">Blog</Link></li>
              </ul>
            </div>

            {/* Support Links */}
            <div className="text-center">
              <h3 className="font-serif font-medium text-2xl mb-8 text-white">Support</h3>
              <ul className="space-y-4 list-none p-0 m-0">
                <li><Link href="/help" className="text-muted hover:text-ink transition-colors text-lg block">Help Center</Link></li>
                <li><Link href="/contact" className="text-muted hover:text-ink transition-colors text-lg block">Contact Us</Link></li>
                <li><Link href="/privacy" className="text-muted hover:text-ink transition-colors text-lg block">Privacy Policy</Link></li>
                <li><PrivacyChoices className="text-muted hover:text-ink transition-colors text-lg" /></li>
                <li><Link href="/terms" className="text-muted hover:text-ink transition-colors text-lg block">Terms of Service</Link></li>
              </ul>
            </div>

            {/* Resources Links */}
            <div className="text-center">
              <h3 className="font-serif font-medium text-2xl mb-8 text-white">Resources</h3>
              <ul className="space-y-4 list-none p-0 m-0">
                <li><Link href="/tools" className="text-muted hover:text-ink transition-colors text-lg block">Travel Tools</Link></li>
                <li><Link href="/walking-tour" className="text-muted hover:text-ink transition-colors text-lg block">Walking Tours</Link></li>
                <li><Link href="/dashboard" className="text-muted hover:text-ink transition-colors text-lg block">My trips</Link></li>
              </ul>
            </div>
          </div>

          {/* Footer Bottom */}
          <div className="border-t border-line pt-8">
            <div className="flex flex-col lg:flex-row justify-between items-center space-y-4 lg:space-y-0">
              <div className="text-muted text-xl">
                &copy; {new Date().getFullYear()} Where Next. All rights reserved.
              </div>
              <div className="flex items-center space-x-8 text-muted">
                <span className="text-xl">Made with ❤️ for travelers</span>
                <div className="flex items-center space-x-3">
                  <span className="w-3 h-3 bg-green-500 rounded-full animate-pulse"></span>
                  <span className="text-lg">All systems operational</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
