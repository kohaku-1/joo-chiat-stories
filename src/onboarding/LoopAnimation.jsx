import { useId, useState } from 'react';
import Icon from '../components/Icon';
import { houseRow, STAMP_PERANAKAN_URL } from '../art/art';
import { t } from '../i18n';

// The ~10 s looping "how it works" film in the prompt modal, built from SVG and CSS only
// (no video, no extra library), in the hero art's style:
//   phone rises to the Koon Seng Road houses -> scan -> a toon street grows out with people
//   -> era chip 2020s -> 1950s-60s -> 1930s (colours stay rich) -> tap a person (story sheet)
//   -> tap a door (it opens) -> stamp -> phone lowers, loop.
// Every moving part runs on one 10 s CSS clock (onboarding.css, "Loop" section), so the
// captions stay in step and the loop is seamless. Reduced motion shows a still frame.

// The real houses behind the phone: the same drawing as the Home hero.
const STREET = houseRow(['mint', 'pink', 'blue'], { sky: true, idPrefix: 'obh' });

// Phone sits at (105, 26) in the 320 x 220 scene; everything below is in phone space.
const GROUND = 150;

const CAPTIONS = ['tour.loop.point', 'tour.loop.eras', 'tour.loop.tap', 'tour.loop.stamp'];

// The chip runs 2020s -> 1950s-60s -> 1930s. It spans most of the phone screen so every
// label stays readable: 10 units (about 11 CSS px in the 351px film), or 9 when a language's
// longest label is long ('1950-an–60-an', '1950கள்–60கள்'). One size per language, so the
// text does not jump between eras. Measured: the longest label at 9 is 76 of the 84 units inside.
const ERAS = ['2020s', '1960s', '1930s'];
const CHIP = { x: 9, y: 20, w: 92, h: 18 };
const chipSize = (labels) => (Math.max(...labels.map((l) => l.length)) > 10 ? 9 : 10);

