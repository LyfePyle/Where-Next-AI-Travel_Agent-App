// Where Next — sample itinerary pages

export type ItineraryStop = {
  name: string;
  country: string;
  nights: number;
  summary: string;
  highlights: string[];
  tip: string;
};

export type ItineraryDay = { days: string; title: string; text: string };

export type SampleItinerary = {
  slug: string;
  title: string;
  seoTitle: string;
  metaDescription: string;
  kicker: string;
  intro: string;
  totalNights: number;
  bestTime: string;
  bestFor: string[];
  gettingAround: string;
  stops: ItineraryStop[];
  dayByDay: ItineraryDay[];
  pinHeadlines: string[];
  isOwnTrip?: boolean;
};

export const sampleItineraries: SampleItinerary[] = [
  {
    slug: 'indonesia-bali-borneo-sulawesi-4-weeks',
    title: '4 Weeks in Indonesia: Bali, Borneo Orangutans & Sulawesi Diving',
    seoTitle: '4-Week Indonesia Itinerary: Bali, Borneo & Sulawesi',
    metaDescription:
      'Our real 4-week Indonesia route: Bali beaches and rice terraces, manta dives off Lembongan, a Borneo river cruise with wild orangutans, and Bunaken\'s reef walls.',
    kicker: 'Our route · 27 nights',
    intro:
      'This is the trip that started Where Next. We spent about a month across three very different parts of Indonesia: Bali for surf, temples and rice terraces, Borneo for a slow boat up a jungle river to see wild orangutans, and North Sulawesi for tarsiers and some of the best wall diving we\'ve seen. Planning it took a spreadsheet and a lot of re-prompting. Now you can start from our route and change whatever you like.',
    totalNights: 27,
    bestTime: 'June to September (dry season across all three regions)',
    bestFor: ['Diving', 'Wildlife', 'Beaches', 'Couples'],
    gettingAround:
      'Fast boat between Bali and Nusa Lembongan (about 30–45 minutes). Bali to Pangkalan Bun (Borneo) and Pangkalan Bun to Manado (Sulawesi) are domestic flights that usually connect through Jakarta, so book both early.',
    isOwnTrip: true,
    stops: [
      {
        name: 'Uluwatu',
        country: 'Indonesia',
        nights: 4,
        summary: 'Clifftop temples and surf on Bali\'s southern tip, a calm first stop after the long flight.',
        highlights: ['Uluwatu Temple at sunset with the Kecak fire dance', 'Padang Padang and Bingin beaches', 'Clifftop beach clubs'],
        tip: 'Get to the temple an hour before sunset for a seat at the Kecak dance, and keep sunglasses in a bag: the monkeys grab them.',
      },
      {
        name: 'Ubud',
        country: 'Indonesia',
        nights: 3,
        summary: 'Bali\'s green, cultural centre: rice terraces, jungle gorges and temples.',
        highlights: ['Tegallalang rice terraces early in the morning', 'Campuhan Ridge walk', 'Tirta Empul water temple'],
        tip: 'Leave a day unplanned. Ubud is best on foot and by scooter, wandering between cafés and temples.',
      },
      {
        name: 'Nusa Lembongan',
        country: 'Indonesia',
        nights: 4,
        summary: 'A small island off Bali with clear water, mangroves and manta rays.',
        highlights: ['Manta Point dive or snorkel off Nusa Penida', 'Devil\'s Tear at sunset', 'Mangrove forest by kayak', 'Yellow Bridge to Nusa Ceningan'],
        tip: 'A great place to learn to dive. We got our Open Water certification in Bali on this trip, then saved the bigger dives for Bunaken.',
      },
      {
        name: 'Canggu',
        country: 'Indonesia',
        nights: 3,
        summary: 'Surf, cafés and sunsets before heading to Borneo.',
        highlights: ['Echo Beach and Batu Bolong surf', 'Tanah Lot temple at sunset', 'Café and beach-club hopping'],
        tip: 'Stay near Batu Bolong to walk to the beach; Canggu traffic is slow.',
      },
      {
        name: 'Tanjung Puting National Park',
        country: 'Indonesia',
        nights: 5,
        summary: 'A slow wooden klotok boat up the Sekonyer River into Borneo\'s jungle to see wild orangutans.',
        highlights: ['Sleeping on the klotok deck under the stars', 'Orangutan feeding stations including Camp Leakey', 'Proboscis monkeys along the river at dusk'],
        tip: 'Spend one night in Kumai or Pangkalan Bun first. Good klotok operators book up months ahead for June–August.',
      },
      {
        name: 'Tangkoko',
        country: 'Indonesia',
        nights: 3,
        summary: 'Rainforest at the tip of North Sulawesi, home to tiny tarsiers and black crested macaques.',
        highlights: ['Spectral tarsiers leaving their trees at dusk', 'Troops of black crested macaques', 'Hornbills'],
        tip: 'Go with a park ranger on a dawn walk and a dusk walk; that\'s when the animals are out.',
      },
      {
        name: 'Bunaken',
        country: 'Indonesia',
        nights: 5,
        summary: 'A marine park island famous for steep reef walls and turtles on almost every dive.',
        highlights: ['Wall dives at Lekuan and Fukui', 'Green turtles', 'Snorkelling straight off the reef'],
        tip: 'Book a dive resort that includes boat dives; five nights gives you time for 8–10 dives without rushing.',
      },
    ],
    dayByDay: [
      { days: 'Days 1–4', title: 'Uluwatu', text: 'Land in Denpasar and head south. Beaches by day, Kecak dance at Uluwatu Temple for sunset.' },
      { days: 'Days 5–7', title: 'Ubud', text: 'Rice terraces at sunrise, Campuhan Ridge, Tirta Empul, and a free day to wander.' },
      { days: 'Days 8–11', title: 'Nusa Lembongan', text: 'Fast boat over. Manta dive, mangrove kayak, sunset at Devil\'s Tear.' },
      { days: 'Days 12–14', title: 'Canggu', text: 'Surf lesson or beach clubs, then Tanah Lot for a last Bali sunset.' },
      { days: 'Days 15–19', title: 'Borneo', text: 'Fly to Pangkalan Bun, one night in town, then four nights on a klotok in Tanjung Puting.' },
      { days: 'Days 20–22', title: 'Tangkoko', text: 'Fly to Manado, drive to Tangkoko for tarsiers and macaques.' },
      { days: 'Days 23–27', title: 'Bunaken', text: 'Five nights of diving and snorkelling, then fly home from Manado.' },
    ],
    pinHeadlines: [
      'Our 4-week Indonesia route (Bali → Borneo → Sulawesi)',
      'See wild orangutans in Borneo: how we planned it',
      'Bali is just the start: 3 islands, 1 month',
    ],
  },
  {
    slug: 'oaxaca-puerto-escondido-zipolite-2-weeks',
    title: '2 Weeks in Oaxaca, Mexico: Oaxaca City, Puerto Escondido & Zipolite',
    seoTitle: '2-Week Oaxaca Itinerary: Oaxaca City, Puerto Escondido & Zipolite',
    metaDescription:
      'A 2-week Mexico route through Oaxaca state: mole, mezcal and ruins in Oaxaca City, then surf in Puerto Escondido and slow beach days in Zipolite and Mazunte.',
    kicker: 'Food, surf, beach · 13 nights',
    intro:
      'One state, two very different halves. Start inland in Oaxaca City for mole, mezcal, markets and Zapotec ruins, then drop down to the Pacific coast for surf in Puerto Escondido and the slow, barefoot beach towns of Zipolite and Mazunte.',
    totalNights: 13,
    bestTime: 'November to April (dry season)',
    bestFor: ['Food', 'Beaches', 'Surf', 'Couples'],
    gettingAround:
      'Fly into Oaxaca (usually via Mexico City). Oaxaca to Puerto Escondido is a short flight or a long, winding mountain drive (around 6–7 hours by shuttle). Zipolite is about an hour by car or colectivo from Puerto Escondido, and you can fly home from Huatulco, about 45 minutes away.',
    stops: [
      {
        name: 'Oaxaca',
        country: 'Mexico',
        nights: 5,
        summary: 'A colourful colonial city famous for mole, mezcal, markets and nearby ruins.',
        highlights: ['Monte Albán ruins', 'Hierve el Agua\'s \'petrified waterfalls\'', 'Mercado 20 de Noviembre\'s grill hall', 'A mezcal tasting at a village palenque', 'A Oaxacan cooking class'],
        tip: 'Combine Hierve el Agua, a mezcal distillery and the Tule tree in one day trip.',
      },
      {
        name: 'Puerto Escondido',
        country: 'Mexico',
        nights: 4,
        summary: 'A laid-back surf town with beaches for every level, from big waves to first lessons.',
        highlights: ['Watching big-wave surfers at Zicatela', 'Beginner lessons at La Punta', 'Bioluminescent lagoon at Manialtepec', 'Sunset at Playa Carrizalillo'],
        tip: 'Zicatela is for experts only. Learn at La Punta or Carrizalillo instead.',
      },
      {
        name: 'Zipolite',
        country: 'Mexico',
        nights: 4,
        summary: 'A bohemian, clothing-optional beach town, with quieter Mazunte and San Agustinillo next door.',
        highlights: ['Sunset from Punta Cometa in Mazunte', 'Beach-hopping to San Agustinillo and Mazunte', 'Boat trip to see dolphins and, in season, whales and turtles', 'Mexico\'s turtle centre in Mazunte'],
        tip: 'Zipolite\'s waves and currents are strong, so swim at calmer San Agustinillo. Stay in Mazunte if you\'d rather skip the clothing-optional scene.',
      },
    ],
    dayByDay: [
      { days: 'Days 1–5', title: 'Oaxaca City', text: 'Monte Albán, a market lunch, a mezcal day trip to Hierve el Agua, and a cooking class.' },
      { days: 'Days 6–9', title: 'Puerto Escondido', text: 'Fly to the coast. Surf lessons, beach days and a night tour of the bioluminescent lagoon.' },
      { days: 'Days 10–13', title: 'Zipolite & Mazunte', text: 'Hammock days, sunset at Punta Cometa, a boat trip, then fly home from Huatulco.' },
    ],
    pinHeadlines: [
      '2 weeks in Oaxaca: mezcal, mole and empty beaches',
      'Oaxaca → Puerto Escondido → Zipolite',
      'Mexico\'s best-kept beach route',
    ],
  },
  {
    slug: 'thailand-bangkok-chiang-mai-phuket-krabi-koh-lanta-2-weeks',
    title: '2 Weeks in Thailand: Bangkok, Chiang Mai, Phuket, Krabi & Koh Lanta',
    seoTitle: '2-Week Thailand Itinerary: Bangkok, Chiang Mai, Phuket & Krabi',
    metaDescription:
      'A 2-week Thailand route: Bangkok temples, Chiang Mai\'s mountains, Phuket\'s beaches and Phang Nga Bay, Krabi\'s cliffs, and slow days on Koh Lanta.',
    kicker: 'Temples, mountains, islands · 14 nights',
    intro:
      'The classic first Thailand trip. A few days of Bangkok energy, the cooler mountains and old temples of Chiang Mai, then down the Andaman coast by ferry: Phuket\'s beaches and Phang Nga Bay, Krabi\'s limestone cliffs, and a quieter island to finish.',
    totalNights: 14,
    bestTime: 'November to March (cooler and dry; best for the Andaman coast)',
    bestFor: ['First trip to Asia', 'Beaches', 'Food', 'Couples'],
    gettingAround:
      'Fly Bangkok to Chiang Mai (about 1 hour 15 minutes), then Chiang Mai to Phuket. From Phuket, ferries run to Ao Nang in Krabi (about 2 hours, or via Koh Phi Phi). Krabi to Koh Lanta is about 2–3 hours by minivan and car ferry. Fly home from Krabi or Phuket.',
    stops: [
      {
        name: 'Bangkok',
        country: 'Thailand',
        nights: 3,
        summary: 'Golden temples, river boats and some of the best street food anywhere.',
        highlights: ['Grand Palace and Wat Pho', 'Wat Arun at sunset from across the river', 'Street food in Chinatown (Yaowarat)', 'A rooftop bar'],
        tip: 'Use the Chao Phraya express boats to hop between temples and skip the traffic. Shoulders and knees covered for the Grand Palace.',
      },
      {
        name: 'Chiang Mai',
        country: 'Thailand',
        nights: 3,
        summary: 'A relaxed northern city of old temples, mountains and night markets.',
        highlights: ['Doi Suthep temple above the city', 'An ethical elephant sanctuary (no riding)', 'Thai cooking class', 'Sunday Walking Street market'],
        tip: 'Choose an elephant sanctuary that doesn\'t offer rides or shows.',
      },
      {
        name: 'Phuket',
        country: 'Thailand',
        nights: 3,
        summary: 'Thailand\'s biggest island: beaches, a colourful old town, and boat trips into Phang Nga Bay.',
        highlights: ['Phang Nga Bay and James Bond Island by boat', 'Phuket Old Town\'s Sino-Portuguese streets', 'Big Buddha viewpoint', 'Kata or Kamala beach'],
        tip: 'Stay at Kata or Kamala for a calmer beach than Patong.',
      },
      {
        name: 'Krabi',
        country: 'Thailand',
        nights: 2,
        summary: 'Dramatic limestone cliffs, island-hopping and Railay\'s beaches.',
        highlights: ['Longtail boat to Railay Beach', 'Four Islands tour', 'Rock climbing or kayaking at Railay'],
        tip: 'Stay in Ao Nang for boats and restaurants, or on Railay itself for quiet evenings after the day-trippers leave.',
      },
      {
        name: 'Koh Lanta',
        country: 'Thailand',
        nights: 3,
        summary: 'A long, laid-back island with quiet beaches and great sunsets.',
        highlights: ['Snorkel trip to Koh Rok', 'Lanta Old Town', 'Sunset on Long Beach or Klong Nin', 'Mu Ko Lanta National Park'],
        tip: 'Rent a scooter to reach the quieter southern beaches.',
      },
    ],
    dayByDay: [
      { days: 'Days 1–3', title: 'Bangkok', text: 'Grand Palace and Wat Pho, a river-boat afternoon, Chinatown street food at night.' },
      { days: 'Days 4–6', title: 'Chiang Mai', text: 'Old City temples, Doi Suthep, an elephant sanctuary day and a cooking class.' },
      { days: 'Days 7–9', title: 'Phuket', text: 'Beach day, a Phang Nga Bay boat trip, Old Town and Big Buddha.' },
      { days: 'Days 10–11', title: 'Krabi', text: 'Ferry to Ao Nang, Railay by longtail, kayaking under the cliffs.' },
      { days: 'Days 12–14', title: 'Koh Lanta', text: 'Beach days, a Koh Rok snorkel trip, sunsets, then fly home via Krabi.' },
    ],
    pinHeadlines: [
      'The perfect 2 weeks in Thailand',
      'Bangkok → Chiang Mai → Phuket → Krabi → Koh Lanta',
      'First time in Thailand? Start with this route',
    ],
  },
  {
    slug: 'new-york-city-4-days',
    title: '4 Days in New York City: A First-Timer\'s Itinerary',
    seoTitle: '4 Days in New York City: First-Timer\'s Itinerary',
    metaDescription:
      'A 4-day New York City itinerary grouped by neighbourhood so you walk more and ride less: Lower Manhattan, Central Park, the High Line, Brooklyn and more.',
    kicker: 'City break · 4 nights',
    intro:
      'New York is easiest one neighbourhood at a time. Each day below stays in one part of the city, so you spend your time walking and eating instead of crossing town on the subway.',
    totalNights: 4,
    bestTime: 'April to June and September to early November',
    bestFor: ['City break', 'First visit', 'Food', 'Walking'],
    gettingAround:
      'Walk and use the subway; tap a contactless card or phone at the turnstile. A taxi or train from JFK or Newark gets you into Manhattan.',
    stops: [
      {
        name: 'New York City',
        country: 'United States',
        nights: 4,
        summary: 'Four days, four neighbourhoods, and the views everyone comes for.',
        highlights: ['Brooklyn Bridge walk', 'Central Park and the Met', 'The High Line and Chelsea Market', 'Free Staten Island Ferry past the Statue of Liberty'],
        tip: 'Take the free Staten Island Ferry for Statue of Liberty and skyline views without a tour ticket.',
      },
    ],
    dayByDay: [
      { days: 'Day 1', title: 'Lower Manhattan', text: '9/11 Memorial, Wall Street, the Staten Island Ferry, then walk the Brooklyn Bridge to DUMBO for skyline views at sunset.' },
      { days: 'Day 2', title: 'Midtown & Central Park', text: 'Grand Central, Rockefeller Center or another observation deck, then an afternoon in Central Park and the Met.' },
      { days: 'Day 3', title: 'West Side & the Village', text: 'Walk the High Line, eat at Chelsea Market, then wander Greenwich Village and SoHo.' },
      { days: 'Day 4', title: 'Brooklyn', text: 'Williamsburg\'s shops and food, a weekend market if it\'s on, and one last view from the waterfront.' },
    ],
    pinHeadlines: [
      '4 days in NYC, one neighbourhood at a time',
      'First time in New York? Save this itinerary',
      'NYC on foot: a 4-day plan',
    ],
  },
  {
    slug: 'budapest-bratislava-vienna-10-days',
    title: '10 Days in Central Europe: Budapest, Bratislava & Vienna by Train',
    seoTitle: 'Budapest, Bratislava & Vienna: 10-Day Itinerary by Train',
    metaDescription:
      'Three capitals on the Danube in 10 days, all linked by short train rides: thermal baths in Budapest, a small old town in Bratislava, and palaces and cafés in Vienna.',
    kicker: 'Three capitals by train · 10 nights',
    intro:
      'Three capitals on the same river, each a short train ride from the next. Budapest has thermal baths and ruin bars, Bratislava a small old town you can see in a day, and Vienna palaces, coffee houses and concert halls.',
    totalNights: 10,
    bestTime: 'May to June and September to October; December for Christmas markets',
    bestFor: ['Train travel', 'Couples', 'History', 'Food & wine'],
    gettingAround:
      'Train the whole way: Budapest to Bratislava is about 2.5 hours, and Bratislava to Vienna about 1 hour. No car needed.',
    stops: [
      {
        name: 'Budapest',
        country: 'Hungary',
        nights: 4,
        summary: 'Grand architecture on both banks of the Danube, thermal baths and lively ruin bars.',
        highlights: ['Széchenyi or Gellért thermal baths', 'Parliament and a Danube cruise at night', 'Buda Castle and Fisherman\'s Bastion', 'Ruin bars in the Jewish Quarter'],
        tip: 'Do Fisherman\'s Bastion early in the morning before the crowds.',
      },
      {
        name: 'Bratislava',
        country: 'Slovakia',
        nights: 2,
        summary: 'A compact, relaxed old town with a castle above the river.',
        highlights: ['Old Town and St. Martin\'s Cathedral', 'Bratislava Castle', 'Devín Castle ruins', 'Slovak food and local wine'],
        tip: 'Two nights is plenty. Use the second day for Devín Castle or a vineyard trip.',
      },
      {
        name: 'Vienna',
        country: 'Austria',
        nights: 4,
        summary: 'Imperial palaces, coffee-house culture and world-class music.',
        highlights: ['Schönbrunn Palace', 'Coffee and cake at a classic café', 'St. Stephen\'s Cathedral', 'An evening at the opera or a concert'],
        tip: 'Standing-room opera tickets are sold on the day for a few euros.',
      },
    ],
    dayByDay: [
      { days: 'Days 1–4', title: 'Budapest', text: 'Castle District, Parliament, a thermal bath afternoon, a night cruise and ruin bars.' },
      { days: 'Days 5–6', title: 'Bratislava', text: 'Train in, wander the Old Town, castle at sunset, Devín Castle the next day.' },
      { days: 'Days 7–10', title: 'Vienna', text: 'Schönbrunn, the museums, café afternoons and a night at the opera before flying home.' },
    ],
    pinHeadlines: [
      '3 capitals, 10 days, no car',
      'Budapest → Bratislava → Vienna by train',
      'The easiest Central Europe trip',
    ],
  },
  {
    slug: 'paris-swiss-alps-italy-2-weeks',
    title: '2 Weeks in Europe: Paris, the Swiss Alps, Venice, Florence & Rome',
    seoTitle: '2-Week Europe Itinerary: Paris, Swiss Alps & Italy by Train',
    metaDescription:
      'A first-timer\'s 2-week Europe route by train: Paris, the Swiss Alps around Interlaken, then Venice, Florence and Rome. Day by day, with tips.',
    kicker: 'Classic first trip · 14 nights',
    intro:
      'The big first Europe trip, without trying to see ten countries. Start in Paris, take the train into the Swiss Alps for a few days of mountains and lakes, then head south through Italy from Venice to Rome.',
    totalNights: 14,
    bestTime: 'May to June and September',
    bestFor: ['First trip to Europe', 'Train travel', 'Mountains', 'Couples'],
    gettingAround:
      'Train throughout. Paris to Interlaken is about 5–6 hours via Basel; Interlaken to Venice about 6 hours via Milan; then Venice to Florence (about 2 hours) and Florence to Rome (about 1.5 hours).',
    stops: [
      {
        name: 'Paris',
        country: 'France',
        nights: 4,
        summary: 'Museums, cafés and evening walks along the Seine.',
        highlights: ['Eiffel Tower and a Seine cruise', 'The Louvre or Musée d\'Orsay', 'Montmartre', 'A day trip to Versailles'],
        tip: 'Book Louvre and Eiffel Tower tickets online for a set time slot.',
      },
      {
        name: 'Interlaken',
        country: 'Switzerland',
        nights: 3,
        summary: 'A base between two lakes for the Jungfrau region\'s peaks and valleys.',
        highlights: ['Lauterbrunnen valley\'s waterfalls', 'Harder Kulm viewpoint', 'Mountain trains to Grindelwald or Mürren', 'A boat on Lake Brienz'],
        tip: 'Check the mountain webcams before buying summit tickets; clouds can hide the views completely.',
      },
      {
        name: 'Venice',
        country: 'Italy',
        nights: 2,
        summary: 'Canals, bridges and quiet back streets once the day-trippers leave.',
        highlights: ['St. Mark\'s Square early in the morning', 'Getting lost in Cannaregio', 'Vaporetto ride down the Grand Canal', 'Murano and Burano'],
        tip: 'Staying overnight is the trick: Venice is calmest early and late.',
      },
      {
        name: 'Florence',
        country: 'Italy',
        nights: 2,
        summary: 'Renaissance art, the Duomo and Tuscan food.',
        highlights: ['Climb the Duomo', 'The Uffizi', 'Sunset at Piazzale Michelangelo', 'A Chianti wine day trip'],
        tip: 'Duomo climbs and the Uffizi need booked time slots.',
      },
      {
        name: 'Rome',
        country: 'Italy',
        nights: 3,
        summary: 'Ancient ruins, piazzas and pasta to end the trip.',
        highlights: ['Colosseum and Roman Forum', 'Vatican Museums and St. Peter\'s', 'Trevi Fountain and the Pantheon', 'Dinner in Trastevere'],
        tip: 'Go to the Trevi Fountain early in the morning or late at night to avoid the crowds.',
      },
    ],
    dayByDay: [
      { days: 'Days 1–4', title: 'Paris', text: 'Eiffel Tower, a museum day, Montmartre, and Versailles as a day trip.' },
      { days: 'Days 5–7', title: 'Swiss Alps', text: 'Train to Interlaken, Lauterbrunnen\'s waterfalls, a mountain day, a lake cruise.' },
      { days: 'Days 8–9', title: 'Venice', text: 'Grand Canal by vaporetto, St. Mark\'s early, Burano in the afternoon.' },
      { days: 'Days 10–11', title: 'Florence', text: 'Duomo, Uffizi, sunset at Piazzale Michelangelo.' },
      { days: 'Days 12–14', title: 'Rome', text: 'Colosseum, Vatican, an evening in Trastevere, then fly home.' },
    ],
    pinHeadlines: [
      'The perfect first 2 weeks in Europe',
      'Paris → Swiss Alps → Italy by train',
      '4 countries\' worth of Europe in 14 days, no flights',
    ],
  },
  {
    slug: 'tofino-weekend-3-days',
    title: 'A Tofino Weekend: 3 Days of Surf, Storms & Wild Beaches',
    seoTitle: 'Tofino Weekend Itinerary: 3 Days on Vancouver Island',
    metaDescription:
      'A 2-night Tofino itinerary: long sandy beaches, beginner surf lessons, storm watching in winter, rainforest trails and the best way to get there from Vancouver.',
    kicker: 'Weekend · 2 nights',
    intro:
      'Tofino sits at the end of the road on Vancouver Island\'s wild west coast, with long sandy beaches, old-growth rainforest and some of the best surf in Canada. Two nights is enough to surf, walk the beaches and watch a sunset, or a winter storm, roll in off the Pacific.',
    totalNights: 2,
    bestTime: 'June to September for beaches and surf; November to February for storm watching',
    bestFor: ['Weekend', 'Surf', 'Nature', 'Couples'],
    gettingAround:
      'From Vancouver, take the BC Ferries from Horseshoe Bay to Nanaimo, then drive about 3 hours across the island on Highway 4. Short flights and floatplanes also run from Vancouver. In town, a car or bike gets you between beaches.',
    stops: [
      {
        name: 'Tofino',
        country: 'Canada',
        nights: 2,
        summary: 'A laid-back surf town between the rainforest and the open Pacific.',
        highlights: ['Long Beach in Pacific Rim National Park Reserve', 'A beginner surf lesson at Cox Bay or Chesterman', 'Rainforest boardwalk trails', 'Whale-watching or a boat to Hot Springs Cove'],
        tip: 'Book a surf lesson with a wetsuit included: the water is cold all year, even in summer.',
      },
    ],
    dayByDay: [
      { days: 'Day 1', title: 'Get there & sunset', text: 'Ferry and drive (or fly) in. Check in and catch sunset on Chesterman Beach.' },
      { days: 'Day 2', title: 'Surf & rainforest', text: 'Morning surf lesson, lunch in town, an afternoon rainforest walk, and dinner with an ocean view.' },
      { days: 'Day 3', title: 'Beaches & home', text: 'Walk Long Beach or take a whale-watching trip, then head back to Vancouver.' },
    ],
    pinHeadlines: [
      'The perfect Tofino weekend',
      '3 days of surf and storms on Vancouver Island',
      'Tofino in 2 nights: beaches, rainforest and surf',
    ],
  },
  {
    slug: 'lisbon-sintra-5-days',
    title: '5 Days in Lisbon & Sintra: Trams, Tiles & Fairytale Palaces',
    seoTitle: 'Lisbon & Sintra Itinerary: 5 Days in Portugal',
    metaDescription:
      'A 5-night Lisbon and Sintra itinerary: Alfama\'s hills, Belém\'s custard tarts, sunset viewpoints, then Sintra\'s colourful palaces and the cliffs at Cabo da Roca.',
    kicker: 'Short break · 5 nights',
    intro:
      'Lisbon is built on hills over the Tagus River, with tiled buildings, old trams and viewpoints around every corner. Spend three nights in the city, then two in Sintra, so you can see its palaces early before the day-trip crowds arrive.',
    totalNights: 5,
    bestTime: 'April to June and September to October',
    bestFor: ['Short break', 'Food', 'History', 'Couples'],
    gettingAround:
      'Walk, ride the trams and use the metro in Lisbon. Trains from Rossio station reach Sintra in about 40 minutes. In Sintra, local buses link the palaces.',
    stops: [
      {
        name: 'Lisbon',
        country: 'Portugal',
        nights: 3,
        summary: 'A hilly, sunny capital of tiled streets, viewpoints and seafood.',
        highlights: ['Alfama and the castle walls', 'Belém: Jerónimos Monastery and custard tarts', 'Sunset at a miradouro viewpoint', 'LX Factory and the riverside'],
        tip: 'Ride Tram 28 early in the morning before it fills up, or walk the route instead.',
      },
      {
        name: 'Sintra',
        country: 'Portugal',
        nights: 2,
        summary: 'A forested hill town full of palaces, gardens and castles.',
        highlights: ['Pena Palace', 'Quinta da Regaleira\'s initiation well', 'Moorish Castle walls', 'Cliffs at Cabo da Roca'],
        tip: 'Book Pena Palace for the first time slot of the day; by late morning the queues are long.',
      },
    ],
    dayByDay: [
      { days: 'Days 1–3', title: 'Lisbon', text: 'Alfama and the castle, a Belém day, then a miradouro sunset and a fado evening.' },
      { days: 'Days 4–5', title: 'Sintra', text: 'Train to Sintra, Pena Palace and Quinta da Regaleira, then the coast at Cabo da Roca.' },
    ],
    pinHeadlines: [
      '5 days in Lisbon & Sintra',
      'Lisbon trams, tiles and Sintra\'s fairytale palaces',
      'The perfect short break in Portugal',
    ],
  },
  {
    slug: 'amalfi-coast-sorrento-positano-1-week',
    title: '1 Week on the Amalfi Coast: Sorrento, Positano & Amalfi',
    seoTitle: 'Amalfi Coast Itinerary: 1 Week from Sorrento to Amalfi',
    metaDescription:
      'A 7-night Amalfi Coast itinerary: Sorrento as a base for Capri and Pompeii, Positano\'s cliffside streets, the Path of the Gods hike, and Amalfi and Ravello.',
    kicker: 'Coast · 7 nights',
    intro:
      'Cliffside towns, lemon groves and boats on blue water. Start in Sorrento for easy day trips to Capri and Pompeii, then move along the coast to Positano and finish in Amalfi, with Ravello\'s gardens just above it.',
    totalNights: 7,
    bestTime: 'May to June and September (ferries run roughly April to October)',
    bestFor: ['Coast', 'Couples', 'Food', 'Hiking'],
    gettingAround:
      'Fly into Naples. Ferries link Sorrento, Positano and Amalfi in season, and SITA buses run along the coast road all year. Skip driving: the road is narrow and parking is scarce.',
    stops: [
      {
        name: 'Sorrento',
        country: 'Italy',
        nights: 3,
        summary: 'A cliff-top town and the easiest base for Capri and Pompeii.',
        highlights: ['Day trip to Capri', 'Pompeii by train', 'Sunset over the Bay of Naples', 'Limoncello and lemon groves'],
        tip: 'Take an early ferry to Capri and head straight up to Anacapri before the crowds arrive.',
      },
      {
        name: 'Positano',
        country: 'Italy',
        nights: 2,
        summary: 'Pastel houses stacked down the cliffs to a pebbly beach.',
        highlights: ['Spiaggia Grande', 'The Path of the Gods hike', 'Fornillo Beach', 'Dinner with a view of the town lit up'],
        tip: 'Hike the Path of the Gods from Bomerano down to Nocelle, then take the steps or a bus into Positano.',
      },
      {
        name: 'Amalfi',
        country: 'Italy',
        nights: 2,
        summary: 'The coast\'s historic town, with Ravello\'s gardens in the hills above.',
        highlights: ['Amalfi Cathedral', 'Villa Rufolo and Villa Cimbrone in Ravello', 'Boat trip along the coast', 'Atrani, the tiny town next door'],
        tip: 'Go up to Ravello in the late afternoon, when the day visitors leave and the light is best.',
      },
    ],
    dayByDay: [
      { days: 'Days 1–3', title: 'Sorrento', text: 'Arrive via Naples. A Capri day, a Pompeii day, and sunsets over the bay.' },
      { days: 'Days 4–5', title: 'Positano', text: 'Ferry along the coast. Beach time and the Path of the Gods hike.' },
      { days: 'Days 6–7', title: 'Amalfi & Ravello', text: 'Amalfi\'s cathedral and lanes, Ravello\'s gardens, a boat day, then fly home from Naples.' },
    ],
    pinHeadlines: [
      '1 week on the Amalfi Coast',
      'Sorrento → Positano → Amalfi without a car',
      'The Amalfi Coast itinerary you\'ll actually use',
    ],
  },
  {
    slug: 'japan-tokyo-hakone-kyoto-osaka-2-weeks',
    title: '2 Weeks in Japan: Tokyo, Hakone, Kyoto & Osaka',
    seoTitle: '2-Week Japan Itinerary: Tokyo, Hakone, Kyoto & Osaka',
    metaDescription:
      'A first-timer\'s 2-week Japan itinerary: Tokyo\'s neighbourhoods, hot springs and Mount Fuji views in Hakone, Kyoto\'s temples, and street food in Osaka with a day in Nara.',
    kicker: 'First trip to Japan · 14 nights',
    intro:
      'The classic first route through Japan, all by train. Big-city energy in Tokyo, a night or two in a hot-spring inn in Hakone, temples and gardens in Kyoto, and Osaka\'s food streets to finish, with an easy day trip to Nara\'s deer park.',
    totalNights: 14,
    bestTime: 'Late March to early April for cherry blossoms; October to November for autumn colours',
    bestFor: ['First trip to Asia', 'Food', 'Culture', 'Train travel'],
    gettingAround:
      'Trains the whole way: the Shinkansen to Odawara for Hakone, then on to Kyoto, and a short local train from Kyoto to Osaka. Use an IC card for city trains, and compare a JR Pass with single tickets for your exact route.',
    stops: [
      {
        name: 'Tokyo',
        country: 'Japan',
        nights: 5,
        summary: 'A huge, safe, endlessly varied city, best explored one neighbourhood at a time.',
        highlights: ['Shibuya Crossing and Harajuku', 'Senso-ji temple in Asakusa', 'Tsukiji Outer Market', 'Shinjuku at night'],
        tip: 'Group each day by area: Asakusa and Ueno one day, Shibuya and Harajuku another.',
      },
      {
        name: 'Hakone',
        country: 'Japan',
        nights: 2,
        summary: 'Hot springs, lake views and, on clear days, Mount Fuji.',
        highlights: ['A night in a ryokan with an onsen', 'Lake Ashi boat', 'Owakudani volcanic valley', 'Hakone Open-Air Museum'],
        tip: 'Mount Fuji hides behind cloud a lot; mornings give you the best chance of seeing it.',
      },
      {
        name: 'Kyoto',
        country: 'Japan',
        nights: 4,
        summary: 'Temples, shrines, gardens and old wooden streets.',
        highlights: ['Fushimi Inari\'s red gates', 'Kiyomizu-dera and Higashiyama', 'Arashiyama bamboo grove', 'Gion in the evening'],
        tip: 'Start at Fushimi Inari or Arashiyama right after sunrise to have them almost to yourself.',
      },
      {
        name: 'Osaka',
        country: 'Japan',
        nights: 3,
        summary: 'Japan\'s food capital, loud and friendly, with Nara an easy day trip.',
        highlights: ['Dotonbori street food', 'Osaka Castle', 'Kuromon Market', 'Day trip to Nara\'s deer park and Todai-ji'],
        tip: 'Fly home from Kansai Airport (KIX), which is closer to Osaka than flying back from Tokyo.',
      },
    ],
    dayByDay: [
      { days: 'Days 1–5', title: 'Tokyo', text: 'Asakusa and Ueno, Shibuya and Harajuku, Tsukiji, a day trip or museum, and Shinjuku at night.' },
      { days: 'Days 6–7', title: 'Hakone', text: 'Train to Hakone, ryokan and onsen, Lake Ashi and Owakudani.' },
      { days: 'Days 8–11', title: 'Kyoto', text: 'Fushimi Inari, Kiyomizu-dera, Arashiyama, and an evening walk through Gion.' },
      { days: 'Days 12–14', title: 'Osaka & Nara', text: 'Dotonbori, the castle, a Nara day trip, then fly home from Kansai.' },
    ],
    pinHeadlines: [
      'The perfect first 2 weeks in Japan',
      'Tokyo → Hakone → Kyoto → Osaka by train',
      'Japan itinerary: temples, hot springs and street food',
    ],
  },
  {
    slug: 'turkey-istanbul-cappadocia-antalya-ephesus-2-weeks',
    title: '2 Weeks in Turkey: Istanbul, Cappadocia, the Coast & Ephesus',
    seoTitle: '2-Week Turkey Itinerary: Istanbul, Cappadocia & Ephesus',
    metaDescription:
      'A 2-week Turkey itinerary: Istanbul\'s mosques and bazaars, hot-air balloons over Cappadocia, beaches in Antalya, Pamukkale\'s white terraces, and the ruins of Ephesus.',
    kicker: 'Culture & coast · 14 nights',
    intro:
      'Turkey packs a lot into two weeks: a city on two continents, fairy chimneys and balloons in Cappadocia, Mediterranean beaches, white travertine terraces and one of the best-preserved ancient cities anywhere. This loop ends near Izmir, so you don\'t backtrack.',
    totalNights: 14,
    bestTime: 'April to June and September to October',
    bestFor: ['Culture', 'History', 'Beaches', 'Couples'],
    gettingAround:
      'Fly Istanbul to Cappadocia (Kayseri or Nevşehir), then fly or take an overnight bus to Antalya. Buses link Antalya, Pamukkale and Selçuk (about 3–4 hours each), and Selçuk is about an hour from Izmir airport for the flight home.',
    stops: [
      {
        name: 'Istanbul',
        country: 'Turkey',
        nights: 4,
        summary: 'A city on two continents, full of mosques, bazaars and ferries.',
        highlights: ['Hagia Sophia and the Blue Mosque', 'Topkapı Palace', 'Grand Bazaar and Spice Bazaar', 'A Bosphorus ferry ride'],
        tip: 'Use the public ferries to cross the Bosphorus for a fraction of the price of a cruise.',
      },
      {
        name: 'Göreme',
        country: 'Turkey',
        nights: 3,
        summary: 'The heart of Cappadocia: fairy chimneys, cave hotels and valleys to hike.',
        highlights: ['Sunrise hot-air balloon flight', 'Göreme Open-Air Museum', 'Hiking Rose and Love valleys', 'A night in a cave hotel'],
        tip: 'Book your balloon for your first morning: flights get cancelled in wind, and that leaves spare mornings to rebook.',
      },
      {
        name: 'Antalya',
        country: 'Turkey',
        nights: 3,
        summary: 'A Mediterranean city with an old harbour, beaches and nearby ruins.',
        highlights: ['Kaleiçi old town and harbour', 'Konyaaltı Beach', 'Düden Waterfalls', 'Day trip to ancient Perge or Aspendos'],
        tip: 'Stay in or near Kaleiçi to walk to the harbour, restaurants and old-town lanes.',
      },
      {
        name: 'Pamukkale',
        country: 'Turkey',
        nights: 1,
        summary: 'White travertine terraces above the ruins of ancient Hierapolis.',
        highlights: ['Walking the travertines barefoot', 'Hierapolis ruins and theatre', 'Swimming in Cleopatra\'s Pool', 'Sunset over the terraces'],
        tip: 'Stay overnight and walk the terraces at sunset or early morning, after the tour buses leave.',
      },
      {
        name: 'Selçuk',
        country: 'Turkey',
        nights: 3,
        summary: 'A relaxed town beside the ancient city of Ephesus.',
        highlights: ['Ephesus and the Library of Celsus', 'The Terrace Houses', 'Şirince village', 'The Temple of Artemis site'],
        tip: 'Enter Ephesus at opening time and walk downhill from the upper gate to the Library of Celsus.',
      },
    ],
    dayByDay: [
      { days: 'Days 1–4', title: 'Istanbul', text: 'Hagia Sophia, Topkapı, the bazaars and a Bosphorus ferry.' },
      { days: 'Days 5–7', title: 'Cappadocia', text: 'Fly to Cappadocia: a sunrise balloon flight, valley hikes and a cave hotel.' },
      { days: 'Days 8–10', title: 'Antalya', text: 'Old town, beaches, waterfalls and a day at ancient Perge or Aspendos.' },
      { days: 'Day 11', title: 'Pamukkale', text: 'Bus inland, walk the travertines at sunset and explore Hierapolis.' },
      { days: 'Days 12–14', title: 'Selçuk & Ephesus', text: 'Ephesus at opening time, Şirince village, then fly home from Izmir.' },
    ],
    pinHeadlines: [
      'The perfect 2 weeks in Turkey',
      'Istanbul → Cappadocia → Antalya → Ephesus',
      'Hot-air balloons, bazaars and beaches: Turkey in 14 days',
    ],
  },
];

export function itineraryBySlug(slug: string): SampleItinerary | undefined {
  return sampleItineraries.find((item) => item.slug === slug);
}
