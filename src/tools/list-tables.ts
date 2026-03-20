import { type DatabaseId, query } from '../db-pool.js';
import { formatDate } from '../format.js';

interface TableRow {
  schema_name: string;
  name: string;
  row_count: number;
  create_date: Date;
  modify_date: Date;
}

export async function listTables(
  database: DatabaseId,
  filter?: string,
  schema?: string,
): Promise<string> {
  const schemaName = schema ?? 'dbo';
  const hasFilter = filter !== undefined && filter !== '';

  const sqlText = hasFilter
    ? `SELECT s.name AS schema_name, t.name, p.rows AS row_count, t.create_date, t.modify_date
       FROM sys.tables t
       JOIN sys.schemas s ON t.schema_id = s.schema_id
       JOIN sys.partitions p ON t.object_id = p.object_id AND p.index_id IN (0, 1)
       WHERE t.name LIKE @filter AND s.name = @schema
       ORDER BY t.modify_date DESC`
    : `SELECT TOP 50 s.name AS schema_name, t.name, p.rows AS row_count, t.create_date, t.modify_date
       FROM sys.tables t
       JOIN sys.schemas s ON t.schema_id = s.schema_id
       JOIN sys.partitions p ON t.object_id = p.object_id AND p.index_id IN (0, 1)
       WHERE s.name = @schema
       ORDER BY t.modify_date DESC`;

  const params: Record<string, unknown> = { schema: schemaName };
  if (hasFilter) params.filter = filter;

  const rows = await query<TableRow>(database, sqlText, params);

  if (rows.length === 0) {
    return `No tables found in ${database}.`;
  }

  const lines = rows.map((r, i) => {
    const date = formatDate(r.modify_date);
    return `${i + 1}. ${r.name} (Rows: ${r.row_count}, Modified: ${date})`;
  });

  return `Found ${rows.length} tables in ${database}:\n\n${lines.join('\n')}`;
}
