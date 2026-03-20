import { type DatabaseId, query } from '../db-pool.js';
import { formatDate, objectTypeLabel } from '../format.js';

interface FunctionRow {
  schema_name: string;
  name: string;
  obj_type: string;
  create_date: Date;
  modify_date: Date;
}

export async function listFunctions(
  database: DatabaseId,
  filter?: string,
  schema?: string,
): Promise<string> {
  const schemaName = schema ?? 'dbo';
  const hasFilter = filter !== undefined && filter !== '';

  const sqlText = hasFilter
    ? `SELECT s.name AS schema_name, o.name, o.type AS obj_type, o.create_date, o.modify_date
       FROM sys.objects o
       JOIN sys.schemas s ON o.schema_id = s.schema_id
       WHERE o.type IN ('FN','IF','TF')
         AND o.name LIKE @filter AND s.name = @schema
       ORDER BY o.modify_date DESC`
    : `SELECT TOP 50 s.name AS schema_name, o.name, o.type AS obj_type, o.create_date, o.modify_date
       FROM sys.objects o
       JOIN sys.schemas s ON o.schema_id = s.schema_id
       WHERE o.type IN ('FN','IF','TF')
         AND s.name = @schema
       ORDER BY o.modify_date DESC`;

  const params: Record<string, unknown> = { schema: schemaName };
  if (hasFilter) params.filter = filter;

  const rows = await query<FunctionRow>(database, sqlText, params);

  if (rows.length === 0) {
    return `No functions found in ${database}.`;
  }

  const lines = rows.map((r, i) => {
    const date = formatDate(r.modify_date);
    const typeLabel = objectTypeLabel(r.obj_type);
    return `${i + 1}. ${r.name} [${typeLabel}] (Modified: ${date})`;
  });

  return `Found ${rows.length} functions in ${database}:\n\n${lines.join('\n')}`;
}
