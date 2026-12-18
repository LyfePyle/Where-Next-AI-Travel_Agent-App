/** Approximate centres so sample-route maps do not need a geocode call. */
const COORDS: Record<string, { lat: number; lon: number }> = {
  'Uluwatu|Indonesia': { lat: -8.829, lon: 115.085 },
  'Ubud|Indonesia': { lat: -8.506, lon: 115.262 },
  'Nusa Lembongan|Indonesia': { lat: -8.682, lon: 115.444 },
  'Canggu|Indonesia': { lat: -8.648, lon: 115.138 },
  'Tanjung Puting National Park|Indonesia': { lat: -2.75, lon: 111.9 },
  'Tangkoko|Indonesia': { lat: 1.55, lon: 125.16 },
  'Bunaken|Indonesia': { lat: 1.623, lon: 124.761 },
  'Oaxaca|Mexico': { lat: 17.074, lon: -96.726 },
  'Puerto Escondido|Mexico': { lat: 15.872, lon: -97.077 },
  'Zipolite|Mexico': { lat: 15.665, lon: -96.513 },
  'Bangkok|Thailand': { lat: 13.756, lon: 100.502 },
  'Chiang Mai|Thailand': { lat: 18.788, lon: 98.985 },
  'Phuket|Thailand': { lat: 7.951, lon: 98.338 },
  'Krabi|Thailand': { lat: 8.086, lon: 98.906 },
  'Koh Lanta|Thailand': { lat: 7.536, lon: 99.038 },
  'New York City|United States': { lat: 40.748, lon: -73.986 },
  'Budapest|Hungary': { lat: 47.498, lon: 19.04 },
  'Bratislava|Slovakia': { lat: 48.148, lon: 17.107 },
  'Vienna|Austria': { lat: 48.208, lon: 16.373 },
  'Paris|France': { lat: 48.857, lon: 2.352 },
  'Interlaken|Switzerland': { lat: 46.686, lon: 7.863 },
  'Venice|Italy': { lat: 45.44, lon: 12.316 },
  'Florence|Italy': { lat: 43.77, lon: 11.258 },
  'Rome|Italy': { lat: 41.902, lon: 12.496 },
};

export function coordsForStop(name: string, country: string): { lat: number; lon: number } | null {
  return COORDS[`${name}|${country}`] ?? null;
}
