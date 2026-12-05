import type { ReactNode } from 'react';
import Link from 'next/link';
import Footer from '@/components/marketing/Footer';
import { CONTACT_EMAIL } from '@/lib/contact';

export const OPERATOR_NAME = 'Evan Nielsen';
export { CONTACT_EMAIL };
export const EFFECTIVE_DATE = 'November 22, 2026';

export function LegalPage({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <>
      <article className="mx-auto max-w-3xl px-5 py-10 text-gray-800 sm:px-8 sm:py-14">
        <h1 className="text-3xl font-bold tracking-tight text-gray-900">{title}</h1>
        <p className="mt-2 text-sm text-gray-500">Effective date: {EFFECTIVE_DATE}</p>
        <div className="mt-8 space-y-8 text-[15px] leading-7">{children}</div>
      </article>
      <Footer />
    </>
  );
}

export function LegalSection({
  heading,
  children,
}: {
  heading: string;
  children: ReactNode;
}) {
  return (
    <section>
      <h2 className="text-xl font-semibold text-gray-900">{heading}</h2>
      <div className="mt-3 space-y-3">{children}</div>
    </section>
  );
}

export function LegalList({ items }: { items: string[] }) {
  return (
    <ul className="list-disc space-y-1 pl-5">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

export function ContactEmail({ className = 'text-blue-700 underline' }: { className?: string }) {
  return (
    <a href={`mailto:${CONTACT_EMAIL}`} className={className}>
      {CONTACT_EMAIL}
    </a>
  );
}

export function LegalCrossLink({ href, label }: { href: string; label: string }) {
  return (
    <p>
      <Link href={href} className="text-blue-700 underline">
        {label}
      </Link>
    </p>
  );
}
