/** Nascer e pôr do sol em Manaus (equação do nascer do sol; erro de 1 a 2 minutos), sem rede. */
const LATITUDE = -3.12;
const LONGITUDE = -60.02;
/** Manaus é UTC−4 o ano todo. */
const UTC_OFFSET_MS = -4 * 3_600_000;
const DAY_MS = 86_400_000;
const J2000_MS = Date.UTC(2000, 0, 1, 12);

const sin = (/** @type {number} */ deg) => Math.sin((deg * Math.PI) / 180);
const cos = (/** @type {number} */ deg) => Math.cos((deg * Math.PI) / 180);

/** @param {Date} date @returns {{ sunrise: Date, sunset: Date }} do dia de `date` em Manaus */
export function sunTimes(date) {
  const localDay = Math.floor((date.getTime() + UTC_OFFSET_MS) / DAY_MS);
  const days = localDay - Math.floor(J2000_MS / DAY_MS) - LONGITUDE / 360;
  const anomaly = 357.5291 + 0.98560028 * days;
  const longitude = anomaly + 1.9148 * sin(anomaly) + 0.02 * sin(2 * anomaly) + 282.9372;
  const noon = J2000_MS + (days + 0.0053 * sin(anomaly) - 0.0069 * sin(2 * longitude)) * DAY_MS;
  const sinDeclination = sin(longitude) * sin(23.4397);
  const cosHour = (sin(-0.833) - sin(LATITUDE) * sinDeclination) / (cos(LATITUDE) * Math.sqrt(1 - sinDeclination ** 2));
  const half = (Math.acos(cosHour) / (2 * Math.PI)) * DAY_MS;
  return { sunrise: new Date(noon - half), sunset: new Date(noon + half) };
}

/** Quanto do dia claro já passou: 0 no nascer, 1 no pôr do sol; fora disso, é noite. @param {Date} date */
export function daylight(date) {
  const { sunrise, sunset } = sunTimes(date);
  return (date.getTime() - sunrise.getTime()) / (sunset.getTime() - sunrise.getTime());
}

/** @param {number} progress resultado de daylight() */
export const isNight = (progress) => progress < 0 || progress >= 1;
