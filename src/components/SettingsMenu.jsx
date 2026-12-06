import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { LANGS, TEXT_SIZES, langInfo, t, useI18n } from '../i18n';

// A language switch remounts the whole tree, so the button the reader used is a new
// element afterwards. This flag puts focus back on it once it mounts again.
let refocusLang = false;

// Size of the "A" sample per text size, in px so the three stay comparable.
const SIZE_GLYPH = { normal: 15, larger: 19, largest: 24 };

// The usual "language" sign, drawn like the app's other line icons (Icon.jsx has no globe).
function Globe() {
  return (
    <svg className="icon" width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M3.6 9h16.8M3.6 15h16.8M12 3c2.3 2.5 3.5 5.5 3.5 9s-1.2 6.5-3.5 9M12 3c-2.3 2.5-3.5 5.5-3.5 9s1.2 6.5 3.5 9" />
    </svg>
  );
}

// One header button with its anchored popover menu of radio items.
function MenuButton({ id, kind, open, setOpen, triggerRef, buttonLabel, buttonContent, title, items, value, onSelect, note }) {
  const popRef = useRef(null);
  const [pos, setPos] = useState(null);
  const titleId = `${id}-title`;
  const noteId = `${id}-note`;
  const menuId = `${id}-menu`;

  const close = (refocus) => {
    setOpen(null);
    if (refocus) triggerRef.current?.focus();
  };

  // Anchor under the button, right-aligned with the header so long text (Tamil) gets room;
  // the caret points at the button. This runs before paint, so the popover is never hidden
  // (focus could not land on a hidden item).
  useLayoutEffect(() => {
    if (!open) return undefined;
    const place = () => {
      const el = triggerRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const edge = (el.closest('header') || el).getBoundingClientRect().right;
      const vw = document.documentElement.clientWidth;
      const right = Math.max(8, vw - Math.max(r.right, edge - 10));
      setPos({ top: r.bottom + 8, right, caret: vw - right - (r.left + r.width / 2) });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, { passive: true });
    window.addEventListener('orientationchange', place);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place);
      window.removeEventListener('orientationchange', place);
    };
  }, [open, triggerRef]);

  // Focus the current choice; outside taps and Escape close the menu.
  useEffect(() => {
    if (!open) return undefined;
    const items = popRef.current?.querySelectorAll('[role^="menuitem"]');
    const current = popRef.current?.querySelector('[aria-checked="true"]') || items?.[0];
    current?.focus();
    const onDown = (e) => {
      if (popRef.current?.contains(e.target) || triggerRef.current?.contains(e.target)) return;
      setOpen(null);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(null);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, setOpen, triggerRef]);

  const onMenuKey = (e) => {
    const list = [...popRef.current.querySelectorAll('[role^="menuitem"]')];
    const i = list.indexOf(document.activeElement);
    let next = null;
    if (e.key === 'ArrowDown') next = list[(i + 1) % list.length];
    else if (e.key === 'ArrowUp') next = list[(i - 1 + list.length) % list.length];
    else if (e.key === 'Home') next = list[0];
    else if (e.key === 'End') next = list[list.length - 1];
    else if (e.key === 'Tab') setOpen(null);
    if (next) {
      e.preventDefault();
      next.focus();
    }
  };

  const onTriggerKey = (e) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      setOpen(kind);
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`set-btn set-${kind}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={buttonLabel}
        onClick={() => setOpen(open ? null : kind)}
        onKeyDown={onTriggerKey}
      >
        {buttonContent}
      </button>
      {open && (
        <div
          ref={popRef}
          className={`set-pop set-pop-${kind}`}
          style={pos ? { top: pos.top, '--pop-top': `${pos.top}px`, '--pop-right': `${pos.right}px`, '--caret': `${pos.caret}px` } : undefined}
        >
          <div className="set-pop-body">
            <p className="set-pop-title" id={titleId}>{title}</p>
            <div role="menu" id={menuId} aria-labelledby={titleId} aria-describedby={note ? noteId : undefined} onKeyDown={onMenuKey}>
              {items.map((item) => {
                const checked = item.id === value;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={checked}
                    tabIndex={checked ? 0 : -1}
                    className="set-item"
                    lang={item.lang}
                    onClick={() => {
                      if (checked) close(true);
                      else onSelect(item.id);
                    }}
                  >
                    {item.glyph}
                    <span className="set-label">{item.label}</span>
                    {checked && <Icon name="check" size={18} className="set-check" />}
                  </button>
                );
              })}
            </div>
            {note && (
              <p className="set-note" id={noteId}>
                <Icon name="sparkle" size={14} />
                <span>{note}</span>
              </p>
            )}
          </div>
        </div>
      )}
    </>
  );
}

// The "EN" and "Aa" boxes at the top right of the tab screens.
export default function SettingsMenu() {
  const { lang, setLang, textSize, setTextSize } = useI18n();
  const [open, setOpen] = useState(null);
  const langBtn = useRef(null);
  const sizeBtn = useRef(null);
  const uid = useId();
  const current = langInfo(lang);
  // Also in English, so a visitor who landed in a script they can't read still knows the menu.
  // The spoken name starts with what the button shows ("EN", "BM"), so a voice-control user
  // can say "tap EN". Chinese and Tamil show the full name already.
  const langButtonLabel =
    current.short === current.label
      ? t('settings.languageButton', { lang: current.label })
      : t('settings.languageButtonShort', { short: current.short, lang: current.label });
  const langTitle =
    lang === 'en' ? t('settings.language') : <>{t('settings.language')} · <span lang="en-SG">Language</span></>;

  useEffect(() => {
    if (!refocusLang) return;
    refocusLang = false;
    langBtn.current?.focus();
  }, []);

  return (
    <div className="settings">
      <MenuButton
        id={`${uid}lang`}
        kind="lang"
        open={open === 'lang'}
        setOpen={setOpen}
        triggerRef={langBtn}
        buttonLabel={langButtonLabel}
        buttonContent={<><Globe /><span lang={current.htmlLang}>{current.short}</span></>}
        title={langTitle}
        items={LANGS.map((l) => ({ id: l.id, label: l.label, lang: l.htmlLang }))}
        value={lang}
        onSelect={(id) => {
          refocusLang = true;
          setOpen(null);
          setLang(id);
        }}
        note={t('settings.aiNote')}
      />
      <MenuButton
        id={`${uid}size`}
        kind="size"
        open={open === 'size'}
        setOpen={setOpen}
        triggerRef={sizeBtn}
        buttonLabel={t('settings.textSizeButton', { size: t(`settings.size.${textSize}`) })}
        buttonContent={<span aria-hidden="true">A<small>a</small></span>}
        title={t('settings.textSize')}
        items={TEXT_SIZES.map((s) => ({
          id: s,
          label: t(`settings.size.${s}`),
          glyph: <span className="set-glyph" aria-hidden="true" style={{ fontSize: SIZE_GLYPH[s] }}>A</span>,
        }))}
        value={textSize}
        onSelect={(id) => {
          setTextSize(id);
          setOpen(null);
          sizeBtn.current?.focus();
        }}
      />
    </div>
  );
}
