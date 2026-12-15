import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBackup, backupFileName } from '../../src/services/backup.js';

test('backup contém apenas perfil, histórico e configurações', () => {
  const history = [{ id: 'h1', date: '2026-12-15', entry: '07:42', exit: '17:06', createdAt: '2026-12-15T10:00:00.000Z' }];
  const backup = buildBackup({ users: [], history, settings: [] });
  assert.equal(backup.app, 'Jornada 42h');
  assert.equal(backup.schemaVersion, 2);
  assert.deepEqual(Object.keys(backup.data), ['users', 'history', 'settings']);
  assert.deepEqual(backup.data.history, history);
  assert.ok(!Number.isNaN(Date.parse(backup.exportedAt)));
});

test('nome do arquivo de exportação', () => {
  assert.equal(backupFileName(new Date(2026, 11, 5)), 'jornada-42h-backup-2026-12-05.json');
});
