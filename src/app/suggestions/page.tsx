import SuggestionsPageClient from './SuggestionsPageClient';
import { planTripHrefFromQueryRecord } from '@/lib/plan-trip-params';

export default async function SuggestionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  return <SuggestionsPageClient planTripBackHref={planTripHrefFromQueryRecord(params)} />;
}
