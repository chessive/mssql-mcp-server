import { type DatabaseId, query } from '../db-pool.js';

interface ParamRow {
  name: string;
  type_name: string;
  max_length: number;
  precision: number;
  scale: number;
  is_output: string;
  has_default: string;
}

export async function getProcedureParams(
  database: DatabaseId,
  name: string,
  schema?: string,
): Promise<string> {
  const schemaName = schema ?? 'dbo';
  const fullName = `${schemaName}.${name}`;

  const rows = await query<ParamRow>(database, `
    SELECT
      p.name,
      tp.name AS type_name,
      p.max_length,
      p.precision,
      p.scale,
      CASE p.is_output WHEN 1 THEN 'YES' ELSE 'NO' END AS is_output,
      CASE p.has_default_value WHEN 1 THEN 'YES' ELSE 'NO' END AS has_default
    FROM sys.parameters p
    JOIN sys.types tp ON p.user_type_id = tp.user_type_id
    WHERE p.object_id = OBJECT_ID(@fullName)
    ORDER BY p.parameter_id
  `, { fullName });

  if (rows.length === 0) {
    // Check if object exists but has no parameters
    const check = await query(database,
      `SELECT 1 FROM sys.objects WHERE object_id = OBJECT_ID(@fullName) AND type IN ('P','FN','IF','TF')`,
      { fullName },
    );

    if (check.length === 0) {
      return `Object not found: ${fullName} in ${database}`;
    }
    return `${fullName} has no parameters.`;
  }

  const lines: string[] = [];
  lines.push(`Parameters for ${fullName} (${database}):`);
  lines.push('');
  lines.push('| # | Name | Type | Output | Default |');
  lines.push('| --- | --- | --- | --- | --- |');

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const typeStr = formatParamType(r);
    lines.push(`| ${i + 1} | ${r.name} | ${typeStr} | ${r.is_output} | ${r.has_default} |`);
  }

  return lines.join('\n');
}

function formatParamType(r: ParamRow): string {
  const sizedTypes = ['varchar', 'nvarchar', 'char', 'nchar', 'varbinary', 'binary'];
  const precisionTypes = ['decimal', 'numeric'];

  if (sizedTypes.includes(r.type_name.toLowerCase())) {
    const len = r.max_length === -1 ? 'MAX' : String(r.type_name.startsWith('n') ? r.max_length / 2 : r.max_length);
    return `${r.type_name}(${len})`;
  }
  if (precisionTypes.includes(r.type_name.toLowerCase())) {
    return `${r.type_name}(${r.precision},${r.scale})`;
  }
  return r.type_name;
}
