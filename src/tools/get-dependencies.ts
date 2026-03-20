import { type DatabaseId, query } from '../db-pool.js';
import { objectTypeLabel } from '../format.js';

interface DepRow {
  ref_schema: string;
  ref_name: string;
  ref_type: string | null;
}

type Direction = 'references' | 'referenced-by' | 'both';

export async function getDependencies(
  database: DatabaseId,
  name: string,
  schema?: string,
  direction?: Direction,
): Promise<string> {
  const schemaName = schema ?? 'dbo';
  const fullName = `${schemaName}.${name}`;
  const dir = direction ?? 'both';

  const parts: string[] = [`Dependencies for: ${fullName} (${database})`];

  if (dir === 'references' || dir === 'both') {
    const rows = await query<DepRow>(database, `
      SELECT
        COALESCE(d.referenced_schema_name, 'dbo') AS ref_schema,
        d.referenced_entity_name AS ref_name,
        o.type AS ref_type
      FROM sys.sql_expression_dependencies d
      LEFT JOIN sys.objects o
        ON o.object_id = OBJECT_ID(COALESCE(d.referenced_schema_name, 'dbo') + '.' + d.referenced_entity_name)
      WHERE d.referencing_id = OBJECT_ID(@fullName)
      ORDER BY d.referenced_entity_name
    `, { fullName });

    parts.push('');
    parts.push('## References (depends on):');
    if (rows.length === 0) {
      parts.push('(none)');
    } else {
      rows.forEach((r, i) => {
        const typeLabel = r.ref_type ? ` [${objectTypeLabel(r.ref_type)}]` : '';
        parts.push(`${i + 1}. ${r.ref_name}${typeLabel} (${r.ref_schema})`);
      });
    }
  }

  if (dir === 'referenced-by' || dir === 'both') {
    const rows = await query<DepRow>(database, `
      SELECT
        OBJECT_SCHEMA_NAME(d.referencing_id) AS ref_schema,
        OBJECT_NAME(d.referencing_id) AS ref_name,
        o.type AS ref_type
      FROM sys.sql_expression_dependencies d
      JOIN sys.objects o ON o.object_id = d.referencing_id
      WHERE d.referenced_id = OBJECT_ID(@fullName)
      ORDER BY ref_name
    `, { fullName });

    parts.push('');
    parts.push('## Referenced by (used by):');
    if (rows.length === 0) {
      parts.push('(none)');
    } else {
      rows.forEach((r, i) => {
        const typeLabel = r.ref_type ? ` [${objectTypeLabel(r.ref_type)}]` : '';
        parts.push(`${i + 1}. ${r.ref_name}${typeLabel} (${r.ref_schema})`);
      });
    }
  }

  return parts.join('\n');
}
