// Camada IndexedDB (Jornada42hDB v3) e migração a partir da v1.
import { test, expect } from '@playwright/test';
import { openApp } from './helpers.js';

test('banco v3 com users, history, settings e backgrounds', async ({ page }) => {
  await openApp(page);
  const info = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const req = indexedDB.open('Jornada42hDB');
        req.onsuccess = () => {
          const db = req.result;
          const index = db.transaction('history').objectStore('history').index('dateEntry');
          resolve({ version: db.version, stores: [...db.objectStoreNames].sort(), unique: index.unique });
          db.close();
        };
      }),
  );
  expect(info).toEqual({ version: 3, stores: ['backgrounds', 'history', 'settings', 'users'], unique: true });
});

test('historyRepository: salva, não duplica no mesmo dia, ordena e exclui', async ({ page }) => {
  await openApp(page);
  const result = await page.evaluate(async () => {
    const repo = await import('/src/database/historyRepository.js');
    const a = await repo.saveQuery('742', new Date(2026, 11, 14, 8));
    await repo.saveQuery('08:00', new Date(2026, 11, 14, 9));
    const again = await repo.saveQuery('07:42', new Date(2026, 11, 14, 10));
    await repo.saveQuery('07:42', new Date(2026, 11, 15, 8)); // outro dia = nova consulta
    let invalid = '';
    try {
      await repo.saveQuery('06:59');
    } catch (e) {
      invalid = e.message;
    }
    const list = await repo.listHistory();
    await repo.deleteQuery(a.id);
    return {
      first: { entry: a.entry, exit: a.exit, date: a.date },
      sameId: again.id === a.id,
      count: list.length,
      order: list.map((q) => `${q.date} ${q.entry}`),
      invalid,
      afterDelete: (await repo.listHistory()).length,
      limited: (await repo.listHistory(1)).length,
    };
  });
  expect(result.first).toEqual({ entry: '07:42', exit: '17:06', date: '2026-12-14' });
  expect(result.sameId).toBe(true);
  expect(result.count).toBe(3);
  expect(result.order).toEqual(['2026-12-15 07:42', '2026-12-14 07:42', '2026-12-14 08:00']);
  expect(result.invalid).toBe('Entrada não permitida antes de 07:00.');
  expect(result.afterDelete).toBe(2);
  expect(result.limited).toBe(1);
});

test('migração v1 → v3 preserva perfil, configurações, jornadas e favoritos', async ({ page }) => {
  // Página do mesmo domínio sem o app, para criar um banco no formato da versão 1.
  await page.goto('/manifest.json');
  await page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open('Jornada42hDB', 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          db.createObjectStore('users', { keyPath: 'id' });
          db.createObjectStore('journeys', { keyPath: 'id' }).createIndex('date', 'date', { unique: true });
          db.createObjectStore('favorites', { keyPath: 'id' }).createIndex('entry', 'entry', { unique: true });
          db.createObjectStore('settings', { keyPath: 'id' });
        };
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction(['users', 'journeys', 'favorites', 'settings'], 'readwrite');
          const t = '2026-12-10T12:00:00.000Z';
          tx.objectStore('users').put({ id: 'local-profile', name: 'Ana Lima', company: 'ACME', position: '', habitualEntry: '07:42', theme: 'dark', displayPreference: 'comfortable', createdAt: t, updatedAt: t });
          tx.objectStore('settings').put({ id: 'app-settings', minimumEntry: '07:00', maximumEntry: '08:30', dailyWorkMinutes: 504, breakMinutes: 60, theme: 'dark', updatedAt: t });
          tx.objectStore('journeys').put({ id: 'j1', date: '2026-12-09', entry: '07:42', breakStart: '11:30', breakEnd: '12:30', exit: '17:10', expectedExit: '17:06', workedMinutes: 508, expectedMinutes: 504, differenceMinutes: 4, createdAt: '2026-12-09T20:00:00.000Z', updatedAt: t });
          tx.objectStore('journeys').put({ id: 'j2', date: '2026-12-10', entry: '08:00', breakStart: '12:00', breakEnd: '13:00', exit: '17:24', expectedExit: '17:24', workedMinutes: 504, expectedMinutes: 504, differenceMinutes: 0, createdAt: '2026-12-10T20:00:00.000Z', updatedAt: t });
          tx.objectStore('favorites').put({ id: 'f1', entry: '07:30', exit: '16:54', description: 'Habitual', createdAt: t });
          tx.oncomplete = () => {
            db.close();
            resolve(undefined);
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
  );

  await openApp(page);
  await expect(page.getByTestId('greeting')).toHaveText('Olá, Ana!');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  const migrated = await page.evaluate(async () => {
    const { readAllStores, DB_VERSION } = await import('/src/database/db.js');
    const data = await readAllStores();
    return { version: DB_VERSION, history: data.history.map((h) => `${h.date} ${h.entry} ${h.exit}`).sort(), users: data.users.length };
  });
  expect(migrated.version).toBe(3);
  expect(migrated.users).toBe(1);
  expect(migrated.history).toEqual(['2026-12-09 07:42 17:06', '2026-12-10 07:30 16:54', '2026-12-10 08:00 17:24']);

  const stores = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const req = indexedDB.open('Jornada42hDB');
        req.onsuccess = () => {
          resolve([...req.result.objectStoreNames].sort());
          req.result.close();
        };
      }),
  );
  expect(stores).toEqual(['backgrounds', 'history', 'settings', 'users']);
});