function ArHouse({ x, top, w, n, door = false }) {
  const h = GROUND - top;
  const cornice = Math.round(top + h * 0.52);
  const ww = w * 0.26;
  const wh = h * 0.34;
  const wins = [x + w * 0.15, x + w * 0.85 - ww];
  const wall = { fill: `var(--ob-w${n})` };
  const shade = { fill: `var(--ob-s${n})` };
  const shutter = { fill: 'var(--ob-sh)' };
  const trim = { fill: 'var(--ob-trim)' };
  return (
    <g className={`a ob-rise ob-rise-${n}`}>
      <path d={`M${x - 1.5} ${top} L${x + 3} ${top - 8} H${x + w - 3} L${x + w + 1.5} ${top} Z`} fill="#C8623A" />
      {Array.from({ length: Math.floor((w - 8) / 4) }, (_, i) => (
        <line key={i} x1={x + 5 + i * 4} y1={top - 7} x2={x + 5 + i * 4} y2={top} stroke="#A24B2A" strokeWidth="0.7" />
      ))}
      <rect x={x} y={top} width={w} height={h} style={wall} />
      <rect x={x} y={top} width={w} height="3.5" style={trim} />
      <ellipse cx={x + w / 2} cy={top + 5.5} rx={w * 0.16} ry="2.6" style={trim} />
      {wins.map((wx) => (
        <g key={wx}>
          <path d={`M${wx - 1.5} ${top + 13 + wh} V${top + 13 + ww / 2} a${ww / 2 + 1.5} ${ww / 2 + 1.5} 0 0 1 ${ww + 3} 0 V${top + 13 + wh} Z`} style={trim} />
          <path d={`M${wx} ${top + 13 + ww / 2} a${ww / 2} ${ww / 2} 0 0 1 ${ww} 0 Z`} fill="#FFE7A6" />
          <rect x={wx} y={top + 13 + ww / 2} width={ww / 2 - 0.3} height={wh - ww / 2} style={shutter} />
          <rect x={wx + ww / 2 + 0.3} y={top + 13 + ww / 2} width={ww / 2 - 0.3} height={wh - ww / 2} style={shutter} />
          <path
            d={[0.35, 0.6, 0.85].map((f) => `M${wx + 1} ${top + 13 + ww / 2 + (wh - ww / 2) * f} h${ww - 2}`).join(' ')}
            stroke="rgba(20,14,16,.28)"
            strokeWidth="0.6"
          />
        </g>
      ))}
      <rect x={x} y={cornice} width={w} height="2.2" style={trim} />
      <rect x={x} y={cornice + 2.2} width={w} height="3.2" fill="#C8623A" />
      <rect x={x + 3.5} y={cornice + 5.4} width={w - 7} height={GROUND - cornice - 5.4} style={shade} />
      <rect x={x} y={cornice + 5.4} width="3.5" height={GROUND - cornice - 5.4} style={wall} />
      <rect x={x + w - 3.5} y={cornice + 5.4} width="3.5" height={GROUND - cornice - 5.4} style={wall} />
      {door ? (
        <g>
          <rect x={x + w / 2 - 8.5} y={cornice + 8} width="17" height={GROUND - cornice - 8} style={trim} />
          <rect x={x + w / 2 - 7} y={cornice + 10} width="14" height={GROUND - cornice - 10} fill="#FFE2A0" />
          <circle className="a ob-door-glow" cx={x + w / 2} cy={GROUND - 10} r="13" fill="url(#ob-glow)" />
          <g className="a ob-leaf ob-leaf-l">
            <rect x={x + w / 2 - 7} y={cornice + 10} width="7" height={GROUND - cornice - 10} fill="#5B3A2E" stroke="#3E271F" strokeWidth="0.6" />
            <path d={`M${x + w / 2 - 6.4} ${GROUND - 4} V${GROUND - 15} q2.9 -2.4 5.8 0 V${GROUND - 4} Z`} fill="#E1B24C" stroke="#B88A2C" strokeWidth="0.5" />
          </g>
          <g className="a ob-leaf ob-leaf-r">
            <rect x={x + w / 2} y={cornice + 10} width="7" height={GROUND - cornice - 10} fill="#5B3A2E" stroke="#3E271F" strokeWidth="0.6" />
            <path d={`M${x + w / 2 + 0.6} ${GROUND - 4} V${GROUND - 15} q2.9 -2.4 5.8 0 V${GROUND - 4} Z`} fill="#E1B24C" stroke="#B88A2C" strokeWidth="0.5" />
          </g>
        </g>
      ) : (
        [x + w * 0.2, x + w * 0.62].map((sx) => (
          <g key={sx}>
            <rect x={sx - 1} y={cornice + 11} width={w * 0.18 + 2} height="12" style={trim} />
            <rect x={sx} y={cornice + 12} width={w * 0.18} height="10" style={shutter} />
          </g>
        ))
      )}
      <rect x={x} y={top} width={w} height={h} fill="none" stroke="rgba(60,36,40,.22)" strokeWidth="0.7" />
    </g>
  );
}

// A little toon person, feet at (x, y). Clothes follow the era colours (--ob-<id>t / b).
function Person({ id, x, y, s = 1, children }) {
  const skin = '#F2C7A5';
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g className={`a ob-pop ob-pop-${id}`}>
        <ellipse cx="0" cy="0.4" rx="5.4" ry="1.4" fill="rgba(35,25,29,.2)" />
        <g className={`a ob-bob ob-bob-${id}`}>
          <path d="M-3.4 -10 h6.8 v8.8 a1.2 1.2 0 0 1 -1.2 1.2 h-4.4 a1.2 1.2 0 0 1 -1.2 -1.2 z" style={{ fill: `var(--ob-${id}b)` }} />
          <rect x="-5.5" y="-17" width="1.9" height="7.5" rx="0.95" fill={skin} />
          <rect x="3.6" y="-17" width="1.9" height="7.5" rx="0.95" fill={skin} />
          <rect x="-4.3" y="-18.6" width="8.6" height="9.6" rx="3.2" style={{ fill: `var(--ob-${id}t)` }} stroke="rgba(35,25,29,.28)" strokeWidth="0.5" />
          <circle cy="-22.4" r="3.8" fill={skin} />
          <path d="M-3.8 -22.6 a3.8 3.8 0 0 1 7.6 0 q-1.4 -1.5 -3.8 -1.3 q-2.4 -.2 -3.8 1.3z" fill="#3E271F" />
          <circle cx="-1.3" cy="-21.6" r="0.45" fill="#23191d" />
          <circle cx="1.3" cy="-21.6" r="0.45" fill="#23191d" />
          {children}
        </g>
      </g>
    </g>
  );
}

