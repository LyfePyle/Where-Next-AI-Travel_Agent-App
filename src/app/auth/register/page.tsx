import { cookies } from 'next/headers';
import RegisterForm from './RegisterForm';
import { AGE_BLOCK_COOKIE, isAgeBlockCookie } from '@/lib/age-block';

export default async function RegisterPage() {
  const jar = await cookies();
  return <RegisterForm blocked={isAgeBlockCookie(jar.get(AGE_BLOCK_COOKIE)?.value)} />;
}
