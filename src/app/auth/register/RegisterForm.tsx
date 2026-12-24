'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Eye, EyeOff, Mail, Lock, User, ArrowRight, CheckCircle } from 'lucide-react';
import SocialAuthButtons from '@/components/auth/SocialAuthButtons';
import { DateOfBirthField, EMPTY_DOB, UnderageNotice, type DobValue } from '@/components/auth/DateOfBirthField';

export default function RegisterForm({ blocked: blockedOnLoad }: { blocked: boolean }) {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [dob, setDob] = useState<DobValue>(EMPTY_DOB);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [blocked, setBlocked] = useState(blockedOnLoad);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const router = useRouter();

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
  };

  const validateForm = () => {
    if (formData.password !== formData.confirmPassword) {
      setError('Passwords do not match');
      return false;
    }
    if (formData.password.length < 6) {
      setError('Password must be at least 6 characters long');
      return false;
    }
    if (!formData.name.trim()) {
      setError('Name is required');
      return false;
    }
    if (!dob.day || !dob.month || !dob.year) {
      setError('Enter your date of birth.');
      return false;
    }
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    if (!validateForm()) {
      setIsLoading(false);
      return;
    }

    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formData.name,
          email: formData.email,
          password: formData.password,
          year: Number(dob.year),
          month: Number(dob.month),
          day: Number(dob.day),
        }),
      });
      const body = (await res.json().catch(() => ({}))) as { underage?: boolean; error?: string };
      if (body.underage) {
        setDob(EMPTY_DOB);
        setFormData({ name: '', email: '', password: '', confirmPassword: '' });
        setBlocked(true);
        return;
      }
      if (!res.ok) {
        setError(typeof body.error === 'string' ? body.error : 'Registration failed. Please try again.');
        return;
      }
      setDob(EMPTY_DOB);
      setSuccess(true);
      setTimeout(() => {
        router.push('/dashboard');
      }, 2000);
    } catch {
      setError('Registration failed. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  if (success) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 py-10">
        <div className="max-w-md w-full text-center">
          <div className="wn-card">
            <CheckCircle className="mx-auto h-16 w-16 text-ink mb-6" />
            <h2 className="wn-h2 mb-4">Account Created Successfully!</h2>
            <p className="text-muted mb-6">
              Welcome to Where Next! You&apos;re now signed in and ready to start planning your next adventure.
            </p>
            <div className="animate-pulse text-sm text-muted">Redirecting to home page...</div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-10">
      <div className="max-w-md w-full space-y-8">
        <div className="text-center">
          <Link href="/" className="inline-block">
            <h1 className="font-serif text-3xl text-ink">Where Next</h1>
          </Link>
          <h2 className="wn-h2 mt-6">Create your account</h2>
          <p className="mt-2 text-sm text-muted">Create an account to save trips and come back to them later.</p>
        </div>

        {blocked ? (
          <UnderageNotice />
        ) : (
          <div className="wn-card">
            <form onSubmit={handleSubmit} className="space-y-6">
              <div>
                <label htmlFor="name" className="block text-sm font-medium text-subtle mb-2">
                  Full Name
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted h-5 w-5" />
                  <input
                    id="name"
                    name="name"
                    type="text"
                    autoComplete="name"
                    required
                    value={formData.name}
                    onChange={handleChange}
                    className="wn-input !pl-12"
                    placeholder="Enter your full name"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="email" className="block text-sm font-medium text-subtle mb-2">
                  Email address
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted h-5 w-5" />
                  <input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={formData.email}
                    onChange={handleChange}
                    className="wn-input !pl-12"
                    placeholder="Enter your email"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="password" className="block text-sm font-medium text-subtle mb-2">
                  Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted h-5 w-5" />
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    value={formData.password}
                    onChange={handleChange}
                    className="wn-input !pl-12 !pr-12"
                    placeholder="Create a password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 transform -translate-y-1/2 text-muted"
                  >
                    {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
                <p className="mt-1 text-xs text-muted">Must be at least 6 characters</p>
              </div>

              <div>
                <label htmlFor="confirmPassword" className="block text-sm font-medium text-subtle mb-2">
                  Confirm Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted h-5 w-5" />
                  <input
                    id="confirmPassword"
                    name="confirmPassword"
                    type={showConfirmPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    value={formData.confirmPassword}
                    onChange={handleChange}
                    className="wn-input !pl-12 !pr-12"
                    placeholder="Confirm your password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-3 top-1/2 transform -translate-y-1/2 text-muted"
                  >
                    {showConfirmPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">{error}</div>
              )}

              <div className="space-y-2">
                <p className="text-sm text-muted">Where Next is for adults 18 and older.</p>
                <DateOfBirthField value={dob} onChange={setDob} />
              </div>

              <button type="submit" disabled={isLoading} className="wn-btn w-full disabled:opacity-50">
                {isLoading ? (
                  <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>
                ) : (
                  <>
                    Create Account
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </>
                )}
              </button>
            </form>

            <SocialAuthButtons
              providers={['google']}
              intent="signup"
              disabled={isLoading}
              onBusyChange={(busy) => {
                setIsLoading(busy);
                if (busy) setError('');
              }}
              onError={setError}
            />

            <div className="mt-6">
              <div className="relative">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-line" />
                </div>
                <div className="relative flex justify-center text-sm">
                  <span className="px-2 bg-card text-muted">Already have an account?</span>
                </div>
              </div>
            </div>

            <div className="mt-6 text-center">
              <Link href="/auth/login" className="font-medium text-ink underline">
                Sign in to your account
              </Link>
            </div>
          </div>
        )}

        <div className="text-center text-sm text-muted">
          <p>
            By creating an account, you agree to our{' '}
            <Link href="/terms" className="text-ink underline">
              Terms of Service
            </Link>{' '}
            and{' '}
            <Link href="/privacy" className="text-ink underline">
              Privacy Policy
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
