'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useApp } from '@/contexts/AppContext';
import { safeNextPath } from '@/lib/auth-return';
import { openFeedback } from '@/components/FeedbackButton';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface NavLink {
  href: string;
  label: string;
  icon: React.ReactNode;
  authRequired?: boolean;
}

// ---------------------------------------------------------------------------
// Icons (inline SVG — no extra dep)
// ---------------------------------------------------------------------------

const IconHome = () => (
  <svg className="w-4 h-4" width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.75}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M3 10.5L12 3l9 7.5V20a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1v-9.5z" />
  </svg>
);

const IconPlan = () => (
  <svg className="w-4 h-4" width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.75}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
  </svg>
);

const IconSaved = () => (
  <svg className="w-4 h-4" width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.75}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
  </svg>
);

const IconTour = () => (
  <svg className="w-4 h-4" width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.75}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
  </svg>
);

const IconAccount = () => (
  <svg className="w-4 h-4" width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.75}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
  </svg>
);

const IconMenu = () => (
  <svg className="w-5 h-5" width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.75}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
  </svg>
);

const IconClose = () => (
  <svg className="w-5 h-5" width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.75}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
  </svg>
);

const IconLogout = () => (
  <svg className="w-4 h-4" width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.75}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
  </svg>
);

const IconFeedback = () => (
  <svg className="w-4 h-4" width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.75}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
  </svg>
);

// ---------------------------------------------------------------------------
// Nav links definition
// ---------------------------------------------------------------------------

const NAV_LINKS: NavLink[] = [
  { href: '/', label: 'Home', icon: <IconHome /> },
  { href: '/plan-trip', label: 'Plan a trip', icon: <IconPlan /> },
  { href: '/dashboard', label: 'My trips', icon: <IconSaved />, authRequired: true },
  { href: '/walking-tour', label: 'Walking tours', icon: <IconTour /> },
  { href: '/profile', label: 'Account', icon: <IconAccount />, authRequired: true },
];

// ---------------------------------------------------------------------------
// Helper: is the link active?
// ---------------------------------------------------------------------------

function isActive(href: string, pathname: string): boolean {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(href + '/');
}

// ---------------------------------------------------------------------------
// Logo
// ---------------------------------------------------------------------------

function Logo({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <Link
      href="/"
      onClick={onNavigate}
      className="flex items-center gap-2 group min-w-0 no-underline"
    >
      <div className="w-7 h-7 rounded-lg bg-slate-900 flex items-center justify-center shrink-0 group-hover:bg-slate-700 transition-colors">
        <svg className="w-4 h-4 text-white" width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.75}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      </div>
      <span className="text-sm font-bold text-slate-900 tracking-tight whitespace-nowrap">Where Next</span>
    </Link>
  );
}

// ---------------------------------------------------------------------------
// Avatar / user chip
// ---------------------------------------------------------------------------

