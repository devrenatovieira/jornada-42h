/**
 * Camada de acesso ao IndexedDB (Jornada42hDB, versão 1).
 * Toda a persistência passa por aqui: abertura/upgrade do banco, transações e mapeamento de erros.
 * Os dados ficam somente no navegador/dispositivo atual — nada é enviado para servidores.
 */

export const DB_NAME = 'Jornada42hDB';
/** v1: users, journeys, favorites, settings · v2: users, history, settings (dados da v1 migrados) · v3: + backgrounds. */
export const DB_VERSION = 3;

export const STORES = Object.freeze({
  users: 'users',
  history: 'history',
  settings: 'settings',
  backgrounds: 'backgrounds',
});

const ALL_STORES = Object.freeze(Object.values(STORES));

/** Erro de persistência com código estável para a interface. */
export class DatabaseError extends Error {
  /**
   * @param {string} message mensagem amigável (PT-BR)
   * @param {'unsupported' | 'open' | 'blocked' | 'constraint' | 'not-found' | 'quota' | 'transaction'} code
   * @param {unknown} [cause]
   */
  constructor(message, code, cause) {
    super(message);
    this.name = 'DatabaseError';
    this.code = code;
    this.cause = cause;
  }
}

/**
 * Cria/atualiza o schema. Chamado automaticamente na primeira utilização.
 * @param {IDBDatabase} db
 * @param {IDBTransaction} tx transação de upgrade
 * @param {number} oldVersion
 */
function upgradeSchema(db, tx, oldVersion) {
  if (oldVersion < 1) {
    db.createObjectStore(STORES.users, { keyPath: 'id' });
    db.createObjectStore(STORES.settings, { keyPath: 'id' });
  }
  if (oldVersion < 2) {
    const history = db.createObjectStore(STORES.history, { keyPath: 'id' });
    history.createIndex('createdAt', 'createdAt');
    // Mesma entrada no mesmo dia = uma única consulta (atualizada), sem duplicidade.
    history.createIndex('dateEntry', ['date', 'entry'], { unique: true });
    if (oldVersion === 1) migrateFromV1(db, tx, history);
  }
  if (oldVersion < 3) {
    db.createObjectStore(STORES.backgrounds, { keyPath: 'id' }).createIndex('createdAt', 'createdAt');
  }
}

/**
 * Preserva os dados da v1: jornadas registradas e favoritos viram consultas no histórico
 * (data, entrada e saída prevista). Depois os stores antigos são removidos.
 * @param {IDBDatabase} db @param {IDBTransaction} tx @param {IDBObjectStore} history
 */
function migrateFromV1(db, tx, history) {
  const legacy = ['journeys', 'favorites'].filter((name) => db.objectStoreNames.contains(name));
  const loaded = {};
  let pending = legacy.length;
  const finish = () => {
    /** @type {Map<string, object>} */
    const byKey = new Map();
    const add = (date, entry, exit, createdAt) => {
      if (!date || !entry || !exit) return;
      const key = `${date}|${entry}`;
      const current = /** @type {any} */ (byKey.get(key));
      if (!current || current.createdAt < createdAt) {
        byKey.set(key, { id: current?.id ?? createId(), date, entry, exit, createdAt });
      }
    };
    for (const j of loaded.journeys ?? []) add(j.date, j.entry, j.expectedExit, j.createdAt ?? nowISO());
    for (const f of loaded.favorites ?? []) {
      const createdAt = f.createdAt ?? nowISO();
      add(isoToLocalDate(createdAt), f.entry, f.exit, createdAt);
    }
    byKey.forEach((record) => history.add(record));
    legacy.forEach((name) => db.deleteObjectStore(name));
  };
  if (!pending) return;
  for (const name of legacy) {
    const request = tx.objectStore(name).getAll();
    request.onsuccess = () => {
      loaded[name] = request.result;
      pending -= 1;
      if (pending === 0) finish();
    };
  }
}

