import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Plan a trip',
  description:
    'Tell us your home city, dates, and the kind of trip you want. Where Next suggests where to go and builds the plan.',
  alternates: { canonical: '/plan-trip' },
};

export default function PlanTripLayout({ children }: { children: React.ReactNode }) {
  return children;
}
