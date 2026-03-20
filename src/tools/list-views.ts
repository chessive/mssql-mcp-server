import { type DatabaseId, query } from '../db-pool.js';
import { formatDate } from '../format.js';

interface ViewRow {
  schema_name: string;
  name: string;
  create_date: Date;
  modify_date: Date;
}

export async function listViews(
  database: DatabaseId,
  filter?: string,
  schema?: string,
): Promise<string> {
  const schemaName = schema ?? 'dbo';
  const hasFilter = filter !== undefined && filter !== '';

  const sqlText = hasFilter
    ? `SELECT s.name AS schema_name, v.name, v.create_date, v.modify_date
       FROM sys.views v
       JOIN sys.schemas s ON v.schema_id = s.schema_id
       WHERE v.name LIKE @filter AND s.name = @schema
       ORDER BY v.modify_date DESC`
    : `SELECT TOP 50 s.name AS schema_name, v.name, v.create_date, v.modify_date
       FROM sys.views v
       JOIN sys.schemas s ON v.schema_id = s.schema_id
       WHERE s.name = @schema
       ORDER BY v.modify_date DESC`;

  const params: Record<string, unknown> = { schema: schemaName };
  if (hasFilter) params.filter = filter;

  const rows = await query<ViewRow>(database, sqlText, params);

  if (rows.length === 0) {
    return `No views found in ${database}.`;
  }

  const lines = rows.map((r, i) => {
    const date = formatDate(r.modify_date);
    return `${i + 1}. ${r.name} (Modified: ${date})`;
  });

  return `Found ${rows.length} views in ${database}:\n\n${lines.join('\n')}`;
}
