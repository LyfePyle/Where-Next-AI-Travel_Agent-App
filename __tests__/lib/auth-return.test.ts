import {
  authSuccessUrl,
  safeNextPath,
  shouldPassAuthCallbackThrough,
  SIGN_IN_INCOMPLETE_MESSAGE,
  signInErrorUrl,
} from '@/lib/auth-return';
import {
  clearPendingTripSave,
  destinationAfterPendingSave,
  getPendingTripSave,
  resumePendingTripSave,
  storePendingTripSave,
  TRIP_SAVE_FAILED_MESSAGE,
} from '@/lib/pending-trip-save';

describe('safeNextPath', () => {
  it('keeps a suggestions return path and rejects off-site urls', () => {
    expect(safeNextPath('/suggestions?destination=North+America')).toBe(
      '/suggestions?destination=North+America'
    );
    expect(safeNextPath('https://evil.example/phish')).toBe('/dashboard');
    expect(safeNextPath('//evil.example')).toBe('/dashboard');
  });
});

describe('auth return urls', () => {
  it('sends a failed code exchange to login and keeps next', () => {
    const url = new URL(
      signInErrorUrl('http://localhost:3000', '/suggestions?from=Bangkok&destination=North+America')
    );
    expect(url.pathname).toBe('/auth/login');
    expect(url.searchParams.get('error')).toBe('signin');
    expect(url.searchParams.get('next')).toBe('/suggestions?from=Bangkok&destination=North+America');
    expect(SIGN_IN_INCOMPLETE_MESSAGE).toBe("Sign-in didn't complete, please try again");
  });

  it('sends a successful sign-in back to the suggestions page', () => {
    const url = new URL(
      authSuccessUrl('http://localhost:3000', '/suggestions?destination=North+America')
    );
    expect(url.pathname).toBe('/suggestions');
    expect(url.searchParams.get('destination')).toBe('North America');
  });

  it('lets the OAuth callback run when Supabase throws in middleware', () => {
    expect(shouldPassAuthCallbackThrough('/auth/callback')).toBe(true);
    expect(shouldPassAuthCallbackThrough('/')).toBe(false);
  });
});

describe('pending trip save', () => {
  beforeEach(() => {
    clearPendingTripSave();
    sessionStorage.clear();
  });

  it('keeps the trip and reports a retry when the save fails', async () => {
    storePendingTripSave({
      body: { destination: 'North America', title: 'North America Trip' },
      returnPath: '/suggestions?destination=North+America',
    });
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 500,
      json: async () => ({ error: 'down' }),
    }) as unknown as typeof fetch;

    const result = await resumePendingTripSave();
    expect(result).toEqual({ status: 'error', message: 'down' });
    expect(getPendingTripSave()?.body.destination).toBe('North America');
    expect(destinationAfterPendingSave(result)).toBeNull();
    expect(TRIP_SAVE_FAILED_MESSAGE).toBe("We couldn't save your trip, please try again");
  });

  it('clears the stored trip after it is saved', async () => {
    storePendingTripSave({
      body: { destination: 'North America' },
      returnPath: '/suggestions?destination=North+America',
    });
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ trip: { id: 'trip-123', destination: 'North America' } }),
    }) as unknown as typeof fetch;

    const result = await resumePendingTripSave();
    expect(destinationAfterPendingSave(result)).toBe('/my-trip/trip-123?saved=1');
    expect(getPendingTripSave()).toBeNull();
  });
});
