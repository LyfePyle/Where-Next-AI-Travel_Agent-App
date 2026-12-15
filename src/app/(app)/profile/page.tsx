'use client';

import { useState, useEffect } from 'react';
import { createBrowserClient } from '@supabase/ssr';
import PlaceSuggestInput from '@/components/PlaceSuggestInput';
import type { HomePlace } from '@/lib/trip-context';
import type { PlaceSuggestion } from '@/lib/place-suggest';
import { useRouter } from 'next/navigation';
import AnalyticsOptIn from '@/components/AnalyticsOptIn';
import { 
  User, 
  Mail, 
  MapPin, 
  DollarSign,
  Bell,
  Shield,
  LogOut,
  Edit,
  Save,
  X,
  Settings,
  Download
} from 'lucide-react';

interface UserPreferences {
  budget_style: 'budget' | 'comfortable' | 'luxury';
  travel_preferences: string[];
  home_location: string;
  preferred_currency: string;
  notification_settings: {
    email: boolean;
    push: boolean;
  };
}

export default function ProfilePage() {
  const [user, setUser] = useState<any>(null);
  const [preferences, setPreferences] = useState<UserPreferences | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [homePlace, setHomePlace] = useState<HomePlace | null>(null);
  const [showDelete, setShowDelete] = useState(false);
  const [deleteText, setDeleteText] = useState('');
  const [accountMessage, setAccountMessage] = useState('');
  const [accountBusy, setAccountBusy] = useState(false);
  const router = useRouter();
  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  useEffect(() => {
    loadUserData();
  }, []);

  const loadUserData = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      setUser(user);

      if (user) {
        // Load user preferences
        const [{ data: prefsData, error }, homeRes] = await Promise.all([
          supabase.from('user_preferences').select('*').eq('user_id', user.id).single(),
          fetch('/api/profile/home'),
        ]);

        const defaultPrefs: UserPreferences = {
          budget_style: 'comfortable',
          travel_preferences: [],
          home_location: '',
          preferred_currency: 'USD',
          notification_settings: { email: true, push: false },
        };

        const homeJson = homeRes.ok ? await homeRes.json().catch(() => null) : null;
        const home = homeJson?.home as HomePlace | null | undefined;
        if (home?.city) setHomePlace(home);

        if (prefsData) {
          const { privacy_settings: _unused, ...rest } = prefsData;
          setPreferences({
            ...rest,
            home_location: home?.city || prefsData.home_location || '',
          });
        } else {
          // PGRST116 = no row yet for this user; PGRST205 = table not migrated.
          // Both are expected states that just mean "fall back to defaults".
          if (error && error.code !== 'PGRST116' && error.code !== 'PGRST205') {
            console.error(
              `Error loading preferences: ${error.message} (code: ${error.code})`
            );
          }
          setPreferences({
            ...defaultPrefs,
            home_location: home?.city || '',
          });
        }
      }
    } catch (error) {
      console.error('Error loading user data:', error);
    } finally {
      setLoading(false);
    }
  };

  const savePreferences = async () => {
    if (!user || !preferences) return;

    setSaving(true);
    try {
      const homeCity = preferences.home_location?.trim();
      let homeSaved = false;
      let homeError = '';
      if (homeCity) {
        const matched = homePlace?.city === homeCity ? homePlace : null;
        const homeRes = await fetch('/api/profile/home', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            city: homeCity,
            lat: matched?.lat ?? null,
            lng: matched?.lng ?? null,
            country: matched?.country ?? null,
            saveIfEmpty: false,
          }),
        });
        const homeJson = await homeRes.json().catch(() => ({}));
        if (homeRes.ok && homeJson.saved && homeJson.home?.city) {
          homeSaved = true;
          setHomePlace(homeJson.home);
          setPreferences((current) =>
            current ? { ...current, home_location: homeJson.home.city } : current
          );
        } else if (homeJson.pendingSql) {
          homeError = 'Home city is not saved yet. Run the trip context SQL on this database, then try again.';
        } else {
          homeError = homeJson.error || 'Could not save your home city.';
        }
      }

      const { error } = await supabase
        .from('user_preferences')
        .upsert({
          user_id: user.id,
          ...preferences,
          updated_at: new Date().toISOString()
        });

      if (homeError) {
        alert(homeError);
      } else if (homeSaved) {
        setEditing(false);
        alert('Home city saved.');
      } else if (error) {
        console.error('Error saving preferences:', error);
        alert('Failed to save preferences');
      } else {
        setEditing(false);
        alert('Preferences saved successfully!');
      }
    } catch (error) {
      console.error('Error saving preferences:', error);
      alert('Failed to save preferences');
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    if (confirm('Are you sure you want to sign out?')) {
      await supabase.auth.signOut();
      router.push('/');
    }
  };

  const downloadData = async () => {
    setAccountBusy(true);
    setAccountMessage('');
    try {
      const res = await fetch('/api/account/export');
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setAccountMessage(body.error || 'Could not download your data.');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'where-next-data.json';
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setAccountMessage('Could not download your data.');
    } finally {
      setAccountBusy(false);
    }
  };

  const deleteAccount = async () => {
    if (deleteText !== 'DELETE') return;
    setAccountBusy(true);
    setAccountMessage('');
    try {
      const res = await fetch('/api/account/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: 'DELETE' }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAccountMessage(body.error || 'Could not delete the account.');
        return;
      }
      await supabase.auth.signOut();
      router.push('/');
    } catch {
      setAccountMessage('Could not delete the account.');
    } finally {
      setAccountBusy(false);
    }
  };

  const updatePreference = (key: keyof UserPreferences, value: any) => {
    if (!preferences) return;
    setPreferences({
      ...preferences,
      [key]: value
    });
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-ink mb-4"></div>
          <h2 className="text-xl font-semibold mb-2">Loading your profile...</h2>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="font-serif text-3xl text-ink mb-2">Profile & Settings</h1>
            <p className="text-muted">Manage your account and travel preferences</p>
          </div>
          <div className="flex space-x-3">
            {editing ? (
              <>
                <button
                  onClick={() => setEditing(false)}
                  className="wn-btn-outline"
                >
                  <X className="w-4 h-4 mr-2" />
                  Cancel
                </button>
                <button
                  onClick={savePreferences}
                  disabled={saving}
                  className="wn-btn disabled:opacity-50"
                >
                  <Save className="w-4 h-4 mr-2" />
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </>
            ) : (
              <button
                onClick={() => setEditing(true)}
                className="wn-btn"
              >
                <Edit className="w-4 h-4 mr-2" />
                Edit Profile
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* User Info */}
          <div className="lg:col-span-1">
            <div className="wn-card">
              <div className="text-center">
                <div className="w-24 h-24 bg-cream rounded-full flex items-center justify-center mx-auto mb-4">
                  <User className="w-12 h-12 text-ink" />
                </div>
                <h3 className="text-xl font-bold text-ink mb-1">
                  {user?.user_metadata?.name || 'Traveler'}
                </h3>
                <p className="text-muted mb-4">{user?.email}</p>
                
                <div className="space-y-2 text-sm">
                  <div className="flex items-center justify-center text-muted">
                    <Mail className="w-4 h-4 mr-2" />
                    {user?.email_confirmed_at ? 'Email Verified' : 'Email Pending'}
                  </div>
                  <div className="flex items-center justify-center text-muted">
                    <MapPin className="w-4 h-4 mr-2" />
                    {preferences?.home_location || 'Location not set'}
                  </div>
                  <div className="flex items-center justify-center text-muted">
                    <DollarSign className="w-4 h-4 mr-2" />
                    {preferences?.preferred_currency || 'USD'}
                  </div>
                </div>

                <button
                  onClick={handleSignOut}
                  className="w-full mt-6 inline-flex items-center justify-center rounded-full px-4 py-2.5 text-sm font-semibold text-white"
                  style={{ background: '#B91C1C' }}
                >
                  <LogOut className="w-4 h-4 mr-2" />
                  Sign Out
                </button>
              </div>
            </div>
          </div>

          {/* Settings */}
          <div className="lg:col-span-2 space-y-6">
            {/* Travel Preferences */}
            <div className="wn-card">
              <h3 className="font-serif text-lg text-ink mb-4 flex items-center">
                <Settings className="w-5 h-5 mr-2" />
                Travel Preferences
              </h3>
              
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-subtle mb-2">
                    Budget Style
                  </label>
                  {editing ? (
                    <select
                      value={preferences?.budget_style || 'comfortable'}
                      onChange={(e) => updatePreference('budget_style', e.target.value)}
                      className="wn-input"
                    >
                      <option value="budget">Budget Traveler</option>
                      <option value="comfortable">Comfortable</option>
                      <option value="luxury">Luxury</option>
                    </select>
                  ) : (
                    <p className="text-ink capitalize">{preferences?.budget_style || 'Comfortable'}</p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-subtle mb-2">
                    Home Location
                  </label>
                  {editing ? (
                    <PlaceSuggestInput
                      aria-label="Home city"
                      value={preferences?.home_location || ''}
                      placeholder="e.g. North Vancouver"
                      onChange={(value) => {
                        updatePreference('home_location', value);
                        setHomePlace((current) => (current && current.city === value ? current : null));
                      }}
                      onPick={(suggestion: PlaceSuggestion) => {
                        const next = {
                          city: suggestion.label,
                          lat: suggestion.lat,
                          lng: suggestion.lng,
                          country: suggestion.country,
                        };
                        setHomePlace(next);
                        updatePreference('home_location', suggestion.label);
                      }}
                    />
                  ) : (
                    <p className="text-ink">{preferences?.home_location || 'Not set'}</p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-subtle mb-2">
                    Preferred Currency
                  </label>
                  {editing ? (
                    <select
                      value={preferences?.preferred_currency || 'USD'}
                      onChange={(e) => updatePreference('preferred_currency', e.target.value)}
                      className="wn-input"
                    >
                      <option value="USD">USD - US Dollar</option>
                      <option value="EUR">EUR - Euro</option>
                      <option value="GBP">GBP - British Pound</option>
                      <option value="CAD">CAD - Canadian Dollar</option>
                      <option value="AUD">AUD - Australian Dollar</option>
                    </select>
                  ) : (
                    <p className="text-ink">{preferences?.preferred_currency || 'USD'}</p>
                  )}
                </div>
              </div>
            </div>

            {/* Notifications */}
            <div className="wn-card">
              <h3 className="font-serif text-lg text-ink mb-4 flex items-center">
                <Bell className="w-5 h-5 mr-2" />
                Notifications
              </h3>
              
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium text-ink">Email Notifications</p>
                    <p className="text-sm text-muted">Get updates about your trips and bookings</p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={preferences?.notification_settings?.email || false}
                      onChange={(e) => updatePreference('notification_settings', {
                        ...preferences?.notification_settings,
                        email: e.target.checked
                      })}
                      disabled={!editing}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-[#EAE3D5] peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-[#EAE3D5] rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-[#EAE3D5] after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#1C1917]"></div>
                  </label>
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium text-ink">Push Notifications</p>
                    <p className="text-sm text-muted">Real-time alerts on your device</p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={preferences?.notification_settings?.push || false}
                      onChange={(e) => updatePreference('notification_settings', {
                        ...preferences?.notification_settings,
                        push: e.target.checked
                      })}
                      disabled={!editing}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-[#EAE3D5] peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-[#EAE3D5] rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-[#EAE3D5] after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#1C1917]"></div>
                  </label>
                </div>
              </div>
            </div>

            {/* Privacy */}
            <div className="wn-card">
              <h3 className="font-serif text-lg text-ink mb-4 flex items-center">
                <Shield className="w-5 h-5 mr-2" />
                Privacy Settings
              </h3>
              
              <AnalyticsOptIn id="profile-analytics-opt-in" />
            </div>

            {/* Account Actions */}
            <div id="account-actions" className="wn-card">
              <h3 className="font-serif text-lg text-ink mb-4">Account Actions</h3>
              
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => void downloadData()}
                  disabled={accountBusy}
                  className="w-full flex items-center justify-between p-3 text-left bg-cream rounded-xl hover:bg-[#EAE3D5] transition-colors disabled:opacity-50"
                >
                  <div className="flex items-center">
                    <Download className="w-5 h-5 text-muted mr-3" />
                    <span className="font-medium text-ink">Download my data</span>
                  </div>
                  <span className="text-muted">→</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowDelete((open) => !open)}
                  className="w-full flex items-center justify-between p-3 text-left bg-cream rounded-xl hover:bg-[#EAE3D5] transition-colors"
                >
                  <div className="flex items-center">
                    <X className="w-5 h-5 text-muted mr-3" />
                    <span className="font-medium text-ink">Delete my account</span>
                  </div>
                  <span className="text-muted">→</span>
                </button>

                {showDelete && (
                  <div className="space-y-3 rounded-xl border border-line p-3">
                    <p className="text-sm text-muted">
                      This removes your trips, files, and sign-in. Type DELETE to confirm.
                    </p>
                    <input
                      type="text"
                      value={deleteText}
                      onChange={(event) => setDeleteText(event.target.value)}
                      aria-label="Type DELETE to confirm"
                      className="wn-input w-full"
                      autoComplete="off"
                    />
                    <button
                      type="button"
                      onClick={() => void deleteAccount()}
                      disabled={accountBusy || deleteText !== 'DELETE'}
                      className="wn-btn w-full disabled:opacity-50"
                    >
                      Delete my account
                    </button>
                  </div>
                )}
                {accountMessage && <p className="text-sm text-red-700">{accountMessage}</p>}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
