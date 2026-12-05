'use client';

import { useEffect, useState, useRef } from 'react';
import Link from 'next/link';
import { Eye, EyeOff, Mail, Lock, ArrowRight } from 'lucide-react';
import { useApp } from '@/contexts/AppContext';
import SocialAuthButtons from '@/components/auth/SocialAuthButtons';
import { createClient } from '@/utils/supabase/client';
import { SIGN_IN_INCOMPLETE_MESSAGE } from '@/lib/auth-return';
import {
  destinationAfterPendingSave,
  resumePendingTripSaveOnce,
} from '@/lib/pending-trip-save';

function getPostLoginPath(search: string) {
  const params = new URLSearchParams(search);
  return (
    params.get('redirectTo') ||
    params.get('redirect') ||
    params.get('next') ||
    '/dashboard'
  );
}

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const redirectStarted = useRef(false);
  
  const { handleSignIn } = useApp();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('error') === 'signin') {
      setError(SIGN_IN_INCOMPLETE_MESSAGE);
    }
  }, []);

  async function finishLoginRedirect() {
    if (redirectStarted.current) return;
    redirectStarted.current = true;

    // Only redirect when middleware can also see the session (avoids client/server bounce).
    const { data: { session } } = await createClient().auth.getSession();
    if (!session) {
      redirectStarted.current = false;
      throw new Error('Sign-in succeeded but the session was not saved. Please try again.');
    }

    const pendingResult = await resumePendingTripSaveOnce();
    const pendingDest = destinationAfterPendingSave(pendingResult);
    if (pendingDest) {
      window.location.assign(pendingDest);
      return;
    }
    window.location.assign(getPostLoginPath(window.location.search));
  }

  // Already-authenticated users are redirected server-side by middleware.

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    try {
      await handleSignIn(email, password);

      await finishLoginRedirect();
    } catch (error: any) {
      redirectStarted.current = false;
      // Display the actual error message
      setError(error.message || 'Invalid email or password. Please try again.');
      console.error('Login error:', error);
      setIsLoading(false);
    }
  };

  const handleDemoLogin = async () => {
    setIsLoading(true);
    setError('');
    
    try {
      // Try new test account first, fallback to legacy demo account
      try {
        await handleSignIn('test@wherenext.app', 'TestPassword2024!');
        await finishLoginRedirect();
      } catch (firstError: any) {
        console.log('First account failed, trying demo account...', firstError.message);
        // Fallback to legacy demo account
        await handleSignIn('demo@example.com', 'password123');
        await finishLoginRedirect();
      }
    } catch (error: any) {
      redirectStarted.current = false;
      setError(error.message || 'Demo login failed. Please try again.');
      console.error('Demo login error:', error);
      setIsLoading(false);
    }
  };

  const handleGuestPreview = async () => {
    setIsLoading(true);
    setError('');
    
    try {
      const res = await fetch('/api/auth/preview-guest', { method: 'POST' });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j?.error || `HTTP ${res.status}`);
      }
      // The API route handles the redirect, but fallback to client redirect
      if (res.redirected) {
        window.location.href = res.url;
      } else {
        window.location.href = '/dashboard';
      }
    } catch (e: any) {
      setError(e.message);
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center px-4">
      <div className="max-w-md w-full space-y-8">
        {/* Header */}
        <div className="text-center">
          <Link href="/" className="inline-block">
            <h1 className="text-3xl font-bold text-blue-600">Where Next</h1>
          </Link>
          <h2 className="mt-6 text-2xl font-bold text-gray-900">
            Welcome back
          </h2>
          <p className="mt-2 text-sm text-gray-600">
            Sign in to your account to continue planning your next adventure
          </p>
        </div>

        {/* Login Form */}
        <div className="bg-white py-8 px-6 shadow-xl rounded-xl">
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Email Field */}
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-2">
                Email address
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-5 w-5" />
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="block w-full !pl-12 !pr-3 !py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="Enter your email"
                />
              </div>
            </div>

            {/* Password Field */}
            <div>
              <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-2">
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-5 w-5" />
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="block w-full !pl-12 !pr-12 !py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="Enter your password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </div>

            {/* Error Message */}
            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
                {error}
              </div>
            )}

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full flex justify-center items-center py-3 px-4 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {isLoading ? (
                <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>
              ) : (
                <>
                  Sign in
                  <ArrowRight className="ml-2 h-4 w-4" />
                </>
              )}
            </button>

            {/* Demo Login Button */}
            <button
              type="button"
              onClick={handleDemoLogin}
              disabled={isLoading}
              className="w-full flex justify-center items-center py-3 px-4 border border-gray-300 rounded-lg shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              Try Demo Mode
            </button>

            {/* Guest Preview Button */}
            <button
              type="button"
              onClick={handleGuestPreview}
              disabled={isLoading}
              className="w-full flex justify-center items-center py-3 px-4 border border-purple-300 rounded-lg shadow-sm text-sm font-medium text-purple-700 bg-purple-50 hover:bg-purple-100 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-purple-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              title="Creates a temporary preview user and logs you in"
            >
              {isLoading ? "Starting preview…" : "Continue as Guest (Preview)"}
            </button>
          </form>

          <SocialAuthButtons
            providers={['google']}
            disabled={isLoading}
            onBusyChange={(busy) => {
              setIsLoading(busy);
              if (busy) setError('');
            }}
            onError={setError}
          />

          {/* Divider */}
          <div className="mt-6">
            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-gray-300" />
              </div>
              <div className="relative flex justify-center text-sm">
                <span className="px-2 bg-white text-gray-500">New to Where Next?</span>
              </div>
            </div>
          </div>

          {/* Sign Up Link */}
          <div className="mt-6 text-center">
            <Link
              href="/auth/register"
              className="font-medium text-blue-600 hover:text-blue-500 transition-colors"
            >
              Create an account
            </Link>
          </div>
        </div>

        {/* Footer */}
        <div className="text-center text-sm text-gray-500">
          <p>
            By signing in, you agree to our{' '}
            <Link href="/terms" className="text-blue-600 underline hover:text-blue-500">
              Terms of Service
            </Link>{' '}
            and{' '}
            <Link href="/privacy" className="text-blue-600 underline hover:text-blue-500">
              Privacy Policy
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
