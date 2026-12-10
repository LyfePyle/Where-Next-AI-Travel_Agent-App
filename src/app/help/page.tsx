export const metadata = {
  title: "Help Center | Where Next",
  description: "Get help and support for Where Next travel planning platform."
};

export default function HelpPage() {
  return (
    <main className="mx-auto min-h-screen max-w-2xl bg-cream px-6 py-12">
      <h1 className="wn-h1">Help Center</h1>
      <p className="mt-3 text-sm text-muted">Get help and support for Where Next.</p>
      <div className="mt-6 space-y-4 text-body">
        <p>
          Need help getting started? Check out our frequently asked questions
          and step-by-step guides to make the most of Where Next.
        </p>
        <p>
          Can&apos;t find what you&apos;re looking for? Our support team is here to help.
        </p>
      </div>
      <a href="/support" className="wn-btn mt-8 min-h-[44px]">Visit support</a>
    </main>
  );
}
