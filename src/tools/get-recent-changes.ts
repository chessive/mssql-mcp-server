import { type DatabaseId, query } from '../db-pool.js';
import { formatDateTime, objectTypeLabel, OBJECT_TYPE_ORDER } from '../format.js';

interface ChangeRow {
  schema_name: string;
  name: string;
  obj_type: string;
  create_date: Date;
  modify_date: Date;
}
const MAX_DAYS = 365;

export async function getRecentChanges(
  database: DatabaseId,
  days?: number,
): Promise<string> {
  const d = Math.max(1, Math.min(days ?? 7, MAX_DAYS));

  const rows = await query<ChangeRow>(database, `
    SELECT s.name AS schema_name, o.name, o.type AS obj_type,
           o.create_date, o.modify_date
    FROM sys.objects o
    JOIN sys.schemas s ON o.schema_id = s.schema_id
    WHERE o.modify_date >= DATEADD(DAY, -@days, GETDATE())
      AND o.type IN ('P','V','U','FN','IF','TF')
    ORDER BY o.modify_date DESC
  `, { days: d });

  if (rows.length === 0) {
    return `No objects modified in last ${d} days in ${database}.`;
  }

  // Group by type
  const groups = new Map<string, ChangeRow[]>();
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
    parts.push(`\n[${objectTypeLabel(type)}] (${group.length})`);
    for (const r of group) {
      counter++;
      const date = formatDateTime(r.modify_date);
      parts.push(`${counter}. ${r.name} (${r.schema_name}, Modified: ${date})`);
    }
  }

  return `Objects modified in last ${d} days in ${database}:\n${parts.join('\n')}\n\nTotal: ${rows.length} objects`;
}
