import { CONTACT_EMAIL } from '@/lib/contact';

export const metadata = {
  title: 'Contact | Where Next',
  description: 'Email Where Next.',
};

export default function ContactPage() {
  return (
    <main className="mx-auto min-h-screen max-w-2xl bg-cream px-6 py-12">
      <h1 className="wn-h1">Contact</h1>
      <p className="mt-6 text-body leading-relaxed">
        Email{' '}
        <a href={`mailto:${CONTACT_EMAIL}`} className="font-medium text-ink underline">
          {CONTACT_EMAIL}
        </a>
        .
      </p>
    </main>
  );
}
