# CLAUDE.md

## 프로젝트

MSSQL MCP 서버 — MSSQL 데이터베이스의 프로시저/뷰/함수/테이블을 조회하고 SELECT 쿼리를 실행하는 MCP 서버.

## 명령어

```bash
npm install          # 의존성 설치
npm run build        # TypeScript 빌드
npm start            # 서버 실행 (dist/index.js)
npm run dev          # 개발 모드 (tsx)
```

## 아키텍처

```
src/
├── index.ts          # MCP 서버 + 20개 도구 등록
├── db-pool.ts        # 설정 로드 (databases.json), 연결 풀, query/queryRaw
├── security.ts       # validateSelectQuery, validateDDL, validateIdentifier
├── format.ts         # formatDate, formatMarkdownTable, objectTypeLabel 등
└── tools/            # 도구당 1파일, 각각 async function → Promise<string>
```

## 핵심 규칙

- **파괴적 명령어 차단** — DROP, DELETE, UPDATE, INSERT, MERGE, INTO, TRUNCATE, EXEC 등 키워드 차단
  (`INTO`는 `SELECT … INTO`로 테이블이 생성되는 경로를 막는다 — 임시 테이블 포함)
- **세미콜론 차단** — execute-query, execute-ddl, explain-query에서 다중 문 주입 방지
- **CTE 허용, 단 행 제한 명시** — `WITH … SELECT` 조회는 허용하되, execute-query에서는
  최종 SELECT에 `TOP n` 또는 `FETCH NEXT n`이 없으면 거부한다. CTE는 최종 SELECT 위치를
  정규식으로 특정할 수 없어 TOP 자동 삽입이 불가능하고, 삽입 위치를 틀리면 집계가 조용히 바뀐다.
- **정의 변경은 복구 지점을 남긴다** — execute-ddl은 기존 객체를 수정하기 전에 `sys.sql_modules`에서
  이전 정의를 읽어 응답에 함께 반환한다. 정의 변경은 코드 diff에 흔적이 남지 않으므로
  이 응답이 유일한 복구 근거가 된다. 생성/수정 판정도 이 조회 결과로 한다(`CREATE OR ALTER` 때문).
- **에러 → MCP 응답** — 모든 에러는 `{ isError: true }` 응답으로 반환, 프로세스 종료 금지
- **에러 메시지 언어** — 영어로 통일

## 도구 추가 패턴

새 도구를 추가할 때:

1. `src/tools/{name}.ts` 생성 — `export async function(database: DatabaseId, ...): Promise<string>`
2. `src/index.ts`에 import + `server.registerTool()` 등록
3. 파라미터화 쿼리 사용 (`@param` + `query(db, sql, { param })`)
4. 테이블명 등 파라미터화 불가 식별자는 `validateIdentifier()` 후 대괄호 인용

## DB 설정

프로젝트 루트에 `databases.json`을 생성한다. `databases.example.json` 참고.

```jsonc
// databases.json — 키가 database 파라미터 값
{
  "mydb": { "host": "...", "port": 1433, "database": "...", "user": "...", "password": "...", "domain": "..." }
}
```

`domain`은 선택사항 (Windows 인증 NTLM). `databases.json`은 gitignore 대상.

## 보안 모듈 (security.ts)

- `validateSelectQuery(sql)` — SELECT 또는 `WITH`(CTE) 시작 검증 + 11개 차단 키워드 패턴 매칭
- `validateDDL(sql)` — CREATE/ALTER PROCEDURE/VIEW만 허용 + 3-part name(`db.schema.object`) 거부
  (허용하면 `database` 파라미터로 지정한 DB 밖의 객체까지 변경된다)
- `validateIdentifier(name)` — `[a-zA-Z0-9_]`만 허용 (SQL 인젝션 방지)
- 키워드 차단은 SQL 파서 수준이 아닌 기본 안전장치 (주석/문자열 내 오탐 가능)
