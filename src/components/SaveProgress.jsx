import { useEffect, useState } from 'react';
import Icon from './Icon';
import { cloudEnabled, forgetUsername, getUsername, loadInto, loadRemote, normaliseUsername, saveAs, validUsername } from '../sync';

// Progress is kept on this device by default. Saving under a username is optional
// and lets a visitor carry on from another phone or computer.
export default function SaveProgress() {
  const [user, setUser] = useState(getUsername);
  const [name, setName] = useState('');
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
          <b>Saved as @{user}</b>
          <p>Your stamps and badges sync to this username. On another device, load @{user} to carry on.</p>
          <button type="button" className="link small" onClick={() => { forgetUsername(); setUser(null); setMsg(''); }}>
            Stop syncing on this device
          </button>
        </div>
      </div>
    );
  }

  const run = async (mode) => {
    const u = normaliseUsername(name);
    if (!validUsername(u)) {
      setMsg('Use 3–20 letters, numbers or underscores.');
      return;
    }
    setBusy(true);
    setMsg('');
    try {
      if (mode === 'save') {
        const existing = await loadRemote(u);
        if (existing) {
          setConfirm(u);
          setMsg(`@${u} already has saved progress. If it’s yours, load it here. If not, pick another name.`);
          return;
        }
        await saveAs(u);
      } else {
        const data = await loadInto(u);
        if (!data) {
          setMsg(`Nothing is saved under @${u} yet. Tap “Save” to start one.`);
          return;
        }
      }
      setConfirm(null);
      setUser(u);
    } catch {
      setMsg('Couldn’t reach the save server. Your progress is still safe on this device.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="save-card">
      <b>Keep your progress</b>
      <p>Stamps and badges are saved on this device. Add a username to keep them on any device.</p>
      <label className="username-field">
        <span>@</span>
        <input
          type="text"
          inputMode="text"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck="false"
          maxLength={21}
          placeholder="your_username"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setConfirm(null);
            setMsg('');
          }}
          aria-label="Username"
        />
      </label>
      <div className="save-actions">
        {confirm ? (
          <button type="button" className="btn btn-primary grow" disabled={busy} onClick={() => run('load')}>
            Yes, it’s mine: load it
          </button>
        ) : (
          <button type="button" className="btn btn-primary grow" disabled={busy || !name.trim()} onClick={() => run('save')}>
            {busy ? 'Saving…' : 'Save'}
          </button>
        )}
        <button type="button" className="btn btn-ghost" disabled={busy || !name.trim()} onClick={() => run('load')}>
          Load
        </button>
      </div>
      {msg && <p className="save-msg" role="status">{msg}</p>}
      <p className="save-note"><Icon name="info" size={14} /> No password: anyone who knows the username can load it, so don’t use your real name.</p>
    </div>
  );
}
