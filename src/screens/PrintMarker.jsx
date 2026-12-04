import Icon from '../components/Icon';
import { LOGO_URL } from '../art/art';
import { appUrl, navigate } from '../router';
import { TARGET } from '../world/units';
import { useQr } from './Share';
import './print.css';

// A printable stand-in for the real facade, for class demos. The photo is the
// same image the Lens tracks, so it must print large and undistorted.
export default function PrintMarker() {
  const qr = useQr(appUrl('/lens'), 600);
  return (
    <div className="print-wrap">
      <div className="print-toolbar no-print">
        <button type="button" className="btn btn-ghost" onClick={() => navigate('/')}>
          <Icon name="left" /> Back
        </button>
        <span>Print on A4 landscape, in colour, at 100% scale.</span>
        <button type="button" className="btn btn-primary" onClick={() => window.print()}>
          <Icon name="printer" /> Print
        </button>
      </div>

      <article className="pm-card" aria-labelledby="pm-title">
        <header className="pm-head">
          <h1 id="pm-title">Heritage Lens card: Koon Seng Road</h1>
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
              alt="Upper floors of two terrace houses on Koon Seng Road, photographed straight on"
            />
            <span className="pm-mark tl" aria-hidden="true" />
            <span className="pm-mark tr" aria-hidden="true" />
            <span className="pm-mark bl" aria-hidden="true" />
            <span className="pm-mark br" aria-hidden="true" />
          </div>
          <figcaption>Photo: Koon Seng Road, straightened for tracking.</figcaption>
        </figure>

        <div className="pm-foot">
          <div className="pm-how">
            <ol>
              <li>Scan the code to open the Heritage Lens.</li>
              <li>Keep the card flat and well lit, without glare.</li>
              <li>Tape it upright on a wall and the street grows out towards you. Or lay it on a table and the houses pop up.</li>
            </ol>
            <p>On Koon Seng Road, point at the real houses instead.</p>
          </div>
          {qr && <img className="pm-qr" src={qr} alt="QR code to open the Heritage Lens" />}
        </div>
      </article>
    </div>
  );
}
