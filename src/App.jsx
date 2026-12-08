import { lazy, Suspense, useEffect } from 'react';
import { useRoute } from './router';
import { BottomNav } from './components/Common';
import Home from './screens/Home';
import Spot from './screens/Spot';
import Events from './screens/Events';
import EventDetail from './screens/EventDetail';
import Passport from './screens/Passport';
import SeasonTeaser from './screens/SeasonTeaser';
import Share from './screens/Share';
import PrintMarker from './screens/PrintMarker';
import { CheckIn, CheckInQr } from './screens/CheckIn';
import Voucher from './screens/Voucher';
import Stats from './screens/Stats';
import { t } from './i18n';
import TutorialHost from './onboarding/TutorialHost'; // tour

// The Lens pulls in three.js and the AR trackers, so it loads only when opened.
const Lens = lazy(() => import('./screens/Lens'));
const lensLoading = () => <div className="lens lens-loading"><p>{t('app.openingLens')}</p></div>;

const ROUTES = [
  [/^\/$/, () => <Home />],
  [/^\/spot\/([\w-]+)$/, (m) => <Spot id={m[1]} />],
  [/^\/events$/, () => <Events />],
  [/^\/event\/([\w-]+)$/, (m) => <EventDetail id={m[1]} />],
  [/^\/passport$/, () => <Passport />],
  [/^\/season\/([\w-]+)$/, (m) => <SeasonTeaser id={m[1]} />],
  [/^\/share$/, () => <Share />],
  [/^\/checkin\/([\w-]+)$/, (m) => <CheckIn id={m[1]} />],
  [/^\/checkin-qr\/([\w-]+)$/, (m) => <CheckInQr id={m[1]} />],
  [/^\/voucher\/([\w-]+)$/, (m) => <Voucher id={m[1]} />],
  [/^\/stats$/, () => <Stats />],
];

export default function App() {
  const route = useRoute();

  // A hairline under the header appears once the page has scrolled.
  useEffect(() => {
    const root = document.documentElement;
    const onScroll = () => root.toggleAttribute('data-scrolled', window.scrollY > 4);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [route]);

  // tour: rendered on every route, so leaving Home for any screen (the Lens and the print
  // page too) closes an open tutorial instead of leaving it to pop up on the way back.
  const tour = <TutorialHost route={route} />;

  // /street was the old on-screen time machine; it now opens the Lens in walk mode.
  if (route.startsWith('/lens') || route.startsWith('/street')) {
    return (
      <>
        <Suspense fallback={lensLoading()}>
          <Lens walk={route.startsWith('/street')} />
        </Suspense>
        {tour}
      </>
    );
  }
  if (route === '/print') {
    return (
      <>
        <PrintMarker />
        {tour}
      </>
    );
  }

  let screen = <Home />;
  for (const [re, render] of ROUTES) {
    const m = route.match(re);
    if (m) {
      screen = render(m);
      break;
    }
  }

  return (
    <div className="app">
      <main key={route}>{screen}</main>
      <BottomNav route={route} />
      {tour} {/* first-visit tutorial, auto-shows on Home only */}
    </div>
  );
}