function UserChip({
  user,
  onSignOut,
}: {
  user: { email?: string } | null;
  onSignOut: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handler(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const initials = user?.email
    ? user.email[0].toUpperCase()
    : '?';

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-8 h-8 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center hover:bg-slate-700 transition-colors ring-2 ring-white"
        aria-label="Account menu"
      >
        {initials}
      </button>

      {open && (
        <div className="absolute right-0 top-10 w-52 bg-white rounded-2xl border border-slate-200 shadow-xl shadow-slate-900/10 py-2 z-50">
          {user?.email && (
            <div className="px-4 py-2 border-b border-slate-100 mb-1">
              <p className="text-xs text-slate-500 truncate">{user.email}</p>
            </div>
          )}
          <Link
            href="/profile"
            onClick={() => setOpen(false)}
            className="flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <IconAccount />
            Account settings
          </Link>
          <Link
            href="/dashboard"
            onClick={() => setOpen(false)}
            className="flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <IconSaved />
            My trips
          </Link>
          <div className="border-t border-slate-100 mt-1 pt-1">
            <button
              onClick={() => { setOpen(false); onSignOut(); }}
              className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-rose-600 hover:bg-rose-50 transition-colors"
            >
              <IconLogout />
              Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main GlobalNav component
// ---------------------------------------------------------------------------

export default function GlobalNav() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, handleSignOut, isInitialized } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (mobileOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [mobileOpen]);

  function onSignOut() {
    handleSignOut();
    router.push('/');
    router.refresh();
  }

  function goToAuth(kind: 'login' | 'register', event: React.MouseEvent) {
    const path = window.location.pathname + window.location.search;
    if (path.startsWith('/auth/')) return;
    event.preventDefault();
    const next = safeNextPath(path, '');
    const base = kind === 'login' ? '/auth/login' : '/auth/register';
    window.location.assign(next ? `${base}?next=${encodeURIComponent(next)}` : base);
  }

  function closeMobileMenu() {
    setMobileOpen(false);
  }

  const visibleLinks = NAV_LINKS.filter(
    (l) => !l.authRequired || (l.authRequired && !!user)
  );

  return (
    <>
      <header
        className={`fixed top-0 left-0 right-0 z-40 h-14 border-b border-line bg-white ${
          mobileOpen ? 'max-md:invisible' : ''
        }`}
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-full flex items-center justify-between gap-4">
          <Logo />

          <nav className="hidden md:flex items-center gap-1" aria-label="Main navigation">
            {visibleLinks.map((link) => {
              const active = isActive(link.href, pathname);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <span className={active ? 'text-white' : 'text-slate-400'}>
                    {link.icon}
                  </span>
                  {link.label}
                </Link>
              );
            })}
          </nav>

          <div className="hidden md:flex items-center gap-3">
            {!mounted || !isInitialized ? (
              <div className="w-32 h-9 rounded-lg bg-slate-100 animate-pulse" />
            ) : user ? (
              <UserChip user={user} onSignOut={onSignOut} />
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  href="/auth/login"
                  onClick={(event) => goToAuth('login', event)}
                  className="text-sm font-semibold text-slate-600 hover:text-slate-900 px-4 py-2 rounded-lg hover:bg-slate-100 transition-colors"
                >
                  Sign in
                </Link>
                <Link
                  href="/auth/register"
                  onClick={(event) => goToAuth('register', event)}
                  className="text-sm font-semibold text-white bg-slate-900 hover:bg-slate-700 px-4 py-2 rounded-lg transition-colors shadow-sm"
                >
                  Sign up
                </Link>
              </div>
            )}
          </div>

          <button
            type="button"
            className="md:hidden p-2.5 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
            aria-expanded={mobileOpen}
          >
            <IconMenu />
          </button>
        </div>
      </header>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <button
            type="button"
            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            onClick={closeMobileMenu}
            tabIndex={-1}
            aria-hidden="true"
          />

          <div className="absolute inset-y-0 right-0 w-full max-w-sm bg-white shadow-2xl flex flex-col overflow-y-auto">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
              <Logo onNavigate={closeMobileMenu} />
              <button
                type="button"
                className="p-2.5 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                onClick={closeMobileMenu}
                aria-label="Close menu"
              >
                <IconClose />
              </button>
            </div>

            <nav className="flex-1 px-3 py-4 space-y-1" aria-label="Mobile navigation">
              {visibleLinks.map((link) => {
                const active = isActive(link.href, pathname);
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={closeMobileMenu}
                    className={`flex items-center gap-3 px-4 py-3.5 rounded-xl text-sm font-medium transition-all ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span className={active ? 'text-white' : 'text-slate-400'}>
                      {link.icon}
                    </span>
                    {link.label}
                  </Link>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  closeMobileMenu();
                  openFeedback();
                }}
                className="flex w-full items-center gap-3 px-4 py-3.5 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-100 transition-all"
              >
                <span className="text-slate-400">
                  <IconFeedback />
                </span>
                Feedback
              </button>
            </nav>

            <div className="mt-auto px-4 py-5 border-t border-slate-100">
              {!mounted || !isInitialized ? (
                <div className="h-20 rounded-xl bg-slate-100 animate-pulse" />
              ) : user ? (
                <div className="space-y-1">
                  <p className="text-xs text-slate-400 px-4 mb-2 truncate">{(user as { email?: string }).email}</p>
                  <button
                    type="button"
                    onClick={() => { closeMobileMenu(); onSignOut(); }}
                    className="w-full flex items-center gap-3 px-4 py-3.5 rounded-xl text-sm font-medium text-rose-600 hover:bg-rose-50 transition-colors"
                  >
                    <IconLogout />
                    Sign out
                  </button>
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  <Link
                    href="/auth/register"
                    onClick={(event) => {
                      closeMobileMenu();
                      goToAuth('register', event);
                    }}
                    className="w-full text-center bg-slate-900 text-white py-3.5 rounded-xl text-sm font-semibold hover:bg-slate-700 transition-colors"
                  >
                    Sign up free
                  </Link>
                  <Link
                    href="/auth/login"
                    onClick={(event) => {
                      closeMobileMenu();
                      goToAuth('login', event);
                    }}
                    className="w-full text-center text-slate-700 py-3.5 rounded-xl text-sm font-medium hover:bg-slate-100 transition-colors"
                  >
                    Sign in
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="h-14 shrink-0" aria-hidden="true" />
    </>
  );
}
