export const metadata = {
  title: "About Us | Where Next",
  description: "Learn about Where Next and our mission to revolutionize travel planning with AI."
};

export default function AboutPage() {
  return (
    <main className="mx-auto min-h-screen max-w-2xl bg-cream px-6 py-12">
      <h1 className="wn-h1">About Where Next</h1>
      <p className="mt-3 text-sm text-muted">We&apos;re building an AI-first travel planner.</p>
      <div className="mt-6 space-y-4 text-body">
        <p>
          Where Next is an AI-powered travel planner for building itineraries, tracking budgets,
          and linking out to trusted booking partners. We help you plan — partners handle the booking.
        </p>
        <p>
          Built solo and pre-launch in 2024, focused on honest affiliate-first travel planning
          without overpromising features that aren&apos;t live yet.
        </p>
      </div>
      <a href="/plan-trip" className="wn-btn mt-8 min-h-[44px]">Plan a trip</a>
    </main>
  );
}
