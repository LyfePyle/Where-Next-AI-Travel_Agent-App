import { NextResponse } from 'next/server';
import { UNDERAGE_MESSAGE } from '@/lib/age-dob';

export const AGE_BLOCK_COOKIE = 'wn-age-block';
export const AGE_BLOCK_SECONDS = 60 * 60 * 24;

export function isAgeBlockCookie(value: string | undefined | null): boolean {
  return value === '1';
}

/** 24-hour lock for this browser. The value is only "1" — no date is stored. */
export function ageBlockCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: AGE_BLOCK_SECONDS,
  };
}

export function underageResponse() {
  const response = NextResponse.json({ underage: true, message: UNDERAGE_MESSAGE }, { status: 403 });
  response.cookies.set(AGE_BLOCK_COOKIE, '1', ageBlockCookieOptions());
  return response;
}
