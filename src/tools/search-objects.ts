import { type DatabaseId, query } from '../db-pool.js';
import { formatDate, objectTypeLabel, OBJECT_TYPE_ORDER } from '../format.js';

interface ObjectRow {
  schema_name: string;
  name: string;
  obj_type: string;
  modify_date: Date;
}

export async function searchObjects(
  database: DatabaseId,
  filter: string,
  schema?: string,
): Promise<string> {
  const schemaClause = schema ? 'AND s.name = @schema' : '';
  const sqlText = `
    SELECT TOP 200 s.name AS schema_name, o.name, o.type AS obj_type, o.modify_date
    FROM sys.objects o
    JOIN sys.schemas s ON o.schema_id = s.schema_id
    WHERE o.name LIKE @filter
      AND o.type IN ('P','V','U','FN','IF','TF')
      ${schemaClause}
    ORDER BY o.type, o.name`;

  const params: Record<string, unknown> = { filter };
  if (schema) params.schema = schema;

  const rows = await query<ObjectRow>(database, sqlText, params);

  if (rows.length === 0) {
    return `No objects matching "${filter}" in ${database}.`;
  }

  // Group by type
  const groups = new Map<string, ObjectRow[]>();
  for (const row of rows) {
    const type = row.obj_type.trim();
    if (!groups.has(type)) groups.set(type, []);
    groups.get(type)!.push(row);
  }

  const parts: string[] = [];
  let counter = 0;
  for (const type of OBJECT_TYPE_ORDER) {
    const group = groups.get(type);
    if (!group) continue;
    parts.push(`\n[${objectTypeLabel(type)}]`);
    for (const r of group) {
      counter++;
      const date = formatDate(r.modify_date);
      parts.push(`${counter}. ${r.name} (${r.schema_name}, Modified: ${date})`);
    }
  }

  return `Found ${rows.length} objects matching "${filter}" in ${database}:\n${parts.join('\n')}`;
}
