/**
 * Vibe marks drawn as SVG so they show on phones whose emoji font leaves a blank gap.
 */

const PATHS: Record<string, string> = {
  adventure: 'M4 20 L12 4 L20 20 M8 14 H16',
  relaxing: 'M3 15c2-6 6-6 8 0s6 6 10 0 M3 19c2-4 6-4 8 0s6 4 10 0',
  cultural: 'M4 20 V8 L12 4 L20 8 V20 M9 20 V14 H15 V20',
  foodie: 'M8 4 V12 M12 4 V12 M16 4 V12 M6 12 H18 V14 C18 18 15 20 12 20 C9 20 6 18 6 14 Z',
  romantic: 'M12 19s-7-4.4-7-9a4 4 0 0 1 7-2 4 4 0 0 1 7 2c0 4.6-7 9-7 9z',
  family: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M3 20c.4-3 2.4-5 5-5s4.6 2 5 5 M11 20c.4-3 2.4-5 5-5s4.6 2 5 5',
  budget: 'M12 3 V21 M16 7 H10a3 3 0 0 0 0 6h4a3 3 0 0 1 0 6H8',
  luxury: 'M12 3 L14 9 L20 9 L15 13 L17 19 L12 15 L7 19 L9 13 L4 9 L10 9 Z',
  nightlife: 'M8 3 H16 L14 11 H18 L8 21 L10 13 H6 Z',
  nature: 'M12 21 V11 M12 11 C12 7 8 6 8 3 C12 5 12 8 12 11 C12 8 12 5 16 3 C16 6 12 7 12 11',
  beach: 'M3 16 C6 13 9 18 12 15 C15 12 18 17 21 14 M4 19 H20 M8 19 V21 M16 19 V21',
  city: 'M4 20 V8 H10 V4 H16 V10 H20 V20 Z M7 12 H8 M7 16 H8 M13 8 H14 M13 12 H14 M13 16 H14',
  spiritual: 'M12 21 C12 21 6 16 6 11a6 6 0 0 1 12 0c0 5-6 10-6 10z M12 11 V7',
  photography: 'M4 8 H8 L10 5 H14 L16 8 H20 V19 H4 Z M12 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  hiking: 'M8 21 L10 13 L7 9 L12 4 L16 8 L14 13 L16 21 M10 13 H14',
  wellness: 'M12 21 C7 16 5 13 5 9a4 4 0 0 1 7-2 M12 21 C17 16 19 13 19 9a4 4 0 0 0-7-2',
};

export default function VibeIcon({ name }: { name: string }) {
  const d = PATHS[name];
  if (!d) return null;
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ display: 'block', flexShrink: 0 }}
    >
      <path d={d} />
    </svg>
  );
}
