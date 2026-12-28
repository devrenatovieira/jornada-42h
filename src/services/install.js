/** Instalação na tela inicial (Android e computador). No iPhone a instrução fica no cartão de lembretes. */

/** @typedef {Event & { prompt: () => Promise<unknown> }} InstallPromptEvent */

/** @type {InstallPromptEvent | null} */
let pending = null;
const events = new EventTarget();

/** @param {InstallPromptEvent | null} event */
function setPending(event) {
  pending = event;
  events.dispatchEvent(new Event('change'));
}

// O navegador avisa uma única vez, logo ao abrir: por isso o módulo já escuta ao ser importado.
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  setPending(/** @type {InstallPromptEvent} */ (event));
});
window.addEventListener('appinstalled', () => setPending(null));

export const canInstall = () => pending !== null;

/** Abre a confirmação do navegador (cada aviso só pode ser usado uma vez). */
export async function promptInstall() {
  const event = pending;
  setPending(null);
  await event?.prompt();
}

/** @param {() => void} listener @returns {() => void} para de ouvir */
export function onInstallChange(listener) {
  events.addEventListener('change', listener);
  return () => events.removeEventListener('change', listener);
}
