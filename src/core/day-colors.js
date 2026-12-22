/** Cores que mudam aos poucos ao longo do dia (fundo e timer). */

/** @typedef {[number, number, number]} Rgb */
/** @typedef {{ hour: number, colors: Rgb[] }} ColorStop a lista vai da hora 0 à 24 */

/** @param {Rgb} a @param {Rgb} b @param {number} t @returns {Rgb} */
export const mix = (a, b, t) => /** @type {Rgb} */ (a.map((v, i) => Math.round(v + (b[i] - v) * t)));

/** @param {Rgb} color */
export const css = (color) => `rgb(${color.join(', ')})`;

/** Mistura as cores das duas horas vizinhas. @param {ColorStop[]} stops @param {Date} date */
export function colorsAt(stops, date) {
  const hour = date.getHours() + date.getMinutes() / 60;
  const next = stops.findIndex((s) => s.hour > hour);
  const a = stops[next - 1];
  const b = stops[next];
  const t = (hour - a.hour) / (b.hour - a.hour);
  return a.colors.map((color, i) => mix(color, b.colors[i], t));
}
