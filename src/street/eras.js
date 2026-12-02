// The five eras of the Koon Seng Road time machine. Order = loop order.
// Captions and facts are drawn from research/katong-joo-chiat-heritage.md.

export const ERA_SECONDS = 12;

export const ERAS = [
  {
    id: '2020s',
    paint: { sepia: 0.08, sat: 0.92 },
    label: '2020s',
    years: 'Today',
    title: 'Heritage Town',
    caption:
      'Singapore’s first Heritage Town (2011). Visitors come for the colours, but the kueh and the family stories are still here.',
    source: 'NHB; URA Historic East (2025)',
    walls: ['#93D3B8', '#9CC3E6', '#F2A7C3', '#F2D07C', '#C9B8E4', '#F3AE8A', '#6FC2A6', '#8EC5E8', '#F6C28B', '#B7D98B'],
    shutters: ['#2E7D74', '#3D6FA0', '#2E7D74', '#B8377A', '#2E7D74'],
    grime: 0,
    sat: 0,
    filter: 'saturate(1.08) contrast(1.02)',
    sky: ['#8FC4EA', '#D8ECF8'],
    road: 'asphalt',
    lamps: 'modern',
  },
  {
    id: '1990s',
    paint: { sepia: 0.16, sat: 0.85 },
    label: '1990s',
    years: '1993–1999',
    title: 'Saved by conservation',
    caption:
      'On 23 July 1993 Joo Chiat became a conservation area. Facades are restored, not replaced; in 1999 No. 19 Koon Seng Road won a URA heritage award.',
    source: 'URA Joo Chiat Conservation Area; URA 19 Koon Seng Road',
    walls: ['#93D3B8', '#C9C0AA', '#F2A7C3', '#BCC3B6', '#9CC3E6', '#CBB8A8', '#F2D07C', '#BFC7CB', '#C9B8E4', '#D0C29C'],
    shutters: ['#2E7D74', '#6E6A5E', '#3D6FA0', '#6E6A5E', '#2E7D74'],
    grime: 0.25,
    sat: 0.1,
    filter: 'saturate(0.95)',
    sky: ['#9CC8E6', '#E2EEF5'],
    road: 'asphalt',
    lamps: 'sodium',
  },
  {
    id: '1980s',
    paint: { sepia: 0.3, sat: 0.74 },
    label: '1980s',
    years: '1980–1989',
    title: 'Changing times',
    caption:
      'The sea has been reclaimed for Marine Parade and its new flats. Shopping centres change how people shop, and old coffee shops and bakeries begin to close.',
    source: 'URA Historic East (2025); NLB Marine Parade; BiblioAsia (2010)',
    walls: ['#CFC6B0', '#B9C2B0', '#C9B8A6', '#B8C4C8', '#D2C39A', '#C7B3B3', '#C2C9B4', '#CDBFA8', '#B5BDC2', '#C8BC9E'],
    shutters: ['#5E6A5E', '#6E5E4E', '#56636B', '#6B5B53', '#5E6A5E'],
    grime: 0.75,
    sat: 0.35,
    filter: 'saturate(0.78) contrast(0.96) sepia(0.08)',
    sky: ['#A9C6D8', '#E4E8E4'],
    road: 'asphalt',
    lamps: 'sodium',
  },
  {
    id: '1960s',
    paint: { sepia: 0.45, sat: 0.72 },
    label: '1950s–60s',
    years: '1950–1969',
    title: 'Street life',
    caption:
      'Pushcart hawkers ply the streets, a bamboo “tok tok” calls out the noodle man, Nyonya kueh chang sells from a stall under a banyan tree, and Lunar New Year ends in firecrackers.',
    source: 'NHB Street Corner Heritage Galleries; Roots Memories Through the Decades',
    walls: ['#DCCFB0', '#B8CDB0', '#E2C9A0', '#C9D6DC', '#E3C5C0', '#D5D7B8', '#CBD9C5', '#E6D2B0', '#C7CFD8', '#DDC8B8'],
    shutters: ['#2F5D50', '#5B3A2E', '#2F5D50', '#3D5A73', '#5B3A2E'],
    grime: 0.35,
    sat: 0.15,
    filter: 'sepia(0.22) saturate(0.92)',
    sky: ['#9CC6DE', '#EFE6D2'],
    dusk: ['#2B2F5C', '#E89A5C'],
    road: 'worn',
    lamps: 'pole',
  },
  {
    id: '1930s',
    paint: { sepia: 0.66, sat: 0.68 },
    label: '1930s',
    years: '1930–1939',
    title: 'The Peranakans arrive',
    caption:
      'Peranakan families move here from crowded Neil Road and Tanjong Pagar. In 1934 Lorong E East Coast is renamed Koon Seng Road. Rempah is pounded by hand.',
    source: 'URA Historic East (2025); URA 19 Koon Seng Road; NHB ICH',
    walls: ['#E8DDC0', '#C5D8BC', '#EAD3A8', '#D3E0E6', '#ECD2CC', '#E2E4C6', '#D6E4D0', '#EEDCBC', '#D5DCE4', '#E8D4C4'],
    shutters: ['#2F5D50', '#5B3A2E', '#2F5D50', '#3D5A73', '#5B3A2E'],
    grime: 0.08,
    sat: 0.05,
    filter: 'sepia(0.42) saturate(0.85) contrast(0.96) brightness(1.03)',
    sky: ['#B5CFDF', '#F3E9D3'],
    road: 'laterite',
    lamps: 'lantern',
  },
];

// Facts shown when a scene is tapped. Kept short; source after each.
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
};
