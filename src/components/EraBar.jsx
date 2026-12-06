import { useEffect, useId, useRef, useState } from 'react';
import Icon from './Icon';
import { t } from '../i18n';
import './erabar.css';

// One small capsule for the era loop: play/pause, step, and a tap on the
// label to jump. Kept small so the camera feed stays the main thing on screen.
// compact hides the step arrows (play + label only).
export default function EraBar({ eras, index, progress = 0, playing, onSelect, onTogglePlay, compact = false }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const labelRef = useRef(null);
  const menuRef = useRef(null);
  const menuId = useId();
  const n = eras.length;
  const era = eras[index];
  const prev = (index - 1 + n) % n;
  const next = (index + 1) % n;

  useEffect(() => {
    if (!open) return undefined;
    // Keyboard users land on the current era instead of hunting for the list.
    menuRef.current?.querySelector('[aria-current="true"]')?.focus();
    const onDown = (e) => {
      if (!rootRef.current?.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      labelRef.current?.focus();
    };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const choose = (k) => {
    onSelect(k);
    setOpen(false);
    // The option is about to hide; keep focus on the bar.
    labelRef.current?.focus();
  };

  return (
    <div
      ref={rootRef}
      className="erabar"
      role="group"
      aria-label={t('erabar.group')}
      onBlur={(e) => {
        if (open && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <div className="erabar-capsule erabar-glass" style={{ '--p': Math.min(1, Math.max(0, progress)) }}>
        <button type="button" className="erabar-btn" onClick={onTogglePlay} aria-label={playing ? t('erabar.pause') : t('erabar.play')}>
          <Icon name={playing ? 'pause' : 'play'} size={18} />
        </button>
        {!compact && (
          <button type="button" className="erabar-btn" onClick={() => onSelect(prev)} aria-label={t('erabar.prev', { era: eras[prev].label })}>
            <Icon name="left" size={18} />
          </button>
        )}
        <button
          ref={labelRef}
          type="button"
          className="erabar-label"
          aria-label={t('erabar.choose', { era: era.label })}
          aria-expanded={open}
          aria-controls={menuId}
          onClick={() => setOpen((o) => !o)}
        >
          {/* Every label sits in the same grid cell, hidden, so the capsule is as wide as the
              longest era in this language and the arrows stay put as the eras change. */}
          <span className="erabar-label-sizer" aria-hidden="true">
            {eras.map((e) => <span key={e.id}>{e.label}</span>)}
          </span>
          <span className="erabar-label-text">{era.label}</span>
        </button>
        {!compact && (
          <button type="button" className="erabar-btn" onClick={() => onSelect(next)} aria-label={t('erabar.next', { era: eras[next].label })}>
            <Icon name="right" size={18} />
          </button>
        )}
        <span className="erabar-progress" aria-hidden="true"><span /></span>
      </div>

      <div className={`erabar-menu erabar-glass ${open ? 'open' : ''}`} id={menuId} ref={menuRef}>
        {eras.map((e, k) => (
          <button
            key={e.id}
            type="button"
            className="erabar-option"
            aria-current={k === index ? 'true' : undefined}
            onClick={() => choose(k)}
          >
            {e.label}
          </button>
        ))}
      </div>
    </div>
  );
}

// The story of the current era, folded down to an (i) chip until asked for.
export function EraNote({ era, open, onToggle }) {
  const bodyId = useId();
  return (
    <section className={`eranote erabar-glass ${open ? 'open' : ''}`} aria-label={t('erabar.about')}>
      <button type="button" className="eranote-head" aria-expanded={open} aria-controls={bodyId} onClick={onToggle}>
        <Icon name="info" size={16} />
        <span>{era.title}</span>
        {open && <Icon name="close" size={16} className="eranote-x" />}
      </button>
      {/* Keyed so a new era's text arrives with the same short fade. */}
      <div key={era.id} id={bodyId} className="eranote-body" hidden={!open}>
        <p>{era.caption}</p>
        <small>{t('common.source', { source: era.source })}</small>
      </div>
    </section>
  );
}
