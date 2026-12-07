import { confirmCityKeepingTitle } from '@/lib/place-confirmation';
import { applyDurationNights } from '@/lib/split-stop-nights';
import { tripKnownNights, validateStopsForSave } from '@/lib/trip-stops';
import { tripAssistantExample } from '@/components/trip-hub/TripChatPanel';
import type { TripStop } from '@/types/trip';

function vibeStop(): TripStop {
  return {
    id: 'stop-1',
    destination: 'Swiss Alps Nature Retreat',
    startDate: '',
    endDate: '',
  };
}

describe('trip hub details', () => {
  it('keeps the vibe title and stores the confirmed city', () => {
    const next = confirmCityKeepingTitle(vibeStop(), {
      label: 'Lucerne, Switzerland',
      city: 'Lucerne',
      country: 'Switzerland',
      lat: 47.05,
      lng: 8.3,
      storable: true,
    });
    expect(next.destination).toBe('Swiss Alps Nature Retreat');
    expect(next.city).toBe('Lucerne');
    expect(next.country).toBe('Switzerland');
    expect(next.lat).toBe(47.05);
    expect(next.lng).toBe(8.3);
  });

  it('treats itinerary length as nights when dates were never set', () => {
    const next = applyDurationNights([vibeStop()], 3);
    expect(tripKnownNights(next)).toBe(3);
    expect(validateStopsForSave(next).ok).toBe(true);
    expect(next[0].destination).toBe('Swiss Alps Nature Retreat');
  });

  it('uses this trip’s stops in the assistant example', () => {
    expect(
      tripAssistantExample([{ destination: 'Swiss Alps Nature Retreat', city: 'Lucerne' }])
    ).toBe('Try: “Give Lucerne 2 more nights”');
  });
});