/** Timestamp ISO (UTC) → "YYYY-MM-DD" local. @param {string} iso */
function isoToLocalDate(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** @param {unknown} error */
function mapError(error) {
  if (error instanceof DatabaseError) return error;
  const name = /** @type {{ name?: string }} */ (error)?.name;
  if (name === 'ConstraintError') return new DatabaseError('Registro duplicado.', 'constraint', error);
  if (name === 'QuotaExceededError') return new DatabaseError('Espaço de armazenamento do navegador esgotado.', 'quota', error);
  return new DatabaseError('Falha ao acessar o banco de dados local.', 'transaction', error);
}

/** @type {Promise<IDBDatabase> | null} */
let dbPromise = null;

/**
 * Abre (e cria, se necessário) o banco. A conexão é reaproveitada.
 * @returns {Promise<IDBDatabase>}
 */
export function openDatabase() {
  if (dbPromise) return dbPromise;
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new DatabaseError('Este navegador não suporta IndexedDB.', 'unsupported'));
  }
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = (event) =>
      upgradeSchema(request.result, /** @type {IDBTransaction} */ (request.transaction), event.oldVersion);
    request.onblocked = () =>
      reject(new DatabaseError('Feche outras abas do Zire Timer para atualizar o banco de dados.', 'blocked'));
    request.onerror = () => reject(new DatabaseError('Não foi possível abrir o banco de dados local.', 'open', request.error));
    request.onsuccess = () => {
      const db = request.result;
      // Outra aba pediu upgrade/exclusão: libera a conexão para não travar.
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      db.onclose = () => {
        dbPromise = null;
      };
      resolve(db);
    };
  });
  dbPromise.catch(() => {
    dbPromise = null;
  });
  return dbPromise;
}

/**
 * Executa `work` dentro de uma transação e resolve somente após o commit (oncomplete).
 * Se `work` lançar ou alguma requisição falhar, a transação é abortada e nada é gravado.
 *
 * @template T
 * @param {string | string[]} storeNames
 * @param {IDBTransactionMode} mode
 * @param {(stores: Record<string, IDBObjectStore>, tx: IDBTransaction) => T | Promise<T>} work
 * @returns {Promise<Awaited<T>>}
 */
export async function withTransaction(storeNames, mode, work) {
  const db = await openDatabase();
  const names = Array.isArray(storeNames) ? storeNames : [storeNames];
  return new Promise((resolve, reject) => {
    let tx;
    try {
      tx = db.transaction(names, mode);
    } catch (error) {
      reject(mapError(error));
      return;
    }
    /** @type {Record<string, IDBObjectStore>} */
    const stores = Object.fromEntries(names.map((name) => [name, tx.objectStore(name)]));
    let result;
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(mapError(tx.error));
    tx.onerror = (event) => {
      // Evita que o erro "borbulhe" como não tratado; onabort rejeita a promessa.
      event.preventDefault?.();
      reject(mapError(tx.error ?? /** @type {IDBRequest} */ (event.target)?.error));
    };
    Promise.resolve()
      .then(() => work(stores, tx))
      .then((value) => {
        result = value;
      })
      .catch((error) => {
        try {
          tx.abort();
        } catch {
          /* transação já finalizada */
        }
        reject(mapError(error));
      });
  });
}

/**
 * Converte um IDBRequest em Promise.
 * @template T
 * @param {IDBRequest<T>} request
 * @returns {Promise<T>}
 */
export function requestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** Operações CRUD simples usadas pelos repositórios. */
export const db = {
  /** @param {string} store @param {IDBValidKey} key */
  get(store, key) {
    return withTransaction(store, 'readonly', (s) => requestToPromise(s[store].get(key)));
  },
  /** @param {string} store @param {string} index */
  getAllFromIndex(store, index) {
    return withTransaction(store, 'readonly', (s) => requestToPromise(s[store].index(index).getAll()));
  },
  /** Insere ou substitui. @param {string} store @param {object} value */
  put(store, value) {
    return withTransaction(store, 'readwrite', (s) => requestToPromise(s[store].put(value))).then(() => value);
  },
  /** @param {string} store @param {IDBValidKey} key */
  delete(store, key) {
    return withTransaction(store, 'readwrite', (s) => requestToPromise(s[store].delete(key)));
  },
};

/** Lê todos os stores de uma vez (consistente, uma só transação). */
export function readAllStores() {
  return withTransaction([...ALL_STORES], 'readonly', async (s) => {
    const entries = await Promise.all(ALL_STORES.map(async (name) => [name, await requestToPromise(s[name].getAll())]));
    return /** @type {Record<string, object[]>} */ (Object.fromEntries(entries));
  });
}

/** Apaga todos os registros de todos os stores (mantém o banco e o schema). */
export function clearAllStores() {
  return withTransaction([...ALL_STORES], 'readwrite', async (s) => {
    for (const name of ALL_STORES) await requestToPromise(s[name].clear());
  });
}

/** Gera um ID único (UUID v4 quando disponível). */
export function createId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Timestamp ISO 8601 em UTC. */
export function nowISO() {
  return new Date().toISOString();
}
