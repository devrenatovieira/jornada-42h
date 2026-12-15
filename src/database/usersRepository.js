/** Perfil local (store "users"): apenas o nome. Sem e-mail, senha ou cadastro externo. */
import { db, STORES, nowISO } from './db.js';

const PROFILE_ID = 'local-profile';

/** @typedef {{ id: string, name: string, createdAt: string, updatedAt: string }} UserProfile */

/** @returns {Promise<UserProfile | null>} */
export async function getProfile() {
  return (await db.get(STORES.users, PROFILE_ID)) ?? null;
}

/**
 * Salva o nome (preserva campos existentes de versões anteriores).
 * @param {string} name
 * @returns {Promise<UserProfile>}
 */
export async function saveName(name) {
  const current = await getProfile();
  const now = nowISO();
  return db.put(STORES.users, {
    ...current,
    id: PROFILE_ID,
    name: String(name ?? '').trim().replace(/\s+/g, ' ').slice(0, 80),
    createdAt: current?.createdAt ?? now,
    updatedAt: now,
  });
}
