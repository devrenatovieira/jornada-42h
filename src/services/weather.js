/** Tempo observado agora em Manaus, via /api/weather. Sem rede ou sem dados: null. */

/** @typedef {{ kind: 'clear' | 'clouds' | 'rain' | 'storm', label: string, temp: number | null }} Weather */
const KINDS = ['clear', 'clouds', 'rain', 'storm'];

/** @returns {Promise<Weather | null>} */
export async function fetchWeather() {
  if (!navigator.onLine) return null;
  try {
    const response = await fetch('/api/weather');
    if (response.status !== 200) return null;
    const data = await response.json();
    if (!KINDS.includes(data?.kind) || typeof data.label !== 'string') return null;
    return { kind: data.kind, label: data.label, temp: typeof data.temp === 'number' ? data.temp : null };
  } catch {
    return null;
  }
}
