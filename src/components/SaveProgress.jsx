import { useEffect, useState } from 'react';
import Icon from './Icon';
import { cloudEnabled, forgetUsername, getUsername, loadInto, loadRemote, normaliseUsername, saveAs, validUsername } from '../sync';
import { t } from '../i18n';

// Progress is kept on this device by default. Saving under a username is optional
// and lets a visitor carry on from another phone or computer.
// The half-typed username lives outside React so a language switch (which remounts the
// screen) does not wipe it.
let draft = '';

export default function SaveProgress() {
  const [user, setUser] = useState(getUsername);
  const [name, setNameState] = useState(() => draft);
  const setName = (value) => {
    draft = value;
    setNameState(value);
  };
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [confirm, setConfirm] = useState(null);

  useEffect(() => {
    const on = () => setUser(getUsername());
    window.addEventListener('jcs-sync', on);
    return () => window.removeEventListener('jcs-sync', on);
  }, []);

  if (!cloudEnabled()) return null;

  if (user) {
    return (
      <div className="save-card saved">
        <span className="save-icon"><Icon name="check" size={18} /></span>
        <div>
          <b>{t('save.savedAs', { name: user })}</b>
          <p>{t('save.savedText', { name: user })}</p>
          <button type="button" className="link small" onClick={() => { forgetUsername(); setUser(null); setMsg(''); }}>
            {t('save.stop')}
          </button>
        </div>
      </div>
    );
  }

  const run = async (mode) => {
    const u = normaliseUsername(name);
    if (!validUsername(u)) {
      setMsg(t('save.invalid'));
      return;
    }
    setBusy(true);
    setMsg('');
    try {
      if (mode === 'save') {
        const existing = await loadRemote(u);
        if (existing) {
          setConfirm(u);
          setMsg(t('save.taken', { name: u }));
          return;
        }
        await saveAs(u);
      } else {
        const data = await loadInto(u);
        if (!data) {
          setMsg(t('save.nothing', { name: u, save: t('save.save') }));
          return;
        }
      }
      setConfirm(null);
      setName('');
      setUser(u);
    } catch {
      setMsg(t('save.offline'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="save-card">
      <b>{t('save.title')}</b>
      <p>{t('save.text')}</p>
      <label className="username-field">
        <span>@</span>
        <input
          type="text"
          inputMode="text"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck="false"
          maxLength={21}
          placeholder={t('save.placeholder')}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setConfirm(null);
            setMsg('');
          }}
          aria-label={t('save.username')}
        />
      </label>
      <div className="save-actions">
        {confirm ? (
          <button type="button" className="btn btn-primary grow" disabled={busy} onClick={() => run('load')}>
            {t('save.confirmLoad')}
          </button>
        ) : (
          <button type="button" className="btn btn-primary grow" disabled={busy || !name.trim()} onClick={() => run('save')}>
            {busy ? t('save.saving') : t('save.save')}
          </button>
        )}
        <button type="button" className="btn btn-ghost" disabled={busy || !name.trim()} onClick={() => run('load')}>
          {t('save.load')}
        </button>
      </div>
      {msg && <p className="save-msg" role="status">{msg}</p>}
      <p className="save-note"><Icon name="info" size={14} /> {t('save.note')}</p>
    </div>
  );
}
