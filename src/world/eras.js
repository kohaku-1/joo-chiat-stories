// The five eras of Koon Seng Road. Order = the loop order of the time machine.
// Captions and facts come from research/katong-joo-chiat-heritage.md.
//
// Colour stays in every era: the street was never sepia. What changes is the
// paint (fresh lime-wash pastels in the 1930s, weathered paint in the 1980s,
// restored colours after 1993), the light, and who is out on the street.

export const ERA_SECONDS = 12;

export const ERAS = [
  {
    id: '2020s',
    label: '2020s',
    years: 'Today',
    title: 'Heritage Town',
    caption:
      'Singapore’s first Heritage Town (2011). Visitors come for the colours, but the kueh and the family stories are still here.',
    source: 'NHB; URA Historic East (2025)',
    walls: ['#8FD4B9', '#9CC6EC', '#F4A5C4', '#F6D27A', '#C8B6EA', '#F7AE88', '#6CC7A8', '#8BC8EE'],
    shutters: ['#2E7D74', '#3D6FA0', '#B8377A', '#2E7D74', '#7A4FB0'],
    trim: '#FFF8EC',
    tiles: ['#2E8C7E', '#E25C7A', '#F2C14E', '#3B6FB6'],
    weather: 0,
    sky: ['#7FBDEB', '#D6ECFA'],
    sun: '#FFF3DC',
    road: 'asphalt',
    lamps: 'modern',
  },
  {
    id: '1990s',
    label: '1990s',
    years: '1993–1999',
    title: 'Saved by conservation',
    caption:
      'On 23 July 1993 Joo Chiat became a conservation area. Facades are restored, not replaced; in 1999 No. 19 Koon Seng Road won a URA heritage award.',
    source: 'URA Joo Chiat Conservation Area; URA 19 Koon Seng Road',
    walls: ['#93D3B8', '#F2C9A0', '#F2A7C3', '#B9D8A4', '#9CC3E6', '#F4D68E', '#C9B8E4', '#F0B49C'],
    shutters: ['#2E7D74', '#3D6FA0', '#2E7D74', '#9C3D5E', '#3D6FA0'],
    trim: '#FFF6E6',
    tiles: ['#2E8C7E', '#D9546F', '#E8B93E', '#3B6FB6'],
    weather: 0.15,
    sky: ['#8EC4EA', '#DCEEF8'],
    sun: '#FFF0D2',
    road: 'asphalt',
    lamps: 'sodium',
  },
  {
    id: '1980s',
    label: '1980s',
    years: '1980–1989',
    title: 'Changing times',
    caption:
      'The sea has been reclaimed for Marine Parade and its new flats. Shopping centres change how people shop, and old coffee shops and bakeries begin to close.',
    source: 'URA Historic East (2025); NLB Marine Parade; BiblioAsia (2010)',
    walls: ['#A9D6C2', '#E9C9A6', '#E6B4C2', '#BFD8B0', '#B4CDE4', '#EDD69E', '#CDBFE0', '#E8BCA8'],
    shutters: ['#3F7A6E', '#6B4E3A', '#3F6A8E', '#8A4A5E', '#3F7A6E'],
    trim: '#F4EBDA',
    tiles: ['#3E8A7E', '#C9606F', '#D9AE4A', '#4570AA'],
    weather: 0.55,
    sky: ['#94C3E2', '#E2EEF2'],
    sun: '#FFEFD0',
    road: 'asphalt',
    lamps: 'sodium',
  },
  {
    id: '1960s',
    label: '1950s–60s',
    years: '1950–1969',
    title: 'Street life',
    caption:
      'Pushcart hawkers ply the streets, a bamboo “tok tok” calls out the noodle man, Nyonya kueh chang sells from a stall under a banyan tree, and Lunar New Year ends in firecrackers.',
    source: 'NHB Street Corner Heritage Galleries; Roots Memories Through the Decades',
    walls: ['#A8DCC4', '#F3D9A4', '#AFCDEB', '#F2B9C6', '#C6E0A8', '#F5E1A8', '#B9E0DA', '#F1C49E'],
    shutters: ['#2F6B57', '#7A4630', '#2F6B57', '#34628A', '#7A4630'],
    trim: '#FFF4E0',
    tiles: ['#2E8C7E', '#D9546F', '#E8B93E', '#3B6FB6'],
    weather: 0.3,
    sky: ['#86C0E6', '#F1E8D6'],
    sun: '#FFE9C4',
    dusk: ['#3A3F7A', '#F29A62'], // the minute ends at dusk: lanterns and firecrackers
    road: 'worn',
    lamps: 'pole',
  },
  {
    id: '1930s',
    label: '1930s',
    years: '1930–1939',
    title: 'The Peranakans arrive',
    caption:
      'Peranakan families move here from crowded Neil Road and Tanjong Pagar. In 1934 Lorong E East Coast is renamed Koon Seng Road. Rempah is pounded by hand.',
    source: 'URA Historic East (2025); URA 19 Koon Seng Road; NHB ICH',
    walls: ['#B5E2C8', '#F6E1A6', '#B7D7F0', '#F7C3CC', '#D2E8B0', '#F8E6BC', '#C2E6E0', '#F5CDA6'],
    shutters: ['#2F6B57', '#2F6B57', '#34628A', '#7A4630', '#2F6B57'],
    trim: '#FFFAEE',
    tiles: ['#2E8C7E', '#D9546F', '#E8B93E', '#3B6FB6'],
    weather: 0.05,
    sky: ['#8CC6EA', '#F4EBD8'],
    sun: '#FFF0D0',
    road: 'laterite',
    lamps: 'lantern',
  },
];

