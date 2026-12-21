import type { Metadata } from 'next';
import Link from 'next/link';
import { sampleItineraries } from '@/content/sample-itineraries';

export const metadata: Metadata = {
  title: 'Sample itineraries',
  description: 'Real routes you can open in Where Next and change: Indonesia, Oaxaca, Thailand, New York, and two Europe trips by train.',
  alternates: { canonical: '/itineraries' },
};

export default function ItinerariesPage() {
  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <p className="wn-kicker">Sample routes</p>
      <h1 className="wn-h1 mt-2">Itineraries you can start from</h1>
      <p className="mt-3 max-w-2xl text-body">
        {sampleItineraries.length} routes with the nights already set. Open one, then change anything you like in Where Next.
      </p>
      <ul className="mt-8 grid list-none gap-4 p-0 sm:grid-cols-2">
        {sampleItineraries.map((trip) => (
          <li key={trip.slug}>
            <Link href={`/itineraries/${trip.slug}`} className="wn-card block h-full no-underline">
              <p className="wn-kicker">{trip.kicker}</p>
              <h2 className="mt-2 font-serif text-xl font-medium text-ink">{trip.title}</h2>
              <p className="mt-2 text-sm text-muted">{trip.totalNights} nights</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {trip.bestFor.map((tag) => (
                  <span key={tag} className="wn-chip">{tag}</span>
                ))}
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
