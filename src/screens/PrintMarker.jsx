import Icon from '../components/Icon';
import { STREET_URL, LOGO_URL } from '../art/art';
import { appUrl, navigate } from '../router';
import { useQr } from './Share';

export default function PrintMarker() {
  const url = appUrl('/lens');
  const qr = useQr(url, 600);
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

      <div className="sheet">
        <div className="sheet-art">
          <img src={STREET_URL} alt="Heritage Lens marker: Peranakan terrace houses" />
        </div>
        <aside className="sheet-side">
          <div className="sheet-brand">
            <img src={LOGO_URL} alt="" />
            <div>
              <b>Joo Chiat Stories</b>
              <span>Heritage Lens · Season 1</span>
            </div>
          </div>
          <ol>
            <li>Scan the QR code to open the Lens.</li>
            <li>Tap <b>Start camera</b>.</li>
            <li>Point your phone at the <b>pink house</b>.</li>
          </ol>
          {qr && <img className="sheet-qr" src={qr} alt="QR code to open the Heritage Lens" />}
          <small>Illustration made for the Joo Chiat Stories prototype · Team High5</small>
        </aside>
      </div>
    </div>
  );
}
