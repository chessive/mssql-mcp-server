import { type DatabaseId, query } from '../db-pool.js';
import { validateSelectQuery } from '../security.js';
import { formatMarkdownTable } from '../format.js';

const DEFAULT_MAX_ROWS = 100;
const MAX_ROWS_LIMIT = 500;

export async function executeQuery(
  database: DatabaseId,
  sqlText: string,
  maxRows?: number,
): Promise<string> {
  validateSelectQuery(sqlText);

  // 다중 문(multi-statement) 주입 방지
  if (sqlText.includes(';')) {
    throw new Error('Blocked by security policy: semicolons (;) are not allowed.');
  }

  const limit = Math.min(maxRows ?? DEFAULT_MAX_ROWS, MAX_ROWS_LIMIT);

  // Wrap with TOP to enforce row limit
  const wrappedSql = applyTopLimit(sqlText, limit);

  const rows = await query(database, wrappedSql);

  if (rows.length === 0) {
    return 'Query returned no results.';
  }

  // CTE는 TOP을 자동 삽입하지 않으므로(사용자 명시에 의존) 반환 단계에서 한 번 더 자른다.
  const limited = rows.length > limit ? rows.slice(0, limit) : rows;
  const truncated = rows.length > limit ? ` — truncated from ${rows.length}` : '';

  const table = formatMarkdownTable(limited);
  return `Query executed on ${database} (${limited.length} rows${truncated}):\n\n${table}`;
}

export function applyTopLimit(sql: string, limit: number): string {
  const trimmed = sql.trim();

  // CTE(WITH …)는 최종 SELECT의 위치를 정규식으로 특정할 수 없다.
  // 잘못 삽입하면 CTE 내부 SELECT가 잘려 집계 결과가 조용히 달라지므로,
  // 자동 삽입 대신 명시적 행 제한을 요구한다(무제한 조회 방지).
  if (/^WITH\s/i.test(trimmed)) {
    const hasTop = /\bTOP\s*\(?\s*\d/i.test(trimmed);
    const hasFetch = /\bFETCH\s+(?:FIRST|NEXT)\s/i.test(trimmed);
    if (!hasTop && !hasFetch) {
      throw new Error(
        `CTE queries must specify an explicit row limit (max ${limit}): ` +
        'add TOP n to the final SELECT, or use OFFSET … FETCH NEXT n ROWS ONLY.',
      );
    }
    return trimmed;
  }

  // If already has TOP, don't add another (ALL/DISTINCT 뒤에 오는 TOP도 인식)
  if (/^SELECT\s+(?:ALL\s+|DISTINCT\s+)?TOP\s/i.test(trimmed)) {
    return trimmed;
  }
  // Insert TOP after SELECT [ALL|DISTINCT]
  return trimmed.replace(/^SELECT(\s+(?:ALL|DISTINCT))?/i, (match) => `${match} TOP ${limit}`);
}
