/**
 * Janela redonda para o céu de Manaus: sol no lugar real do dia ou Lua na fase real, estrelas, nuvens e chuva
 * (conforme body[data-weather]), sobre o rio Negro, a ponte e a floresta. Cores vêm das variáveis --sky-*.
 */
import { moonPath, moonPhase } from '../core/moon.js';
import { daylight, isNight } from '../core/sun.js';

const HORIZON = 156;
const MOON_RADIUS = 19;

/** Lugar do sol na janela (200×200): nasce à esquerda, sobe ao meio-dia e se põe à direita. @param {number} progress 0 a 1 */
export function sunPosition(progress) {
  const angle = Math.PI * Math.min(1, Math.max(0, progress));
  return { x: 100 - 89 * Math.cos(angle), y: HORIZON - 120 * Math.sin(angle) };
}

const STARS = [[38, 62, 1.1], [58, 38, 0.8], [76, 22, 1.2], [128, 18, 0.9], [146, 40, 1.3], [166, 66, 0.9], [22, 92, 0.8], [180, 98, 1.1], [50, 82, 0.7], [152, 84, 0.7], [30, 124, 1], [172, 130, 0.8], [66, 58, 0.6], [136, 62, 0.6], [96, 12, 0.7]]
  .map(([x, y, r], i) => `<circle class="window__star window__star--${i % 3}" cx="${x}" cy="${y}" r="${r}" />`)
  .join('');
const RAYS = Array.from({ length: 12 }, (_, i) => `<path d="M-1.3-14L0-${i % 2 ? 19 : 23}L1.3-14Z" transform="rotate(${i * 30})" />`).join('');
const CLOUD = 'M-26 9a9 9 0 0 1 1-18 14 14 0 0 1 26-6 11 11 0 0 1 17 8 8.5 8.5 0 0 1 6 16Z';
const RAIN = [[20, 60], [38, 96], [56, 50], [74, 118], [92, 70], [110, 104], [128, 56], [146, 90], [164, 62], [182, 112], [30, 136], [100, 140], [156, 138]]
  .map(([x, y]) => `<path d="M${x} ${y}l-3 11" />`)
  .join('');
/** Copas da floresta: ondulação irregular da esquerda para a direita. @param {number} base @param {number[]} tops */
const canopy = (base, tops) => {
  const step = 200 / tops.length;
  return `M0 200V${base}${tops.map((h, i) => `Q${(i * step + step / 2).toFixed(1)} ${base - h} ${((i + 1) * step).toFixed(1)} ${base}`).join('')}V200Z`;
};