function Scene({ ids }) {
  const { clip, street, sky, glare, scan, chip } = ids;
  const eraLabels = ERAS.map((id) => t(`era.${id}.label`));
  const chipFont = chipSize(eraLabels);
  return (
    <svg className="a ob-svg" viewBox="0 0 320 220" aria-hidden="true" focusable="false">
      <defs>
        <clipPath id={clip}>
          <rect x="5" y="5" width="100" height="202" rx="13" />
        </clipPath>
        <clipPath id={chip}>
          <rect x={CHIP.x} y={CHIP.y} width={CHIP.w} height={CHIP.h} rx={CHIP.h / 2} />
        </clipPath>
        <linearGradient id={sky} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" className="ob-sky1" />
          <stop offset="1" className="ob-sky2" />
        </linearGradient>
        <radialGradient id="ob-glow">
          <stop offset="0" stopColor="#FFF4C8" />
          <stop offset="0.5" stopColor="#FFD877" stopOpacity="0.85" />
          <stop offset="1" stopColor="#FFD877" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={glare} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.16" />
          <stop offset="0.45" stopColor="#fff" stopOpacity="0.04" />
          <stop offset="0.46" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={scan} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#E9579B" stopOpacity="0" />
          <stop offset="1" stopColor="#E9579B" stopOpacity="0.35" />
        </linearGradient>
      </defs>
      <defs dangerouslySetInnerHTML={{ __html: STREET.defs }} />

      {/* The real street */}
      <rect width="320" height="220" fill="#FFF9F0" />
      <g id={street} transform="translate(0 12) scale(0.266667)" dangerouslySetInnerHTML={{ __html: STREET.body }} />
      <rect className="a ob-dim" width="320" height="220" fill="#1d1418" />

      <g transform="translate(105 26)">
        <g className="a ob-phone">
          <rect x="3" y="7" width="110" height="212" rx="19" fill="#1d1418" opacity="0.22" />
          <rect x="-1.4" y="44" width="2.4" height="16" rx="1" fill="#3a2f33" />
          <rect x="109" y="52" width="2.4" height="24" rx="1" fill="#3a2f33" />
          <rect x="0" y="0" width="110" height="212" rx="18" fill="#23191d" />
          <rect x="0.9" y="0.9" width="108.2" height="210.2" rx="17.2" fill="none" stroke="#54464b" strokeWidth="1.2" />

          <g clipPath={`url(#${clip})`}>
            {/* Camera view: counter-moves so it stays put while the phone rises (a window). */}
            <rect x="5" y="5" width="100" height="202" fill="#FFF9F0" />
            <g className="a ob-pass">
              <use href={`#${street}`} transform="translate(-105 -26)" />
            </g>

            <g className="a ob-scan">
              <rect x="5" y="16" width="100" height="16" fill={`url(#${scan})`} />
              <rect x="5" y="31" width="100" height="1.6" fill="#E9579B" />
            </g>
            <g className="a ob-brackets" fill="none" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14 52 V40 H26 M84 40 H96 V52 M96 98 V110 H84 M26 110 H14 V98" stroke="rgba(20,14,16,.35)" strokeWidth="4" />
              <path d="M14 52 V40 H26 M84 40 H96 V52 M96 98 V110 H84 M26 110 H14 V98" stroke="#FFF3E3" strokeWidth="2.4" />
            </g>

            {/* The toon street that grows out of the houses */}
            <g className="a ob-ar">
              <rect x="5" y="5" width="100" height="150" fill={`url(#${sky})`} />
              <circle className="ob-sun" cx="86" cy="48" r="8" />
              <g className="a ob-cloud" fill="#fff" opacity="0.85">
                <ellipse cx="22" cy="52" rx="9" ry="3.6" />
                <ellipse cx="27" cy="49.5" rx="5.5" ry="3.6" />
                <ellipse cx="62" cy="40" rx="7" ry="2.8" />
                <ellipse cx="66" cy="38.2" rx="4.2" ry="2.8" />
              </g>

              <ArHouse n="l" x={-22} top={76} w={50} />
              <ArHouse n="r" x={82} top={73} w={50} />
              <ArHouse n="m" x={28} top={66} w={54} door />
              <rect className="a ob-rise ob-rise-m" x="27" y="60" width="2" height="90" fill="#F3E4CC" />
              <rect className="a ob-rise ob-rise-r" x="81" y="62" width="2" height="88" fill="#F3E4CC" />

              {/* 1930s: lanterns along the five-foot way */}
              <g className="a ob-1930">
                {[38, 72].map((lx) => (
                  <g key={lx}>
                    <line x1={lx} y1="115" x2={lx} y2="119" stroke="#4A3626" strokeWidth="0.7" />
                    <rect x={lx - 2.4} y="118.6" width="4.8" height="1.4" rx="0.5" fill="#B88A2C" />
                    <ellipse cx={lx} cy="124" rx="3.6" ry="4.4" fill="#D9402B" />
                    <path d={`M${lx} 119.8 V128.2 M${lx - 2.2} 121 Q${lx} 124 ${lx - 2.2} 127 M${lx + 2.2} 121 Q${lx} 124 ${lx + 2.2} 127`} stroke="#A82E1F" strokeWidth="0.5" fill="none" />
                    <rect x={lx - 2.4} y="127.8" width="4.8" height="1.4" rx="0.5" fill="#B88A2C" />
                  </g>
                ))}
              </g>

              {/* Five-foot way and road */}
              <rect x="5" y={GROUND} width="100" height="6" fill="#EADFCF" />
              <rect x="5" y={GROUND + 6} width="100" height="2" fill="#CDBFAB" />
              <rect className="ob-road" x="5" y={GROUND + 8} width="100" height="50" />
              <g className="a ob-2020" fill="rgba(255,255,255,.6)">
                {[10, 32, 54, 76, 98].map((dx) => (
                  <rect key={dx} x={dx} y="181" width="11" height="1.8" rx="0.9" />
                ))}
              </g>

              {/* 1950s-60s: a pushcart hawker */}
              <g className="a ob-1960">
                <line x1="17" y1="163" x2="17" y2="146" stroke="#4E3A30" strokeWidth="0.9" />
                <path d="M5 149 Q17 138 29 149 Z" fill="#E25C7A" />
                <path d="M17 140.5 L12.6 149 M17 140.5 L21.4 149" stroke="#FFF4E0" strokeWidth="1.3" />
                <rect x="6" y="162" width="22" height="11" rx="1.5" fill="#C7843B" stroke="#9E6526" strokeWidth="0.7" />
                <path d="M9 165.5 h16 M9 169 h16" stroke="#9E6526" strokeWidth="0.6" />
                <line x1="28" y1="165" x2="32" y2="160" stroke="#9E6526" strokeWidth="1" />
                <circle cx="12" cy="176" r="3.6" fill="#4E3A30" />
                <circle cx="12" cy="176" r="1.2" fill="#C7843B" />
              </g>

              <Person id="a" x={34} y={164}>
                <g className="a ob-2020">
                  <path d="M-4.2 -24.2 q4.2 -4.6 8.4 0 h2.8 v1.3 h-11.2 z" fill="#2F5D8C" />
                  <rect x="-2.6" y="-15.4" width="5.2" height="3.6" rx="0.8" fill="#23191d" />
                  <circle cx="0" cy="-13.6" r="1.1" fill="#9CC6EC" />
                </g>
                <path className="a ob-1960" d="M-7.4 -23.4 L0 -29.6 L7.4 -23.4 Z" fill="#E1B24C" stroke="#B88A2C" strokeWidth="0.6" strokeLinejoin="round" />
              </Person>

              <Person id="b" x={72} y={160}>
                <rect className="a ob-2020" x="3.6" y="-13.4" width="3.8" height="4.4" rx="0.8" fill="#1F4E8C" />
                <g className="a ob-1930">
                  <circle cx="-2.9" cy="-25" r="2.3" fill="#3E271F" />
                  <path d="M-4 -9.6 l1 -1 l1 1 l1 -1 l1 1 l1 -1 l1 1 l1 -1 l1 1" stroke="#FFFDF9" strokeWidth="0.6" fill="none" />
                </g>
              </Person>

              <Person id="c" x={92} y={174} s={0.78}>
                <g className="a ob-2020">
                  <path d="M4.6 -12 C6.4 -20 3.4 -26 6.4 -33" stroke="#6F6166" strokeWidth="0.6" fill="none" />
                  <ellipse cx="6.6" cy="-37" rx="4" ry="4.8" fill="#E25C7A" />
                  <path d="M5.2 -38.6 a1.8 2.2 0 0 1 1.6 -1.6" stroke="#fff" strokeWidth="0.7" fill="none" strokeLinecap="round" />
                </g>
              </Person>

              {/* Era chip: the same labels as the Lens era bar, in the reader's language */}
              <g className="a ob-chip">
                <rect x={CHIP.x} y={CHIP.y} width={CHIP.w} height={CHIP.h} rx={CHIP.h / 2} fill="rgba(20,14,16,.62)" stroke="rgba(255,243,227,.35)" strokeWidth="0.6" />
                <g className="ob-chip-text" textAnchor="middle" fill="#FFF3E3" clipPath={`url(#${ids.chip})`}>
                  {eraLabels.map((label, i) => (
                    <text key={ERAS[i]} className={`a ob-era-${i + 1}`} x={CHIP.x + CHIP.w / 2} y={CHIP.y + CHIP.h / 2 + chipFont * 0.36} fontSize={chipFont}>
                      {label}
                    </text>
                  ))}
                </g>
              </g>

              {/* Story sheet after tapping a person */}
              <g className="a ob-sheet">
                <rect x="9" y="128" width="92" height="72" rx="8" fill="#FFFDF9" stroke="rgba(35,25,29,.12)" strokeWidth="0.6" />
                <rect x="47" y="131.5" width="16" height="2" rx="1" fill="#EADFCF" />
                <circle cx="21.5" cy="146" r="6.5" fill="#F8EDD5" />
                <path d="M21.5 141.6 l1.2 3.2 3.2 1.2 -3.2 1.2 -1.2 3.2 -1.2 -3.2 -3.2 -1.2 3.2 -1.2z" fill="#B88A2C" />
                <rect x="32" y="140" width="48" height="3.6" rx="1.8" fill="#23191d" opacity="0.82" />
                <rect x="32" y="147.5" width="60" height="2.6" rx="1.3" fill="#6F6166" opacity="0.45" />
                <rect x="32" y="153" width="44" height="2.6" rx="1.3" fill="#6F6166" opacity="0.45" />
              </g>
            </g>

            {/* Stamp collected */}
            <g className="a ob-stamp">
              <circle cx="55" cy="92" r="30" fill="#FFFDF9" />
              <image href={STAMP_PERANAKAN_URL} x="26" y="63" width="58" height="58" />
            </g>
            <circle className="a ob-stamp-ring" cx="55" cy="92" r="30" fill="none" stroke="#E9579B" strokeWidth="1.6" />

            <rect x="5" y="5" width="100" height="202" fill={`url(#${glare})`} />
          </g>

          <rect x="41" y="9" width="28" height="7" rx="3.5" fill="#0d0a0b" />
          {/* Left hand holding the phone */}
          <g fill="#F2C3A0" stroke="#C98E6B" strokeWidth="0.9">
            <rect x="106" y="150" width="9" height="9.5" rx="4.75" />
            <rect x="106.5" y="161" width="9" height="9.5" rx="4.75" />
            <rect x="107" y="172" width="9" height="9.5" rx="4.75" />
            <path d="M-9 205 C-6 192 2 182 11 176 C15 173.6 19 176.4 17.6 180.4 C15.6 185.6 9 192 6 206 Z" />
          </g>
        </g>

        {/* Right hand: taps a person, then a door */}
        <circle className="a ob-ripple ob-ripple-1" cx="73" cy="146" r="4" fill="rgba(255,255,255,.25)" stroke="#FFFDF9" strokeWidth="1.4" />
        <circle className="a ob-ripple ob-ripple-2" cx="55" cy="134" r="4" fill="rgba(255,255,255,.25)" stroke="#FFFDF9" strokeWidth="1.4" />
        <g className="a ob-tap">
          <g transform="rotate(-16)">
            <path
              d="M-2.7 2.2 C-2.7 -0.9 2.7 -0.9 2.7 2.2 V14.2 C3.7 12.6 7.6 12.8 7.8 15.6 C8.8 14 12.4 14.4 12.6 17.2 C13.6 16 16.8 16.6 16.8 19.2 V27.4 C16.8 33.4 12.6 37.4 6.8 37.4 H3.2 C-0.4 37.4 -3.5 35.8 -5.5 33 L-11.4 24.6 C-12.6 22.8 -11.8 20.4 -9.8 20 C-8.4 19.7 -7 20.4 -6.2 21.6 L-2.7 26 Z"
              fill="#F4C9A6"
              stroke="#C98E6B"
              strokeWidth="1"
              strokeLinejoin="round"
            />
            <path d="M7.8 15.6 V20.4 M12.6 17.2 V21.4" stroke="#C98E6B" strokeWidth="0.8" strokeLinecap="round" />
            <path d="M-1.6 37 H15.4 L16.6 48 H-2.8 Z" fill="#0F5E57" />
            <path d="M-1.6 37 H15.4" stroke="#0A4540" strokeWidth="1.4" />
          </g>
        </g>
      </g>
    </svg>
  );
}

