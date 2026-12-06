import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Walking tours',
  description:
    'Build a self-guided walking tour of a city, with real stops you can follow on a map.',
  alternates: { canonical: '/walking-tour' },
};

export default function WalkingTourLayout({ children }: { children: React.ReactNode }) {
  return children;
}
