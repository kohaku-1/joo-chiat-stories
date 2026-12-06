import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import Icon from '../components/Icon';
import { TopBar } from '../components/Common';
import { appUrl, navigate } from '../router';
import { t } from '../i18n';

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
      <TopBar title={t('share.title')} settings />
      <section className="section share">
        <h1>{t('share.heading')}</h1>
        <p>{t('share.text')}</p>
        <div className="qr-box">{qr && <img src={qr} alt={t('share.qrAlt', { url })} />}</div>
        <code className="url">{url.replace(/^https?:\/\//, '')}</code>
        <button type="button" className="btn btn-ghost btn-block" onClick={() => navigate('/print')}>
          <Icon name="printer" /> {t('share.print')}
        </button>
      </section>
    </div>
  );
}
