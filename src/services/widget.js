/**
 * Widget do app Android (pasta android/): o app abre este site e oferece `window.ZireAndroid`.
 * A chegada informada no Início vai para o widget; a marcada no widget entra no histórico daqui.
 * No navegador comum nada disto roda.
 */
import { toISODate } from '../core/calculations.js';
import { listHistory, saveQuery } from '../database/historyRepository.js';
import { getClockOffset, getEntryWindow } from '../database/settingsRepository.js';

export const APK_URL = './downloads/zire-timer.apk';

/**
 * @typedef {object} AndroidBridge
 * @property {() => string} arrival
 * @property {() => boolean} arrivalPending
 * @property {() => void} confirmArrival
 * @property {(date: string, entry: string, min: string, max: string, offset: number) => void} setShift
 * @property {() => boolean} addWidget
 * @property {(name: string, content: string) => void} saveJson
 */

/** @returns {AndroidBridge | undefined} */
export const androidApp = () => /** @type {any} */ (window).ZireAndroid;

/** Android no navegador: dá para oferecer o app. */
export const canGetAndroidApp = () => !androidApp() && /Android/.test(navigator.userAgent);

/**
 * Traz a chegada do widget: a marcada no botão dele ou, se aqui não houver nenhuma hoje, a que ele guardou.
 * Só confirma depois de gravar: se o app fechar no meio, ela é lida de novo na próxima vez.
 * @returns {Promise<boolean>} se havia uma nova
 */
export async function importArrival() {
  const app = androidApp();
  if (!app) return false;
  const entry = app.arrival();
  const [last] = await listHistory(1);
  const known = last?.date === toISODate(new Date()) ? last.entry : '';
  const isNew = Boolean(entry) && entry !== known && (!known || app.arrivalPending());
  try {
    if (isNew) await saveQuery(entry);
  } finally {
    app.confirmArrival();
  }
  return isNew;
}

/** Envia ao widget a última chegada de hoje e as configurações do ponto. */
export async function syncWidget() {
  const app = androidApp();
  if (!app) return;
  const [[last], entryWindow, offset] = await Promise.all([listHistory(1), getEntryWindow(), getClockOffset()]);
  const today = toISODate(new Date());
  app.setShift(today, last?.date === today ? last.entry : '', entryWindow.minimumEntry, entryWindow.maximumEntry, offset);
}

/** Mantém os dois lados em dia. @param {() => void} onArrival chamada quando chega um horário marcado no widget */
export function startWidgetSync(onArrival) {
  if (!androidApp()) return;
  const sync = () => syncWidget().catch((error) => console.warn('Widget não atualizado:', error));
  window.addEventListener('hashchange', () => void sync());
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState === 'visible' && (await importArrival().catch(() => false))) onArrival();
    await sync();
  });
  void sync();
}
