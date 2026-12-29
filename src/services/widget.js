/**
 * Widget do app Android (pasta android/): o app abre este site e oferece `window.ZireAndroid`.
 * A chegada informada no Início vai para o widget; a marcada no widget entra no histórico daqui.
 * No navegador comum nada disto roda.
 */
import { toISODate } from '../core/calculations.js';
import { listHistory, saveQuery } from '../database/historyRepository.js';
import { getClockOffset, getEntryWindow } from '../database/settingsRepository.js';

export const APK_URL = './downloads/zire-timer.apk';
/** Versão do APK publicado: a mesma de android/build.sh. */
export const APK_VERSION = '1.1.0';

/**
 * @typedef {object} AndroidBridge
 * @property {() => string} arrival
 * @property {() => boolean} arrivalPending
 * @property {() => void} confirmArrival
 * @property {(date: string, entry: string, min: string, max: string, offset: number) => void} setShift
 * @property {() => boolean} addWidget
 * @property {(name: string, content: string) => void} saveJson
 * @property {() => string} [version] a partir do app 1.1.0, como os dois abaixo
 * @property {() => 'on' | 'off' | 'denied'} [reminders]
 * @property {(on: boolean) => void} [setReminders]
 */

/** @returns {AndroidBridge | undefined} */
export const androidApp = () => /** @type {any} */ (window).ZireAndroid;

/** Dentro do app: a versão instalada é mais antiga que a publicada? */
export function appOutdated() {
  const app = androidApp();
  return Boolean(app) && (app?.version?.() ?? '1.0').localeCompare(APK_VERSION, undefined, { numeric: true }) < 0;
}

/**
 * Endereço do APK novo para quem está dentro do app: o WebView não baixa arquivos, e o app entrega ao navegador
 * tudo que não começa com o https do site. O navegador volta para https sozinho.
 */
export const apkUpdateUrl = () => `http://${location.host}/downloads/zire-timer.apk`;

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
