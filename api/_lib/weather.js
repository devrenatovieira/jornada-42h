/** Interpreta as observações METAR dos aeroportos de Manaus (SBEG e SBMN). */
export const STATIONS = ['SBEG', 'SBMN'];
/** Observação mais velha que isso não vale como "agora" (o normal é uma por hora). */
const MAX_AGE_MS = 100 * 60_000;

/** @typedef {'clear' | 'clouds' | 'rain' | 'storm'} WeatherKind */
/** @typedef {{ kind: WeatherKind, label: string, temp: number | null, observedAt: string }} Weather */

/** Da menos para a mais severa: entre os dois aeroportos, vale a mais severa. */
const SEVERITY = ['clear', 'clouds', 'rain', 'storm'];

/** @param {string} wx fenômenos do METAR (ex.: "-TSRA BR") @param {string} cover @returns {{ kind: WeatherKind, label: string }} */
function classify(wx, cover) {
  const codes = wx.split(/\s+/).filter(Boolean);
  // VC = nas vizinhanças do aeroporto; RE = já passou.
  const here = codes.filter((c) => !/^(VC|RE)/.test(c));
  const raining = here.some((c) => /RA|DZ|SH|GR|GS|UP/.test(c));
  if (raining && here.some((c) => c.includes('TS'))) return { kind: 'storm', label: 'Chuva com trovoadas' };
  if (raining) return { kind: 'rain', label: here.some((c) => /^-|DZ/.test(c)) ? 'Chuva fraca' : 'Chuva' };
  if (codes.some((c) => /^VC(SH|TS)/.test(c))) return { kind: 'clouds', label: 'Chuva por perto' };
  if (['BKN', 'OVC', 'OVX'].includes(cover) || here.some((c) => c.includes('TS'))) return { kind: 'clouds', label: 'Nublado' };
  return { kind: 'clear', label: 'Sem chuva' };
}

/** @param {unknown} reports resposta JSON da API @param {number} now @returns {Weather | null} */
export function parseWeather(reports, now) {
  if (!Array.isArray(reports)) return null;
  const observed = reports
    .filter((r) => r && typeof r.obsTime === 'number' && now - r.obsTime * 1000 <= MAX_AGE_MS)
    .map((r) => ({
      ...classify(typeof r.wxString === 'string' ? r.wxString : '', String(r.cover ?? '')),
      temp: typeof r.temp === 'number' ? Math.round(r.temp) : null,
      observedAt: new Date(r.obsTime * 1000).toISOString(),
    }));
  observed.sort((a, b) => SEVERITY.indexOf(b.kind) - SEVERITY.indexOf(a.kind));
  return observed[0] ?? null;
}
