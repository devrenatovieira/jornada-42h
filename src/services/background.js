/** Aplica o fundo escolhido e prepara as imagens enviadas pelo usuário. O id é espelhado no localStorage para evitar "flash" ao abrir. */
import { LIVE_BACKGROUND, fitWithin, isSystemBackground } from '../core/backgrounds.js';
import { getBackgroundImage } from '../database/backgroundsRepository.js';
import { updateBarColor } from './theme.js';

const KEY = 'j42h:background';
/** Suficiente para telas grandes sem ocupar muito espaço no aparelho. */
const MAX_SIDE = 2560;
const MAX_FILE_BYTES = 30 * 1024 * 1024;

let imageUrl = '';
let request = 0;

/**
 * Mostra o fundo; se a imagem do usuário não existir mais, volta ao padrão.
 * @param {string} id tema do sistema, imagem do usuário ou o padrão
 */
export async function applyBackground(id) {
  const current = ++request;
  const custom = id === LIVE_BACKGROUND || isSystemBackground(id) ? undefined : await getBackgroundImage(id);
  if (current !== request) return; // outra escolha foi feita enquanto a imagem carregava

  const root = document.documentElement;
  const previousUrl = imageUrl;
  imageUrl = custom ? URL.createObjectURL(custom.image) : '';
  if (custom) root.style.setProperty('--backdrop-image', `url("${imageUrl}")`);
  else root.style.removeProperty('--backdrop-image');
  if (previousUrl) URL.revokeObjectURL(previousUrl);

  root.dataset.backdrop = custom ? 'custom' : isSystemBackground(id) ? id : LIVE_BACKGROUND;
  updateBarColor();
  try {
    localStorage.setItem(KEY, root.dataset.backdrop);
  } catch {
    /* só evita o "flash" */
  }
}

/** Confere se o arquivo é mesmo uma imagem e a converte em JPEG de tamanho limitado. @param {File} file @returns {Promise<Blob>} */
export async function prepareImage(file) {
  if (file.size > MAX_FILE_BYTES) throw new Error('A imagem passa de 30 MB. Escolha uma menor.');
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('Não foi possível abrir este arquivo. Use uma imagem JPG, PNG ou WebP.');
  }
  const canvas = Object.assign(document.createElement('canvas'), fitWithin(bitmap.width, bitmap.height, MAX_SIDE));
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise((/** @type {(b: Blob | null) => void} */ resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.86));
  if (!blob) throw new Error('Não foi possível preparar esta imagem.');
  return blob;
}
