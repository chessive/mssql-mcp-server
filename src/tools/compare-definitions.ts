import { type DatabaseId, query } from '../db-pool.js';

interface ModuleRow {
  definition: string | null;
}

export async function compareDefinitions(
  name: string,
  database1: DatabaseId,
  database2: DatabaseId,
  schema?: string,
): Promise<string> {
  if (database1 === database2) {
    return `Cannot compare the same database ("${database1}"). Specify two different databases.`;
  }

  const schemaName = schema ?? 'dbo';
  const fullName = `${schemaName}.${name}`;

  const sql = `SELECT definition FROM sys.sql_modules WHERE object_id = OBJECT_ID(@fullName)`;

  const [rows1, rows2] = await Promise.all([
    query<ModuleRow>(database1, sql, { fullName }),
    query<ModuleRow>(database2, sql, { fullName }),
  ]);

  const def1 = rows1[0]?.definition ?? null;
  const def2 = rows2[0]?.definition ?? null;

  if (!def1 && !def2) {
    return `Object not found in either database: ${fullName}`;
  }
  if (!def1) {
    return `Object exists only in ${database2} (not found in ${database1}):\n---\n${def2}`;
  }
  if (!def2) {
    return `Object exists only in ${database1} (not found in ${database2}):\n---\n${def1}`;
  }

  if (def1 === def2) {
    return `Identical: ${fullName} is the same in ${database1} and ${database2}.`;
  }

  return formatDiff(fullName, database1, database2, def1, def2);
}

function formatDiff(
  name: string, db1: string, db2: string,
  def1: string, def2: string,
): string {
  const lines1 = def1.split('\n');
  const lines2 = def2.split('\n');
  const parts: string[] = [];
  parts.push(`Differences in ${name} between ${db1} and ${db2}:\n`);

  const maxLines = Math.max(lines1.length, lines2.length);
  let diffCount = 0;
  for (let i = 0; i < maxLines; i++) {
    const l1 = lines1[i] ?? '';
    const l2 = lines2[i] ?? '';
    if (l1 !== l2) {
      diffCount++;
      parts.push(`Line ${i + 1}:`);
      parts.push(`  ${db1}: ${l1}`);
      parts.push(`  ${db2}: ${l2}`);
    }
  }

  parts.push(`\n${diffCount} line(s) differ.`);
  return parts.join('\n');
}
