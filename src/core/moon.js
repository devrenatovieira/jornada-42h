/** Fase da Lua por cálculo astronômico (Meeus, Astronomical Algorithms, cap. 48): sem rede, erro de poucas horas. */

const rad = (/** @type {number} */ deg) => (deg * Math.PI) / 180;
const wrap = (/** @type {number} */ deg) => ((deg % 360) + 360) % 360;

/** Margem em graus para chamar de nova, quarto ou cheia (cerca de um dia para cada lado). */
const EXACT = 12;

/**
 * @param {Date} date
 * @returns {{ angle: number, illuminated: number, name: string }} angle: 0 nova, 90 quarto crescente, 180 cheia, 270 quarto minguante
 */
export function moonPhase(date) {
  const t = (date.getTime() / 86_400_000 + 2_440_587.5 - 2_451_545) / 36_525;
  const d = wrap(297.8501921 + 445_267.1114034 * t); // elongação média
  const sun = rad(357.5291092 + 35_999.0502909 * t);
  const moon = rad(134.9633964 + 477_198.8675055 * t);
  const D = rad(d);
  const angle = wrap(
    d +
      6.289 * Math.sin(moon) -
      2.1 * Math.sin(sun) +
      1.274 * Math.sin(2 * D - moon) +
      0.658 * Math.sin(2 * D) +
      0.214 * Math.sin(2 * moon) +
      0.11 * Math.sin(D),
  );
  return { angle, illuminated: (1 - Math.cos(rad(angle))) / 2, name: phaseName(angle) };
}

/** @param {number} angle */
function phaseName(angle) {
  if (angle < EXACT || angle > 360 - EXACT) return 'Lua nova';
  if (angle < 90 - EXACT) return 'Lua crescente';
  if (angle <= 90 + EXACT) return 'Quarto crescente';
  if (angle < 180 - EXACT) return 'Crescente gibosa';
  if (angle <= 180 + EXACT) return 'Lua cheia';
  if (angle < 270 - EXACT) return 'Minguante gibosa';
  if (angle <= 270 + EXACT) return 'Quarto minguante';
  return 'Lua minguante';
}

/**
 * Contorno da parte iluminada, centrado em 0,0. Vista do hemisfério sul: a crescente acende pela esquerda ("C").
 * @param {number} angle @param {number} r raio
 */
export function moonPath(angle, r) {
  const waxing = angle < 180;
  const cos = Math.cos(rad(angle));
  const outer = waxing ? 0 : 1; // semicírculo iluminado: esquerda ou direita
  const inner = cos > 0 ? 1 - outer : outer; // terminador: côncavo (menos da metade) ou convexo
  return `M0 ${-r}A${r} ${r} 0 0 ${outer} 0 ${r}A${(r * Math.abs(cos)).toFixed(2)} ${r} 0 0 ${inner} 0 ${-r}Z`;
}
