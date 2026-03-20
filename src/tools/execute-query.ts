import { type DatabaseId, query } from '../db-pool.js';
import { validateSelectQuery } from '../security.js';
import { formatMarkdownTable } from '../format.js';

const DEFAULT_MAX_ROWS = 100;
const MAX_ROWS_LIMIT = 500;

export async function executeQuery(
  database: DatabaseId,
  sqlText: string,
  maxRows?: number,
): Promise<string> {
  validateSelectQuery(sqlText);

  // 다중 문(multi-statement) 주입 방지
  if (sqlText.includes(';')) {
    throw new Error('Blocked by security policy: semicolons (;) are not allowed.');
  }

  const limit = Math.min(maxRows ?? DEFAULT_MAX_ROWS, MAX_ROWS_LIMIT);

  // Wrap with TOP to enforce row limit
  const wrappedSql = applyTopLimit(sqlText, limit);

  const rows = await query(database, wrappedSql);

  if (rows.length === 0) {
    return 'Query returned no results.';
  }

  const table = formatMarkdownTable(rows);
  return `Query executed on ${database} (${rows.length} rows):\n\n${table}`;
}

function applyTopLimit(sql: string, limit: number): string {
  const trimmed = sql.trim();
  // If already has TOP, don't add another
  if (/^SELECT\s+TOP\s/i.test(trimmed)) {
    return trimmed;
  }
  // Insert TOP after SELECT [ALL|DISTINCT]
  return trimmed.replace(/^SELECT(\s+(?:ALL|DISTINCT))?/i, (match) => `${match} TOP ${limit}`);
}
