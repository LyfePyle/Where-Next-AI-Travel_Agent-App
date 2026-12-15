export const ANALYTICS_CONSENT_KEY = 'wn-analytics-consent';

export function analyticsOptOutSignal(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  if (nav.globalPrivacyControl === true) return true;
  return document.cookie.split(';').some((part) => part.trim() === 'wn-gpc=1');
}

/** One opt-in for optional analytics. Off unless granted, and forced off when GPC is on. */
export function analyticsOptInGranted(): boolean {
  if (typeof window === 'undefined') return false;
  if (analyticsOptOutSignal()) return false;
  try {
    return window.localStorage.getItem(ANALYTICS_CONSENT_KEY) === 'granted';
  } catch {
    return false;
  }
}

export function setAnalyticsOptIn(granted: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (granted && !analyticsOptOutSignal()) {
      window.localStorage.setItem(ANALYTICS_CONSENT_KEY, 'granted');
    } else {
      window.localStorage.removeItem(ANALYTICS_CONSENT_KEY);
    }
  } catch {
    /* storage unavailable */
  }
}
