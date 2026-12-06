// The five eras of Koon Seng Road. Order = the loop order of the time machine.
// Captions and facts come from research/katong-joo-chiat-heritage.md.
//
// Colour stays in every era: the street was never sepia. What changes is the
// paint (fresh lime-wash pastels in the 1930s, weathered paint in the 1980s,
// restored colours after 1993), the light, and who is out on the street.
//
// label, title and caption (and the 2020s `years`) are getters that read the
// current language: era.<id>.label / .title / .caption in src/i18n/content/*.js.
// Sources stay untranslated. Ids, colours and the rest stay plain.
import { t } from '../i18n/core.js';

export const ERA_SECONDS = 12;

export const ERAS = [
  {
    id: '2020s',
    get label() { return t('era.2020s.label'); },
    get years() { return t('era.2020s.years'); },
    get title() { return t('era.2020s.title'); },
    get caption() { return t('era.2020s.caption'); },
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
    get label() { return t('era.1990s.label'); },
    years: '1993–1999',
    get title() { return t('era.1990s.title'); },
    get caption() { return t('era.1990s.caption'); },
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
    get label() { return t('era.1980s.label'); },
    years: '1980–1989',
    get title() { return t('era.1980s.title'); },
    get caption() { return t('era.1980s.caption'); },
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
    get label() { return t('era.1960s.label'); },
    years: '1950–1969',
    get title() { return t('era.1960s.title'); },
    get caption() { return t('era.1960s.caption'); },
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
    get label() { return t('era.1930s.label'); },
    years: '1930–1939',
    get title() { return t('era.1930s.title'); },
    get caption() { return t('era.1930s.caption'); },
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
// fact.<key>.title / .text; the two non-citation labels (sample event, illustrative
// scene) are translated as fact.workshop.source and fact.inside.source.
export const FACTS = {
  rempah: {
    get title() { return t('fact.rempah.title'); },
    get text() { return t('fact.rempah.text'); },
    source: 'NHB ICH: Peranakan Cuisine in Singapore',
  },
  steam: {
    get title() { return t('fact.steam.title'); },
    get text() { return t('fact.steam.text'); },
    source: 'NHB ICH: Kueh',
  },
  angku: {
    get title() { return t('fact.angku.title'); },
    get text() { return t('fact.angku.text'); },
    source: 'NHB ICH: Kueh',
  },
  tingkat: {
    get title() { return t('fact.tingkat.title'); },
    get text() { return t('fact.tingkat.text'); },
    source: 'NHB Street Corner Heritage Galleries',
  },
  toktok: {
    get title() { return t('fact.toktok.title'); },
    get text() { return t('fact.toktok.text'); },
    source: 'NHB Street Corner Heritage Galleries (Fei Fei Wanton Noodle)',
  },
  kuehchang: {
    get title() { return t('fact.kuehchang.title'); },
    get text() { return t('fact.kuehchang.text'); },
    source: 'NHB Street Corner Heritage Galleries',
  },
  hawker: {
    get title() { return t('fact.hawker.title'); },
    get text() { return t('fact.hawker.text'); },
    source: 'URA Historic East (2025)',
  },
  firecrackers: {
    get title() { return t('fact.firecrackers.title'); },
    get text() { return t('fact.firecrackers.text'); },
    source: 'Roots: Memories Through the Decades',
  },
  tokpanjang: {
    get title() { return t('fact.tokpanjang.title'); },
    get text() { return t('fact.tokpanjang.text'); },
    source: 'NHB Street Corner Heritage Galleries',
  },
  trishaw: {
    get title() { return t('fact.trishaw.title'); },
    get text() { return t('fact.trishaw.text'); },
    source: 'URA Historic East (2025)',
  },
  play: {
    get title() { return t('fact.play.title'); },
    get text() { return t('fact.play.text'); },
    source: 'Roots: Memories Through the Decades',
  },
  moving: {
    get title() { return t('fact.moving.title'); },
    get text() { return t('fact.moving.text'); },
    source: 'NLB Marine Parade; URA Historic East (2025)',
  },
  tolet: {
    get title() { return t('fact.tolet.title'); },
    get text() { return t('fact.tolet.text'); },
    source: 'BiblioAsia (2010): Chin Mee Chin',
  },
  restore: {
    get title() { return t('fact.restore.title'); },
    get text() { return t('fact.restore.text'); },
    source: 'URA Joo Chiat Conservation Area',
  },
  award: {
    get title() { return t('fact.award.title'); },
    get text() { return t('fact.award.text'); },
    source: 'URA: 19 Koon Seng Road',
  },
  tourists: {
    get title() { return t('fact.tourists.title'); },
    get text() { return t('fact.tourists.text'); },
    source: 'Team High5 field research (2026)',
  },
  workshop: {
    get title() { return t('fact.workshop.title'); },
    get text() { return t('fact.workshop.text'); },
    get source() { return t('fact.workshop.source'); },
    link: '/event/kueh-chang',
  },
  inside: {
    get title() { return t('fact.inside.title'); },
    get text() { return t('fact.inside.text'); },
    get source() { return t('fact.inside.source'); },
  },
};
