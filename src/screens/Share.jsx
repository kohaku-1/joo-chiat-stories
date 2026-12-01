import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import Icon from '../components/Icon';
import { TopBar } from '../components/Common';
import { appUrl, navigate } from '../router';

export function useQr(text, size = 480) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    QRCode.toDataURL(text, { margin: 1, width: size, color: { dark: '#23191D', light: '#FFFFFF' } })
      .then(setSrc)
      .catch(() => setSrc(''));
  }, [text, size]);
  return src;
}

export default function Share() {
  const url = appUrl();
  const qr = useQr(url);
  return (
    <div className="screen">
      <TopBar title="Try it yourself" />
      <section className="section share">
        <h1>Scan to open Joo Chiat Stories</h1>
        <p>Open your phone camera and point it at the code.</p>
        <div className="qr-box">{qr && <img src={qr} alt={`QR code linking to ${url}`} />}</div>
        <code className="url">{url.replace(/^https?:\/\//, '')}</code>
        <button type="button" className="btn btn-ghost btn-block" onClick={() => navigate('/print')}>
          <Icon name="printer" /> Print the Heritage Lens card
        </button>
      </section>
    </div>
  );
}
