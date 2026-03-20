import { type DatabaseId, query } from '../db-pool.js';
import { validateIdentifier } from '../security.js';
import { formatMarkdownTable } from '../format.js';

export async function getTableDataSample(
  database: DatabaseId,
  name: string,
  schema?: string,
): Promise<string> {
  const schemaName = schema ?? 'dbo';

  // Validate identifiers to prevent SQL injection
  validateIdentifier(name);
  validateIdentifier(schemaName);

  // Verify table exists using parameterized query
  const check = await query(database,
    `SELECT 1 FROM sys.tables t
     JOIN sys.schemas s ON t.schema_id = s.schema_id
     WHERE t.name = @name AND s.name = @schema`,
    { name, schema: schemaName },
  );

  if (check.length === 0) {
    return `Table not found: ${schemaName}.${name} in ${database}`;
  }

  // Safe: identifiers validated + bracket-quoted
  const rows = await query(database,
    `SELECT TOP 5 * FROM [${schemaName}].[${name}]`,
  );

  if (rows.length === 0) {
    return `Table ${schemaName}.${name} exists but contains no data.`;
  }

  const table = formatMarkdownTable(rows);
  return `Sample data from ${schemaName}.${name} in ${database} (${rows.length} rows):\n\n${table}`;
}
