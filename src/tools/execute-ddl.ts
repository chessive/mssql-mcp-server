import { type DatabaseId, query } from '../db-pool.js';
import { validateDDL } from '../security.js';

interface ModuleRow {
  definition: string | null;
}

/**
 * 대상 객체 이름 추출 (2-part까지) — validateDDL이 3-part name을 이미 거부한다.
 */
function extractTargetName(sql: string): string | null {
  const match = sql.match(
    /^(?:CREATE|ALTER)\s+(?:OR\s+ALTER\s+)?(?:PROCEDURE|VIEW)\s+([^\s(]+)/i,
  );
  return match ? match[1].replace(/[[\]]/g, '') : null;
}

export async function executeDDL(
  database: DatabaseId,
  sql: string,
): Promise<string> {
  validateDDL(sql);

  // 다중 문(multi-statement) 주입 방지
  if (sql.includes(';')) {
    throw new Error('Blocked by security policy: semicolons (;) are not allowed.');
  }

  const targetName = extractTargetName(sql);

  // 정의 변경은 코드 diff에 흔적이 남지 않는다. 실행 전 기존 정의를 읽어
  // 응답에 실어 두면 그 응답 자체가 복구 지점이 된다.
  let previousDefinition: string | null = null;
  if (targetName) {
    const fullName = targetName.includes('.') ? targetName : `dbo.${targetName}`;
    const rows = await query<ModuleRow>(
      database,
      `SELECT definition FROM sys.sql_modules WHERE object_id = OBJECT_ID(@fullName)`,
      { fullName },
    );
    previousDefinition = rows[0]?.definition ?? null;
  }

  await query(database, sql);

  // CREATE OR ALTER는 SQL만으로 생성/수정을 구분할 수 없으므로 기존 정의 유무로 판정한다.
  const action = previousDefinition ? 'altered' : 'created';
  const header = `Successfully ${action}: ${targetName ?? '(unknown)'} on ${database}`;

  if (!previousDefinition) {
    return header;
  }

  return `${header}\n\n--- Previous definition (restore point) ---\n${previousDefinition}`;
}
