import { type DatabaseId, query } from '../db-pool.js';
import { formatDate } from '../format.js';

interface ProcedureRow {
  schema_name: string;
  name: string;
  create_date: Date;
  modify_date: Date;
}

export async function listProcedures(
  database: DatabaseId,
  filter?: string,
  schema?: string,
): Promise<string> {
  const schemaName = schema ?? 'dbo';
  const hasFilter = filter !== undefined && filter !== '';

  const sqlText = hasFilter
    ? `SELECT s.name AS schema_name, p.name, p.create_date, p.modify_date
       FROM sys.procedures p
       JOIN sys.schemas s ON p.schema_id = s.schema_id
       WHERE p.name LIKE @filter AND s.name = @schema
       ORDER BY p.modify_date DESC`
    : `SELECT TOP 50 s.name AS schema_name, p.name, p.create_date, p.modify_date
       FROM sys.procedures p
       JOIN sys.schemas s ON p.schema_id = s.schema_id
       WHERE s.name = @schema
       ORDER BY p.modify_date DESC`;

  const params: Record<string, unknown> = { schema: schemaName };
  if (hasFilter) params.filter = filter;

  const rows = await query<ProcedureRow>(database, sqlText, params);

  if (rows.length === 0) {
    return `No procedures found in ${database}.`;
  }

  const lines = rows.map((r, i) => {
    const date = formatDate(r.modify_date);
    return `${i + 1}. ${r.name} (Modified: ${date})`;
  });

  return `Found ${rows.length} procedures in ${database}:\n\n${lines.join('\n')}`;
}
