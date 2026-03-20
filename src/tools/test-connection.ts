import { type DatabaseId, query, getConnectionInfo } from '../db-pool.js';

export async function testConnection(database: DatabaseId): Promise<string> {
  await query(database, 'SELECT 1 AS ok');
  const info = getConnectionInfo(database);
  return [
    `Connection to ${database} successful.`,
    `Server: ${info.host}:${info.port}`,
    `Database: ${info.database}`,
  ].join('\n');
}
