import { type DatabaseId, query } from '../db-pool.js';

interface ModuleRow {
  definition: string | null;
}

export async function getView(
  database: DatabaseId,
  name: string,
  schema?: string,
): Promise<string> {
  const schemaName = schema ?? 'dbo';
  const fullName = `${schemaName}.${name}`;

  const rows = await query<ModuleRow>(
    database,
    `SELECT definition FROM sys.sql_modules WHERE object_id = OBJECT_ID(@fullName)`,
    { fullName },
  );

  if (rows.length === 0 || !rows[0].definition) {
    return `View not found: ${fullName} in ${database}`;
  }

  return `View: ${name}\nDatabase: ${database}\n---\n${rows[0].definition}`;
}
