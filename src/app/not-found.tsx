import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col items-center bg-cream px-6 py-16 text-center">
      <h1 className="wn-h1">We moved that page</h1>
      <p className="mb-6 mt-3 text-body">Try one of these:</p>
      <div className="flex flex-wrap justify-center gap-3">
        <Link className="wn-btn-outline min-h-[44px]" href="/plan-trip">Plan Trip</Link>
        <Link className="wn-btn-outline min-h-[44px]" href="/walking-tour">Walking Tours</Link>
        <Link className="wn-btn-outline min-h-[44px]" href="/budget">Budget</Link>
      </div>
    </main>
  );
}
