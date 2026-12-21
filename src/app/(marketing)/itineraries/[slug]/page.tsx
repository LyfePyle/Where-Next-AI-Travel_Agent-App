import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import ItineraryRouteMap from '@/components/itineraries/ItineraryRouteMap';
import PlanThisTripButton from '@/components/itineraries/PlanThisTripButton';
import { itineraryBySlug, sampleItineraries } from '@/content/sample-itineraries';
import { planTripHrefForItinerary } from '@/lib/sample-itinerary-link';

type Params = { slug: string };

export function generateStaticParams(): Params[] {
  return sampleItineraries.map((trip) => ({ slug: trip.slug }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug } = await params;
  const trip = itineraryBySlug(slug);
  if (!trip) return {};
  const image = `/itineraries/${trip.slug}/pin`;
  return {
    title: { absolute: trip.seoTitle },
    description: trip.metaDescription,
    alternates: { canonical: `/itineraries/${trip.slug}` },
    openGraph: {
      type: 'article',
      siteName: 'Where Next',
      title: trip.seoTitle,
      description: trip.metaDescription,
      url: `/itineraries/${trip.slug}`,
      images: [{ url: image, width: 1000, height: 1500, alt: trip.title }],
    },
    twitter: {
      card: 'summary_large_image',
      title: trip.seoTitle,
      description: trip.metaDescription,
      images: [image],
    },
  };
}

export default async function ItineraryPage({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const trip = itineraryBySlug(slug);
  if (!trip) notFound();
  const href = planTripHrefForItinerary(trip);
  const destination = trip.stops.map((stop) => stop.name).join(' → ');
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'TouristTrip',
    name: trip.title,
    description: trip.metaDescription,
    touristType: trip.bestFor,
    itinerary: {
      '@type': 'ItemList',
      numberOfItems: trip.stops.length,
      itemListElement: trip.stops.map((stop, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: stop.name,
        item: {
          '@type': 'City',
          name: stop.name,
          address: { '@type': 'PostalAddress', addressCountry: stop.country },
        },
      })),
    },
  };

  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <p className="wn-kicker">{trip.kicker}</p>
      {trip.isOwnTrip && (
        <p className="mt-3 inline-block rounded-full bg-ink px-3 py-1 text-sm text-white">We did this route</p>
      )}
      <h1 className="wn-h1 mt-3">{trip.title}</h1>
      <p className="mt-4 text-body">{trip.intro}</p>
      <div className="mt-6">
        <PlanThisTripButton href={href} slug={trip.slug} destination={destination} />
      </div>

      <dl className="mt-8 grid gap-4 sm:grid-cols-2">
        <Fact label="Nights" value={`${trip.totalNights} nights`} />
        <Fact label="Best time" value={trip.bestTime} />
        <Fact label="Best for" value={trip.bestFor.join(', ')} />
        <Fact label="Getting around" value={trip.gettingAround} />
      </dl>

      <section className="mt-10">
        <h2 className="font-serif text-2xl font-medium">The route</h2>
        <p className="mt-2 text-sm text-muted">{destination}</p>
        <div className="mt-4 overflow-hidden rounded-xl border border-line">
          <ItineraryRouteMap stops={trip.stops} />
        </div>
      </section>

      <section className="mt-10">
        <h2 className="font-serif text-2xl font-medium">Stops</h2>
        <ol className="mt-4 list-none space-y-4 p-0">
          {trip.stops.map((stop, index) => (
            <li key={stop.name} className="wn-card">
              <p className="wn-kicker">Stop {index + 1} · {stop.nights} {stop.nights === 1 ? 'night' : 'nights'}</p>
              <h3 className="mt-1 font-serif text-xl font-medium">{stop.name}, {stop.country}</h3>
              <p className="mt-2 text-body">{stop.summary}</p>
              <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-body">
                {stop.highlights.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
              <p className="mt-3 text-sm text-ink"><span className="font-semibold">Tip. </span>{stop.tip}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-10">
        <h2 className="font-serif text-2xl font-medium">Day by day</h2>
        <ol className="mt-4 list-none space-y-3 p-0">
          {trip.dayByDay.map((day) => (
            <li key={day.days} className="border-t border-line pt-3">
              <p className="text-sm text-muted">{day.days}</p>
              <h3 className="font-serif text-lg font-medium">{day.title}</h3>
              <p className="text-body">{day.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <div className="mt-10">
        <PlanThisTripButton href={href} slug={trip.slug} destination={destination} />
      </div>
    </main>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line bg-white p-4">
      <dt className="wn-kicker">{label}</dt>
      <dd className="mt-1 text-sm text-ink">{value}</dd>
    </div>
  );
}
