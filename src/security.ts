/**
 * 보안 정책 검사 모듈
 *
 * 키워드 차단의 한계: 이 검사는 기본적인 안전장치이며, SQL 파서 수준의 완전한 차단이 아니다.
 * 주석(-- DROP), 문자열 리터럴('DROP TABLE') 내 키워드도 감지될 수 있다.
 * 기본적인 안전장치로서 허용 가능한 수준이다.
 */

/**
 * 차단 키워드 패턴 목록.
 * 단순 단어 경계(\b)만으로는 EXEC이 EXECUTION 등에 오탐되므로,
 * 키워드 뒤에 공백/괄호/줄끝만 허용하는 패턴을 사용한다.
 */
const BLOCKED_PATTERNS: ReadonlyArray<{ keyword: string; pattern: RegExp }> = [
  { keyword: 'DROP', pattern: /\bDROP\s/i },
  { keyword: 'TRUNCATE', pattern: /\bTRUNCATE\s/i },
  { keyword: 'DELETE', pattern: /\bDELETE\s/i },
  { keyword: 'UPDATE', pattern: /\bUPDATE\s/i },
  { keyword: 'INSERT', pattern: /\bINSERT\s/i },
  // MERGE는 단독으로 INSERT/UPDATE/DELETE를 수행한다. CTE 허용 시 진입 경로가 생기므로 차단한다.
  { keyword: 'MERGE', pattern: /\bMERGE\s/i },
  // SELECT … INTO 는 SELECT로 시작하면서도 새 테이블을 생성한다(임시 테이블 포함).
  { keyword: 'INTO', pattern: /\bINTO\s/i },
  { keyword: 'SHUTDOWN', pattern: /\bSHUTDOWN\b/i },
  { keyword: 'XP_CMDSHELL', pattern: /\bXP_CMDSHELL\b/i },
  { keyword: 'EXEC', pattern: /\bEXEC\s*[\s(]/i },
  { keyword: 'EXECUTE', pattern: /\bEXECUTE\s/i },
];

/**
 * SELECT 쿼리 검증 — 차단 키워드 포함 시 throw
 *
 * CTE(`WITH … SELECT`)도 읽기 전용 조회이므로 허용한다. CTE 뒤에 올 수 있는
 * 쓰기 문(INSERT/UPDATE/DELETE/MERGE)은 위 차단 패턴에서 걸러진다.
 */
export function validateSelectQuery(sql: string): void {
  const upper = sql.toUpperCase().trim();

  if (!upper.startsWith('SELECT') && !/^WITH\s/.test(upper)) {
    throw new Error(
      'Blocked by security policy: only SELECT (or WITH … SELECT) statements are allowed.',
    );
  }

  for (const { keyword, pattern } of BLOCKED_PATTERNS) {
    if (pattern.test(sql)) {
      throw new Error(`Blocked by security policy: ${keyword}`);
    }
  }
}

/**
 * SQL 식별자 검증 — 안전한 문자만 허용 (테이블명 등 파라미터화 불가 식별자용)
 */
export function validateIdentifier(name: string): void {
  if (!/^[a-zA-Z0-9_]+$/.test(name)) {
    throw new Error(
      'Blocked by security policy: identifier contains invalid characters.',
    );
  }
}

/**
 * DDL 검증 — CREATE/ALTER PROCEDURE/VIEW만 허용, 그 외 throw
 *
 * 대상 객체에 DB를 명시한 3-part name(`db.schema.object`)은 거부한다.
 * 허용하면 database 파라미터로 지정한 DB 밖의 객체까지 변경할 수 있다.
 */
export function validateDDL(sql: string): void {
  const trimmed = sql.trim();
  const upper = trimmed.toUpperCase();
  const allowed = [
    'CREATE PROCEDURE',
    'CREATE VIEW',
    'ALTER PROCEDURE',
    'ALTER VIEW',
    'CREATE OR ALTER PROCEDURE',
    'CREATE OR ALTER VIEW',
  ];

  const isAllowed = allowed.some((prefix) => upper.startsWith(prefix));
  if (!isAllowed) {
    throw new Error(
      'Blocked by security policy: only CREATE/ALTER PROCEDURE or VIEW is allowed.',
    );
  }

  const target = trimmed.match(
    /^(?:CREATE|ALTER)\s+(?:OR\s+ALTER\s+)?(?:PROCEDURE|VIEW)\s+([^\s(]+)/i,
  );
  if (target && target[1].split('.').length > 2) {
    throw new Error(
      'Blocked by security policy: cross-database DDL (database.schema.object) is not allowed. ' +
      'Select the target database with the "database" parameter instead.',
    );
  }
}
