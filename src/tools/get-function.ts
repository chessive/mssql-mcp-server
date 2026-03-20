import { type DatabaseId, query } from '../db-pool.js';
import { objectTypeLabel } from '../format.js';

interface FunctionRow {
  definition: string | null;
  obj_type: string;
}

export async function getFunction(
  database: DatabaseId,
  name: string,
  schema?: string,
): Promise<string> {
  const schemaName = schema ?? 'dbo';
  const fullName = `${schemaName}.${name}`;

  const rows = await query<FunctionRow>(
    database,
    `SELECT sm.definition, o.type AS obj_type
     FROM sys.sql_modules sm
     JOIN sys.objects o ON sm.object_id = o.object_id
     WHERE sm.object_id = OBJECT_ID(@fullName)
       AND o.type IN ('FN','IF','TF')`,
    { fullName },
  );

  if (rows.length === 0 || !rows[0].definition) {
    return `Function not found: ${fullName} in ${database}`;
  }

  const typeLabel = objectTypeLabel(rows[0].obj_type);
  return `Function: ${name} (${typeLabel})\nDatabase: ${database}\n---\n${rows[0].definition}`;
}
