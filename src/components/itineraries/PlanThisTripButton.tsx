'use client';

export default function PlanThisTripButton({
  href,
  slug,
  destination,
}: {
  href: string;
  slug: string;
  destination: string;
}) {
  async function go() {
    try {
      await fetch('/api/affiliate/clicks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive: true,
        body: JSON.stringify({
          itemType: 'tour',
          partner: 'where-next',
          url: href,
          page: `itinerary:${slug}`,
          destination,
          tripType: 'sample',
        }),
      });
    } catch {
      /* The planner still opens if the click log is down. */
    }
    window.location.assign(href);
  }

  return (
    <button type="button" onClick={go} className="wn-btn min-h-[44px]">
      Plan this trip in Where Next
    </button>
  );
}
