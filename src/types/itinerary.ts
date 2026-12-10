import type { TravelNoteKind } from '@/lib/itinerary-travel-note';

export type TimeOfDay = 'morning' | 'afternoon' | 'evening';

/** Whether a block belongs on the Bookings tab. Older saved blocks omit this. */
export type BlockBooking = 'free' | 'pay_on_arrival' | 'book_ahead';

export interface ItineraryBlock {
  id: string;
  time_of_day: TimeOfDay;
  title: string;
  description: string;
  /** Named venue/neighborhood/landmark used to geocode this block. */
  place?: string;
  /** WGS84 latitude. Omitted on older saved trips until regenerated. */
  lat?: number;
  /** WGS84 longitude. Omitted on older saved trips until regenerated. */
  lng?: number;
  /** Set when a day is generated. Missing on plans written before this field. */
  booking?: BlockBooking;
  /** Short price note from generation. Not a live fare. */
  cost_hint?: string;
}

export interface TripItineraryDay {
  id: string;
  trip_id: string;
  stop_id: string;
  day_index: number;
  date: string | null;
  blocks: ItineraryBlock[];
  /** Practical arrival / departure / onward note. Omitted on older saved days. */
  travel_note?: string;
  travel_note_kind?: TravelNoteKind;
  created_at?: string;
  updated_at?: string;
}

export interface GeneratedItineraryDay {
  day_index: number;
  blocks: Omit<ItineraryBlock, 'id'>[];
  travel_note?: string;
  travel_note_kind?: TravelNoteKind;
}
