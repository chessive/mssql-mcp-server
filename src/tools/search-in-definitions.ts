import { type DatabaseId, query } from '../db-pool.js';
import { objectTypeLabel } from '../format.js';

interface DefRow {
  schema_name: string;
  name: string;
  obj_type: string;
  definition: string;
}

export async function searchInDefinitions(
  database: DatabaseId,
  search: string,
  schema?: string,
): Promise<string> {
  const schemaClause = schema ? "AND s.name = @schema" : '';
  const sqlText = `
    SELECT TOP 100 s.name AS schema_name, o.name, o.type AS obj_type, sm.definition
    FROM sys.sql_modules sm
    JOIN sys.objects o ON sm.object_id = o.object_id
    JOIN sys.schemas s ON o.schema_id = s.schema_id
    WHERE sm.definition LIKE '%' + @search + '%'
      AND o.type IN ('P','V','FN','IF','TF')
      ${schemaClause}
    ORDER BY o.type, o.name`;

  const params: Record<string, unknown> = { search };
  if (schema) params.schema = schema;

  const rows = await query<DefRow>(database, sqlText, params);

  if (rows.length === 0) {
    return `No objects containing "${search}" in ${database}.`;
  }

  const lines = rows.map((r, i) => {
    const typeLabel = objectTypeLabel(r.obj_type);
    const snippet = extractSnippet(r.definition, search);
    return `${i + 1}. ${r.name} [${typeLabel}] (${r.schema_name})\n   ${snippet}`;
  });

  return `Found ${rows.length} objects containing "${search}" in ${database}:\n\n${lines.join('\n\n')}`;
}

function extractSnippet(definition: string, search: string): string {
  const idx = definition.toLowerCase().indexOf(search.toLowerCase());
  if (idx === -1) return '';
  const start = Math.max(0, idx - 60);
  const end = Math.min(definition.length, idx + search.length + 60);
  let snippet = definition.slice(start, end).replace(/\s+/g, ' ').trim();
  if (start > 0) snippet = '...' + snippet;
  if (end < definition.length) snippet = snippet + '...';
  return snippet;
}