// Facts shown when a person or scene is tapped. Short; source after each.
export const FACTS = {
  rempah: {
    title: 'Pounding rempah',
    text: 'Rempah, the spice paste at the heart of Nyonya cooking, was pounded by hand in a stone batu lesong. Tradition says a mother-in-law could judge a bride by the sound.',
    source: 'NHB ICH: Peranakan Cuisine in Singapore',
  },
  steam: {
    title: 'Kueh over charcoal',
    text: 'Kueh were steamed or baked over charcoal. Pandan, coconut and gula melaka flavour most of them; butterfly pea flower turns them blue.',
    source: 'NHB ICH: Kueh',
  },
  angku: {
    title: 'Ang ku kueh',
    text: 'Pressed in carved wooden moulds, red tortoise-shaped ang ku kueh mark weddings and a baby’s first month. The tortoise stands for long life.',
    source: 'NHB ICH: Kueh',
  },
  tingkat: {
    title: 'The tingkat',
    text: 'Stacked tiffin carriers kept home-cooked dishes warm on the way to family and neighbours. Peranakan families were the first customers of shops like Kway Guan Huat Popiah (1938).',
    source: 'NHB Street Corner Heritage Galleries',
  },
  toktok: {
    title: '“Tok tok” noodles',
    text: 'After the war, noodle pushcarts plied Joo Chiat’s streets. A boy ran ahead striking a bamboo clapper, “tok tok”, so families knew the noodle man was coming.',
    source: 'NHB Street Corner Heritage Galleries (Fei Fei Wanton Noodle)',
  },
  kuehchang: {
    title: 'Kueh chang under a banyan tree',
    text: 'Kim Choo Kueh Chang began in 1945 as a stall under a banyan tree at Joo Chiat Place, selling Nyonya rice dumplings. The family still makes them by hand.',
    source: 'NHB Street Corner Heritage Galleries',
  },
  hawker: {
    title: 'Street food on foot',
    text: 'Hawkers from nearby Kampong Amber were known for mee rebus, nasi lemak and lontong, carried from street to street.',
    source: 'URA Historic East (2025)',
  },
  firecrackers: {
    title: 'Lunar New Year',
    text: 'Families set off firecrackers outside their homes and shops to welcome the new year. Red lanterns and visits to relatives followed.',
    source: 'Roots: Memories Through the Decades',
  },
  tokpanjang: {
    title: 'Tok panjang',
    text: 'For celebrations, Peranakan families laid out a tok panjang, a long table of dishes. Restaurants like Guan Hoe Soon (1953) cooked these feasts in family homes.',
    source: 'NHB Street Corner Heritage Galleries',
  },
  trishaw: {
    title: 'Getting around',
    text: 'By the 1920s, taxis, trishaws and several bus companies served Tanjong Katong, and new roads were built for the growing suburb.',
    source: 'URA Historic East (2025)',
  },
  play: {
    title: 'Street games',
    text: 'Children played in the lanes and front yards: kicking a feathered chapteh, tossing five stones, chasing bicycles.',
    source: 'Roots: Memories Through the Decades',
  },
  moving: {
    title: 'Moving out',
    text: 'Land reclamation from the 1960s to 1985 pushed the coast away, and Marine Parade’s new flats drew families out of the old houses.',
    source: 'NLB Marine Parade; URA Historic East (2025)',
  },
  tolet: {
    title: 'Rising rents',
    text: 'When rent control ended, rents rose and many old coffee shops and bakeries in Katong had to close.',
    source: 'BiblioAsia (2010): Chin Mee Chin',
  },
  restore: {
    title: 'Restored, not replaced',
    text: 'Under conservation rules, owners need permission before changing a facade. Craftsmen repair the plasterwork, shutters and tiles.',
    source: 'URA Joo Chiat Conservation Area',
  },
  award: {
    title: 'A heritage award',
    text: 'No. 19 Koon Seng Road won a URA Architectural Heritage Award in 1999 for its Straits Eclectic facade.',
    source: 'URA: 19 Koon Seng Road',
  },
  tourists: {
    title: 'These are homes',
    text: 'Many of these houses are still lived in. Admire them from the road, keep gates clear and ask before photographing people.',
    source: 'Team High5 field research (2026)',
  },
  workshop: {
    title: 'Kueh chang workshop',
    text: 'This Saturday: learn to fold and tie Nyonya rice dumplings with a heritage kueh chang maker.',
    source: 'Sample event',
    link: '/event/kueh-chang',
  },
  inside: {
    title: 'Step inside',
    text: 'Tap a front door to look inside a Peranakan family home of the 1930s.',
    source: 'Illustrative scene based on museum sources',
  },
};
