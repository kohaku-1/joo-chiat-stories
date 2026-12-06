import Icon from '../components/Icon';
import { LOGO_URL } from '../art/art';
import { appUrl, navigate } from '../router';
import { TARGET } from '../world/units';
import { useQr } from './Share';
import { t } from '../i18n';
import './print.css';

// A printable stand-in for the real facade, for class demos. The photo is the
// same image the Lens tracks, so it must print large and undistorted.
export default function PrintMarker() {
  const qr = useQr(appUrl('/lens'), 600);
  return (
    <div className="print-wrap">
      <div className="print-toolbar no-print">
        <button type="button" className="btn btn-ghost" onClick={() => navigate('/')}>
          <Icon name="left" /> {t('common.back')}
        </button>
        <span>{t('print.tip')}</span>
        <button type="button" className="btn btn-primary" onClick={() => window.print()}>
          <Icon name="printer" /> {t('print.print')}
        </button>
      </div>

      <article className="pm-card" aria-labelledby="pm-title">
        <header className="pm-head">
          <h1 id="pm-title">{t('print.title')}</h1>
          <span className="pm-brand">
            <img src={LOGO_URL} alt="" />
            Joo Chiat Stories
          </span>
        </header>

        <figure className="pm-target">
          <div className="pm-frame">
            <img
              src={TARGET.printUrl}
              width={TARGET.pixels[0]}
              height={TARGET.pixels[1]}
              alt={t('print.photoAlt')}
            />
            <span className="pm-mark tl" aria-hidden="true" />
            <span className="pm-mark tr" aria-hidden="true" />
            <span className="pm-mark bl" aria-hidden="true" />
            <span className="pm-mark br" aria-hidden="true" />
          </div>
          <figcaption>{t('print.caption')}</figcaption>
        </figure>

        <div className="pm-foot">
          <div className="pm-how">
            <ol>
              <li>{t('print.step.scan')}</li>
              <li>{t('print.step.flat')}</li>
              <li>{t('print.step.place')}</li>
            </ol>
            <p>{t('print.real')}</p>
          </div>
          {qr && <img className="pm-qr" src={qr} alt={t('print.qrAlt')} />}
        </div>
      </article>
    </div>
  );
}
