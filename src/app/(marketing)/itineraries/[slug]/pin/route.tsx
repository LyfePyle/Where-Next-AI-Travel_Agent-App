import { ImageResponse } from 'next/og';
import { itineraryBySlug } from '@/content/sample-itineraries';

export const runtime = 'edge';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const trip = itineraryBySlug(slug);
  if (!trip) return new Response('Not found', { status: 404 });

  const route = trip.stops.map((stop) => stop.name).join(' → ');

  return new ImageResponse(
    (
      <div
        style={{
          width: '1000px',
          height: '1500px',
          background: '#F5F0E8',
          color: '#1C1917',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '72px',
        }}
      >
        <div style={{ display: 'flex', fontSize: 28, letterSpacing: 3 }}>WHERE NEXT</div>
        <div style={{ display: 'flex', flexDirection: 'column', width: '856px' }}>
          <div style={{ display: 'flex', fontSize: 56, lineHeight: 1.08, fontWeight: 600, width: '856px' }}>
            {trip.title}
          </div>
          <div style={{ display: 'flex', fontSize: 30, lineHeight: 1.35, marginTop: 28, width: '856px' }}>
            {route}
          </div>
          <div style={{ display: 'flex', fontSize: 30, marginTop: 24 }}>{trip.totalNights} nights</div>
        </div>
        <div style={{ display: 'flex', fontSize: 28 }}>wherenextai.com</div>
      </div>
    ),
    { width: 1000, height: 1500 }
  );
}
