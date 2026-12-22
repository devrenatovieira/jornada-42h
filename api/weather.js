/**
 * GET /api/weather — tempo observado agora em Manaus (METAR, aviationweather.gov: gratuito e sem chave).
 * Passa pelo servidor porque a API não aceita chamadas do navegador; o cache da CDN atende todos os aparelhos.
 */
import { STATIONS, parseWeather } from './_lib/weather.js';

const SOURCE = `https://aviationweather.gov/api/data/metar?ids=${STATIONS.join(',')}&format=json`;

export async function GET() {
  try {
    const response = await fetch(SOURCE, { headers: { 'User-Agent': 'weather-proxy/1.0' }, signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error(`METAR respondeu ${response.status}`);
    const weather = parseWeather(await response.json(), Date.now());
    if (!weather) throw new Error('METAR sem observação recente');
    return Response.json(weather, { headers: { 'Cache-Control': 'public, max-age=60, s-maxage=180, stale-while-revalidate=120' } });
  } catch (error) {
    console.error('weather:', error);
    // 204: o app segue só com as cores da hora do dia.
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'public, max-age=30, s-maxage=30' } });
  }
}
