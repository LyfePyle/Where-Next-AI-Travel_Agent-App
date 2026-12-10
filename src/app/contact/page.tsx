export const metadata = {
  title: "Contact Us | Where Next",
  description: "Get in touch with the Where Next team."
};

export default function ContactPage() {
  return (
    <main className="mx-auto min-h-screen max-w-2xl bg-cream px-6 py-12">
      <h1 className="wn-h1">Contact Us</h1>
      <p className="mt-3 text-sm text-muted">Get in touch with the Where Next team.</p>
      <div className="mt-6 space-y-4 text-body">
        <p>
          Have questions, feedback, or suggestions? We&apos;d love to hear from you.
          Send us a message and we&apos;ll get back to you as soon as possible.
        </p>
        <p>
          For support issues, please visit our help center first for faster assistance.
        </p>
      </div>
      <a href="/support/contact" className="wn-btn mt-8 min-h-[44px]">Send message</a>
    </main>
  );
}
