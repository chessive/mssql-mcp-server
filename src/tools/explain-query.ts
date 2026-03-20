import { type DatabaseId, queryRaw } from '../db-pool.js';
import { validateSelectQuery } from '../security.js';

export async function explainQuery(
  database: DatabaseId,
  sqlQuery: string,
): Promise<string> {
  validateSelectQuery(sqlQuery);

  // 다중 문(multi-statement) 주입 방지 — queryRaw는 raw SQL이므로 추가 방어
  if (sqlQuery.includes(';')) {
    throw new Error('Blocked by security policy: semicolons (;) are not allowed.');
  }

  const result = await queryRaw(
    database,
    `SET SHOWPLAN_TEXT ON;\n${sqlQuery};\nSET SHOWPLAN_TEXT OFF;`,
  );

  const planLines: string[] = [];
  const recordsets = result.recordsets as any[];
  for (const recordset of recordsets) {
    for (const row of recordset) {
      const text = row['StmtText'] ?? row[Object.keys(row)[0]];
      if (text) planLines.push(String(text));
    }
  }

  if (planLines.length === 0) {
    return 'No execution plan generated.';
  }

  return `Estimated execution plan on ${database}:\n\n\`\`\`\n${planLines.join('\n')}\n\`\`\``;
}
