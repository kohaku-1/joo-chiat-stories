import { useState } from 'react';
import Icon from '../components/Icon';
import SettingsMenu from '../components/SettingsMenu';
import { EventCard, SpotCard } from '../components/Common';
import { navigate } from '../router';
import { SEASONS, CURRENT_SEASON, SPOTS, upcoming } from '../content';
import { STREET_URL, AZULEJO_URL, LOGO_URL, STAMP_PERANAKAN_URL } from '../art/art';
import { usePassport } from '../store';
import { t } from '../i18n';
import { replayTour } from '../onboarding/store'; // tour

// [icon, key] -> home.step.<key>.title / .text
const STEPS = [
  ['scan', 'scan'],
  ['book', 'lookBack'],
  ['calendar', 'joinIn'],
];

// The hero entrance plays once per visit, not every time Home is shown.
let introPlayed = false;

export default function Home() {
  const [intro] = useState(() => {
    const play = !introPlayed;
    introPlayed = true;
    return play;
  });
  const season = SEASONS[CURRENT_SEASON];
  const nextSeason = SEASONS.eurasian;
  const { stamps } = usePassport();
  const count = Object.keys(stamps).length;
  const events = upcoming().slice(0, 2);

  return (
    <div className={`screen home ${intro ? 'intro' : ''}`}>
      <header className="topbar home-top">
        <div className="brand">
          <img src={LOGO_URL} alt="" />
          <span>Joo Chiat Stories</span>
        </div>
        <div className="topbar-actions">
          <SettingsMenu />
          <button type="button" className="icon-btn" onClick={() => navigate('/share')} aria-label={t('home.shareQr')}>
            <Icon name="qr" />
          </button>
        </div>
      </header>

      <section className="hero">
        <div className="hero-top">
          <span className="chip chip-gold">{t('home.seasonNow', { number: season.number })}</span>
          <span className="hero-dates">{season.dates}</span>
        </div>
        <h1>{season.name}</h1>
        <p>{season.tagline}</p>
        <div className="hero-art">
          <img src={STREET_URL} alt={t('home.heroAlt')} />
        </div>
        <button type="button" className="btn btn-primary btn-block btn-lg lens-cta" data-tour="lens" onClick={() => navigate('/lens')}>
          <Icon name="scan" /> {t('home.openLens')}
        </button>
        <button type="button" className="link small hero-walk" onClick={() => navigate('/lens?mode=walk')}>
          <Icon name="street" size={16} /> {t('home.walk')}
        </button>
      </section>

      <section className="steps" aria-label={t('home.howItWorks')}>
        {STEPS.map(([icon, key]) => (
          <div className="step" key={key}>
            <div className="step-icon"><Icon name={icon} /></div>
            <b>{t(`home.step.${key}.title`)}</b>
            <span>{t(`home.step.${key}.text`)}</span>
          </div>
        ))}
      </section>
      <button type="button" className="link small tour-replay" data-tour="replay" onClick={() => replayTour()}>
        <Icon name="sparkle" size={16} /> {t('tour.replay')}
      </button>

      <section className="section">
        <div className="section-head"><h2>{t('home.spotsTitle')}</h2></div>
        <div className="stack">
          {Object.values(SPOTS).map((s) => (
            <SpotCard key={s.id} spot={s} scanned={Boolean(stamps[s.id])} />
          ))}
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2>{t('home.comingUp')}</h2>
          <button type="button" className="link" onClick={() => navigate('/events')}>
            {t('home.allEvents')} <Icon name="right" size={16} />
          </button>
        </div>
        <p className="section-sub">{t('home.comingUpSub')}</p>
        <div className="stack">
          {events.map((e) => <EventCard key={e.id} event={e} />)}
        </div>
      </section>

      <section className="section">
        <button type="button" className="passport-mini" onClick={() => navigate('/passport')}>
          <img src={STAMP_PERANAKAN_URL} alt="" className={count ? '' : 'faded'} />
          <div>
            <b>{t('home.passportTitle')}</b>
            <span>{count ? t('home.stampsCount', { count, total: Object.keys(SPOTS).length }) : t('home.stampsNone')}</span>
          </div>
          <Icon name="right" className="chev" />
        </button>
      </section>

      <section className="section">
        <button
          type="button"
          className="next-season"
          style={{ backgroundImage: `url("${AZULEJO_URL}")` }}
          onClick={() => navigate('/season/eurasian')}
        >
          <div className="next-season-inner">
            <span className="chip chip-blue">{t('home.nextSeasonChip', { number: nextSeason.number, dates: nextSeason.dates })}</span>
            <h3>{nextSeason.name}</h3>
            <p>{nextSeason.tagline}</p>
            <span className="link">{t('home.previewNext')} <Icon name="right" size={16} /></span>
          </div>
        </button>
      </section>

      <footer className="foot">{t('home.footer')}</footer>
    </div>
  );
}