export const skyWindow = () => `
  <svg class="window" viewBox="0 0 200 200" aria-hidden="true" data-testid="sky-window">
    <defs>
      <linearGradient id="window-sky" x1="0" y1="0" x2="0" y2="1">
        <stop class="window__top" offset="0" /><stop class="window__middle" offset="0.5" /><stop class="window__horizon" offset="0.8" />
      </linearGradient>
      <radialGradient id="window-glow"><stop class="window__light" offset="0" stop-opacity="0.55" /><stop class="window__light" offset="0.35" stop-opacity="0.18" /><stop class="window__light" offset="1" stop-opacity="0" /></radialGradient>
      <radialGradient id="window-sun" cx="0.4" cy="0.35"><stop offset="0" stop-color="#fffbe6" /><stop class="window__light" offset="1" /></radialGradient>
      <radialGradient id="window-moon" cx="0.4" cy="0.35"><stop offset="0" stop-color="#fffdf3" /><stop offset="1" stop-color="#cfcdbf" /></radialGradient>
    </defs>
    <rect width="200" height="200" fill="url(#window-sky)" />
    <g class="window__night">
      ${STARS}
      <path class="window__comet" d="M0 0l-22 9" />
    </g>
    <g class="window__sun">
      <circle r="58" fill="url(#window-glow)" />
      <g class="window__rays">${RAYS}</g>
      <circle r="11" fill="url(#window-sun)" />
    </g>
    <g class="window__moon" transform="translate(100 42)">
      <circle class="window__halo" r="46" fill="url(#window-glow)" />
      <circle class="window__moon-dark" r="${MOON_RADIUS}" />
      <path class="window__moon-lit" fill="url(#window-moon)" />
      <g class="window__craters">
        <circle cx="-7" cy="-6" r="4" /><circle cx="5" cy="3" r="5" /><circle cx="-5" cy="9" r="2.6" /><circle cx="7" cy="-9" r="2.2" /><circle cx="-12" cy="3" r="1.8" /><circle cx="12" cy="10" r="1.7" /><circle cx="-1" cy="-13" r="1.5" />
      </g>
    </g>
    <g class="window__birds"><path d="M0 0q3-3 5 0q2-3 5 0M13 7q2.5-2.5 4 0q2-2.5 4 0M-9 9q2-2 3.5 0q1.5-2 3.5 0" /></g>
    <g class="window__clouds">
      <g class="window__cloud window__cloud--far"><path d="${CLOUD}" transform="translate(0 74) scale(0.7)" /></g>
      <g class="window__cloud"><path d="${CLOUD}" transform="translate(0 50)" /></g>
      <g class="window__cloud window__cloud--late"><path d="${CLOUD}" transform="translate(0 28) scale(0.85)" /></g>
    </g>
    <path class="window__far" d="${canopy(HORIZON, [5, 8, 6, 9, 5, 7, 4, 5, 4, 6, 5, 8, 6, 9, 7, 5])}" />
    <g class="window__bridge"><path d="M0 153H200M100 158V126M97 158L100 126L103 158M100 129L58 153M100 129L72 153M100 129L86 153M100 129L142 153M100 129L128 153M100 129L114 153M20 153v6M40 153v6M160 153v6M180 153v6" /></g>
    <rect class="window__river" y="158" width="200" height="42" />
    <g class="window__glitter"><path d="M-9 163H9M-14 168H12M-8 173H16M-12 178H9M-6 183H11" /></g>
    <g class="window__boto"><path fill="#f2a3b6" transform="scale(0.24)" d="M12 47C20 22 42 8 65 13c5 1 8 4 12 5 8 1 14 0 21 0 3 1 3 5 0 6-8 2-17 3-24 6-16 1-38 5-52 21zM17 45 1 41q3 8 7 11-4 6-4 14 10-5 15-14zM38 17q4-9 17-7l-3 5zM56 29q0 13-12 18-1-10 4-17z" /></g>
    <path class="window__near" d="${canopy(186, [14, 20, 12, 7, 4, 3, 3, 5, 9, 16, 22, 13])}" />
    <g class="window__rain"><g>${RAIN}</g></g>
  </svg>`;

/**
 * Atualiza sol e Lua (mudam devagar: só uma vez por minuto).
 * @param {HTMLElement} root elemento que contém skyWindow()
 * @param {Date} now
 */
export function updateSkyWindow(root, now) {
  const svg = /** @type {SVGElement | null} */ (root.querySelector('.window'));
  const minute = String(Math.floor(now.getTime() / 60_000));
  if (!svg || svg.dataset.minute === minute) return;
  svg.dataset.minute = minute;
  const $ = (/** @type {string} */ sel) => /** @type {SVGElement} */ (svg.querySelector(sel));

  const progress = daylight(now);
  const night = isNight(progress);
  svg.classList.toggle('is-night', night);
  const { x, y } = sunPosition(progress);
  $('.window__sun').style.transform = `translate(${x}px, ${y}px)`;
  $('.window__glitter').style.transform = `translateX(${night ? 100 : x}px)`;
  const phase = moonPhase(now);
  $('.window__moon-lit').setAttribute('d', moonPath(phase.angle, MOON_RADIUS));
  // Lua cheia ilumina mais que a minguante.
  $('.window__halo').style.opacity = String(0.15 + 0.85 * phase.illuminated);
}
