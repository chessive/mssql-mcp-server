import { getDatabaseIds, getConnectionInfo, query } from '../db-pool.js';

export async function listDatabases(test?: boolean): Promise<string> {
  const ids = getDatabaseIds();
  if (ids.length === 0) {
    return 'No databases configured. See databases.example.json for setup.';
  }

  const lines: string[] = [];
  for (const id of ids) {
    try {
      const info = getConnectionInfo(id);
      let status = '';
      if (test) {
        try {
          await query(id, 'SELECT 1 AS ok');
          status = ' [Connected]';
        } catch {
          status = ' [Connection Failed]';
        }
      }
      lines.push(`- ${id}: ${info.host}:${info.port}/${info.database}${status}`);
    } catch {
      lines.push(`- ${id}: [Incomplete config — check host/database/user]`);
    }
  }

  const header = test
    ? `Configured databases (${ids.length}, with connection test):`
    : `Configured databases (${ids.length}):`;
  return `${header}\n\n${lines.join('\n')}`;
}
