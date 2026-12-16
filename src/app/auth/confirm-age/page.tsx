import { cookies } from 'next/headers';
import { Suspense } from 'react';
import ConfirmAgeForm from './ConfirmAgeForm';
import { AGE_BLOCK_COOKIE, isAgeBlockCookie } from '@/lib/age-block';

export default async function ConfirmAgePage() {
  const jar = await cookies();
  return (
    <Suspense fallback={<div className="min-h-screen" />}>
      <ConfirmAgeForm blocked={isAgeBlockCookie(jar.get(AGE_BLOCK_COOKIE)?.value)} />
    </Suspense>
  );
}
