/** Imagens de fundo do usuário (store "backgrounds"). Ficam só neste aparelho. */
import { db, STORES, DatabaseError, createId, nowISO, requestToPromise, withTransaction } from './db.js';
import { MAX_CUSTOM_BACKGROUNDS } from '../core/backgrounds.js';

/** @typedef {{ id: string, name: string, image: Blob, createdAt: string }} CustomBackground */

/** Da mais antiga para a mais nova. @returns {Promise<CustomBackground[]>} */
export function listBackgrounds() {
  return db.getAllFromIndex(STORES.backgrounds, 'createdAt');
}

/** @param {string} id @returns {Promise<CustomBackground | undefined>} */
export function getBackgroundImage(id) {
  return db.get(STORES.backgrounds, id);
}

/** Conta e grava na mesma transação, para o limite valer também com duas abas abertas. @param {string} name @param {Blob} image */
export function addBackground(name, image) {
  return withTransaction(STORES.backgrounds, 'readwrite', async ({ backgrounds }) => {
    if ((await requestToPromise(backgrounds.count())) >= MAX_CUSTOM_BACKGROUNDS) {
      throw new DatabaseError(`Você já tem ${MAX_CUSTOM_BACKGROUNDS} imagens. Remova uma para adicionar outra.`, 'constraint');
    }
    /** @type {CustomBackground} */
    const record = { id: createId(), name, image, createdAt: nowISO() };
    await requestToPromise(backgrounds.add(record));
    return record;
  });
}

/** @param {string} id */
export function deleteBackground(id) {
  return db.delete(STORES.backgrounds, id);
}
