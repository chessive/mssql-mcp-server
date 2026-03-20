import { type DatabaseId, query } from '../db-pool.js';
import { validateDDL } from '../security.js';

export async function executeDDL(
  database: DatabaseId,
  sql: string,
): Promise<string> {
  validateDDL(sql);

  // 다중 문(multi-statement) 주입 방지
  if (sql.includes(';')) {
    throw new Error('Blocked by security policy: semicolons (;) are not allowed.');
  }

  await query(database, sql);

  // Extract object name from SQL for confirmation message
  const match = sql.match(/(?:CREATE|ALTER)\s+(?:OR\s+ALTER\s+)?(?:PROCEDURE|VIEW)\s+(?:\[?\w+\]?\.)?\[?(\w+)\]?/i);
  const objectName = match?.[1] ?? '(unknown)';
  const action = sql.trim().toUpperCase().startsWith('ALTER') ? 'altered' : 'created';

  return `Successfully ${action}: ${objectName} on ${database}`;
}