const cleanId = (s) => s.replace(/[^a-zA-Z0-9_-]/g, '');

export default function LoopAnimation() {
  const base = `ob${cleanId(useId())}`;
  const ids = {
    clip: `${base}-clip`,
    street: `${base}-street`,
    sky: `${base}-sky`,
    glare: `${base}-glare`,
    scan: `${base}-scan`,
    chip: `${base}-chip`,
  };
  const [paused, setPaused] = useState(false);

  return (
    <div className={`ob-loop ${paused ? 'is-paused' : ''}`}>
      <figure className="ob-stage" role="img" aria-label={t('tour.loop.label')}>
        <Scene ids={ids} />
      </figure>
      <button
        type="button"
        className="ob-round ob-pause"
        onClick={() => setPaused((p) => !p)}
        aria-label={paused ? t('tour.loop.play') : t('tour.loop.pause')}
      >
        <Icon name={paused ? 'play' : 'pause'} size={16} />
      </button>
      <div className="ob-capband">
        <div className="ob-dots" aria-hidden="true">
          {CAPTIONS.map((k, i) => <span key={k} className={`a ob-dot ob-dot-${i + 1}`} />)}
        </div>
        <ol className="ob-caps">
          {CAPTIONS.map((k, i) => (
            <li key={k} className={`a ob-cap ob-cap-${i + 1}`}>
              <span className="ob-cap-n" aria-hidden="true">{i + 1}</span>
              <span>{t(k)}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
