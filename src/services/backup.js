/** Exportação dos dados locais em JSON. */
const BACKUP_APP = 'Jornada 42h';
const BACKUP_SCHEMA_VERSION = 2;

/** @param {Record<string, object[]>} data conteúdo de cada store */
export function buildBackup(data) {
  return {
    app: BACKUP_APP,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    database: 'Jornada42hDB',
    exportedAt: new Date().toISOString(),
    data: { users: data.users ?? [], history: data.history ?? [], settings: data.settings ?? [] },
  };
}

/** jornada-42h-backup-AAAA-MM-DD.json */
export function backupFileName(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `jornada-42h-backup-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.json`;
}

/** Faz o download de um objeto como arquivo JSON. @param {object} content @param {string} fileName */
export function downloadJson(content, fileName) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(content, null, 2)], { type: 'application/json' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: fileName });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
