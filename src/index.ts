import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import * as z from 'zod/v4';

import { validateDatabaseId, getDatabaseIds } from './db-pool.js';
import { testConnection } from './tools/test-connection.js';
import { listProcedures } from './tools/list-procedures.js';
import { getProcedure } from './tools/get-procedure.js';
import { listViews } from './tools/list-views.js';
import { getView } from './tools/get-view.js';
import { executeQuery } from './tools/execute-query.js';
import { executeDDL } from './tools/execute-ddl.js';
import { listTables } from './tools/list-tables.js';
import { getTableSchema } from './tools/get-table-schema.js';
import { listFunctions } from './tools/list-functions.js';
import { getFunction } from './tools/get-function.js';
import { searchObjects } from './tools/search-objects.js';
import { getDependencies } from './tools/get-dependencies.js';
import { getRecentChanges } from './tools/get-recent-changes.js';
import { searchInDefinitions } from './tools/search-in-definitions.js';
import { listDatabases } from './tools/list-databases.js';
import { getTableDataSample } from './tools/get-table-data-sample.js';
import { compareDefinitions } from './tools/compare-definitions.js';
import { explainQuery } from './tools/explain-query.js';
import { getProcedureParams } from './tools/get-procedure-params.js';

const server = new McpServer({
  name: 'mssql-mcp',
  version: '1.0.0',
});

const dbIds = getDatabaseIds();
const dbDescription = dbIds.length > 0
  ? `DB identifier: ${dbIds.map((s) => `"${s}"`).join(', ')}`
  : 'DB identifier (no databases configured — see databases.example.json)';
const DatabaseIdSchema = dbIds.length > 0
  ? z.enum(dbIds as [string, ...string[]])
  : z.string();

// --- test-connection ---
server.registerTool('test-connection', {
  description:
    'Test the connection to a MSSQL database. ' +
    'Use this to verify that the credentials in databases.json are configured correctly.',
  inputSchema: z.object({
    database: DatabaseIdSchema.describe(dbDescription),
  }),
}, async ({ database }) => {
  try {
    validateDatabaseId(database);
    const text = await testConnection(database);
    return { content: [{ type: 'text' as const, text }] };
  } catch (err: any) {
    return { content: [{ type: 'text' as const, text: `Error: ${err.message}` }], isError: true };
  }
});

// --- list-procedures ---
server.registerTool('list-procedures', {
  description:
    'List stored procedures. Returns names with last modified dates. ' +
    'Use filter with LIKE pattern (e.g. "%keyword%") to search. If omitted, returns 50 most recently modified.',
  inputSchema: z.object({
    database: DatabaseIdSchema.describe(dbDescription),
    filter: z.string().optional().describe('Procedure name filter (LIKE pattern, e.g. "%1234096%"). If omitted, returns 50 most recently modified'),
    schema: z.string().optional().describe('Schema name (default: "dbo")'),
  }),
}, async ({ database, filter, schema }) => {
  try {
    validateDatabaseId(database);
    const text = await listProcedures(database, filter, schema);
    return { content: [{ type: 'text' as const, text }] };
  } catch (err: any) {
    return { content: [{ type: 'text' as const, text: `Error: ${err.message}` }], isError: true };
  }
});

// --- get-procedure ---
server.registerTool('get-procedure', {
  description:
    'Get the full source code (definition) of a stored procedure. ' +
    'Returns the complete CREATE PROCEDURE statement.',
  inputSchema: z.object({
    database: DatabaseIdSchema.describe(dbDescription),
    name: z.string().describe('Procedure name'),
    schema: z.string().optional().describe('Schema name (default: "dbo")'),
  }),
}, async ({ database, name, schema }) => {
  try {
    validateDatabaseId(database);
    const text = await getProcedure(database, name, schema);
    return { content: [{ type: 'text' as const, text }] };
  } catch (err: any) {
    return { content: [{ type: 'text' as const, text: `Error: ${err.message}` }], isError: true };
  }
});

// --- list-views ---
server.registerTool('list-views', {
  description:
    'List views. Returns names with last modified dates. ' +
    'Use filter with LIKE pattern to search. If omitted, returns 50 most recently modified.',
  inputSchema: z.object({
    database: DatabaseIdSchema.describe(dbDescription),
    filter: z.string().optional().describe('View name filter (LIKE pattern). If omitted, returns 50 most recently modified'),
    schema: z.string().optional().describe('Schema name (default: "dbo")'),
  }),
}, async ({ database, filter, schema }) => {
  try {
    validateDatabaseId(database);
    const text = await listViews(database, filter, schema);
    return { content: [{ type: 'text' as const, text }] };
  } catch (err: any) {
    return { content: [{ type: 'text' as const, text: `Error: ${err.message}` }], isError: true };
  }
});

// --- get-view ---
server.registerTool('get-view', {
  description:
    'Get the full source code (definition) of a view. ' +
    'Returns the complete CREATE VIEW statement.',
  inputSchema: z.object({
    database: DatabaseIdSchema.describe(dbDescription),
    name: z.string().describe('View name'),
    schema: z.string().optional().describe('Schema name (default: "dbo")'),
  }),
}, async ({ database, name, schema }) => {
  try {
    validateDatabaseId(database);
    const text = await getView(database, name, schema);
    return { content: [{ type: 'text' as const, text }] };
  } catch (err: any) {
    return { content: [{ type: 'text' as const, text: `Error: ${err.message}` }], isError: true };
  }
});

// --- execute-query ---
server.registerTool('execute-query', {
  description:
    'Execute a SELECT query. Only SELECT is allowed — destructive operations (DROP, DELETE, UPDATE, INSERT, etc.) are blocked. ' +
    'Results returned as a markdown table, limited to maxRows (default 100, max 500).',
  inputSchema: z.object({
    database: DatabaseIdSchema.describe(dbDescription),
    query: z.string().describe('SELECT query to execute'),
    maxRows: z.number().optional().describe('Maximum rows to return (default: 100, max: 500)'),
  }),
}, async ({ database, query: sqlQuery, maxRows }) => {
  try {
    validateDatabaseId(database);
    const text = await executeQuery(database, sqlQuery, maxRows);
    return { content: [{ type: 'text' as const, text }] };
  } catch (err: any) {
    return { content: [{ type: 'text' as const, text: `Error: ${err.message}` }], isError: true };
  }
});

// --- execute-ddl ---
server.registerTool('execute-ddl', {
  description:
    'Execute a DDL statement. Only CREATE/ALTER PROCEDURE and CREATE/ALTER VIEW are allowed. ' +
    'All other DDL is blocked. When modifying an existing object, the previous definition is ' +
    'returned alongside the result so it can be restored.',
  inputSchema: z.object({
    database: DatabaseIdSchema.describe(dbDescription),
    sql: z.string().describe('CREATE or ALTER statement for a procedure or view'),
  }),
}, async ({ database, sql }) => {
  try {
    validateDatabaseId(database);
    const text = await executeDDL(database, sql);
    return { content: [{ type: 'text' as const, text }] };
  } catch (err: any) {
    return { content: [{ type: 'text' as const, text: `Error: ${err.message}` }], isError: true };
  }
});

// --- list-tables ---
server.registerTool('list-tables', {
  description:
    'List tables. Returns names with row counts and last modified dates. ' +
    'Use filter with LIKE pattern to search. If omitted, returns 50 most recently modified.',
  inputSchema: z.object({
    database: DatabaseIdSchema.describe(dbDescription),
    filter: z.string().optional().describe('Table name filter (LIKE pattern). If omitted, returns 50 most recently modified'),
    schema: z.string().optional().describe('Schema name (default: "dbo")'),
  }),
}, async ({ database, filter, schema }) => {
  try {
    validateDatabaseId(database);
    const text = await listTables(database, filter, schema);
    return { content: [{ type: 'text' as const, text }] };
  } catch (err: any) {
    return { content: [{ type: 'text' as const, text: `Error: ${err.message}` }], isError: true };
  }
});

// --- get-table-schema ---
server.registerTool('get-table-schema', {
  description:
    'Get the schema of a table: columns (name, type, nullable, identity, default), ' +
    'indexes (name, type, unique, PK, columns), and constraints (FK, CHECK).',
  inputSchema: z.object({
    database: DatabaseIdSchema.describe(dbDescription),
    name: z.string().describe('Table name'),
    schema: z.string().optional().describe('Schema name (default: "dbo")'),
  }),
}, async ({ database, name, schema }) => {
  try {
    validateDatabaseId(database);
    const text = await getTableSchema(database, name, schema);
    return { content: [{ type: 'text' as const, text }] };
  } catch (err: any) {
    return { content: [{ type: 'text' as const, text: `Error: ${err.message}` }], isError: true };
  }
});

// --- list-functions ---
server.registerTool('list-functions', {
  description:
    'List user-defined functions (scalar, inline table-valued, table-valued). ' +
    'Use filter with LIKE pattern to search. If omitted, returns 50 most recently modified.',
  inputSchema: z.object({
    database: DatabaseIdSchema.describe(dbDescription),
    filter: z.string().optional().describe('Function name filter (LIKE pattern). If omitted, returns 50 most recently modified'),
    schema: z.string().optional().describe('Schema name (default: "dbo")'),
  }),
}, async ({ database, filter, schema }) => {
  try {
    validateDatabaseId(database);
    const text = await listFunctions(database, filter, schema);
    return { content: [{ type: 'text' as const, text }] };
  } catch (err: any) {
    return { content: [{ type: 'text' as const, text: `Error: ${err.message}` }], isError: true };
  }
});

// --- get-function ---
server.registerTool('get-function', {
  description:
    'Get the full source code of a user-defined function. ' +
    'Returns the complete CREATE FUNCTION statement with function type (Scalar/Inline Table/Table-Valued).',
  inputSchema: z.object({
    database: DatabaseIdSchema.describe(dbDescription),
    name: z.string().describe('Function name'),
    schema: z.string().optional().describe('Schema name (default: "dbo")'),
  }),
}, async ({ database, name, schema }) => {
  try {
    validateDatabaseId(database);
    const text = await getFunction(database, name, schema);
    return { content: [{ type: 'text' as const, text }] };
  } catch (err: any) {
    return { content: [{ type: 'text' as const, text: `Error: ${err.message}` }], isError: true };
  }
});

// --- search-objects ---
server.registerTool('search-objects', {
  description:
    'Search all database objects (procedures, views, tables, functions) by name keyword. ' +
    'Returns results grouped by object type. Limited to 200 results.',
  inputSchema: z.object({
    database: DatabaseIdSchema.describe(dbDescription),
    filter: z.string().describe('Name filter (LIKE pattern, e.g. "%order%")'),
    schema: z.string().optional().describe('Schema name filter. If omitted, searches all schemas'),
  }),
}, async ({ database, filter, schema }) => {
  try {
    validateDatabaseId(database);
    const text = await searchObjects(database, filter, schema);
    return { content: [{ type: 'text' as const, text }] };
  } catch (err: any) {
    return { content: [{ type: 'text' as const, text: `Error: ${err.message}` }], isError: true };
  }
});

// --- get-dependencies ---
server.registerTool('get-dependencies', {
  description:
    'Show dependency relationships for a database object. ' +
    'Shows what the object references and what references it.',
  inputSchema: z.object({
    database: DatabaseIdSchema.describe(dbDescription),
    name: z.string().describe('Object name (procedure, view, or function)'),
    schema: z.string().optional().describe('Schema name (default: "dbo")'),
    direction: z.enum(['references', 'referenced-by', 'both']).optional().describe('Direction (default: "both")'),
  }),
}, async ({ database, name, schema, direction }) => {
  try {
    validateDatabaseId(database);
    const text = await getDependencies(database, name, schema, direction);
    return { content: [{ type: 'text' as const, text }] };
  } catch (err: any) {
    return { content: [{ type: 'text' as const, text: `Error: ${err.message}` }], isError: true };
  }
});

// --- get-recent-changes ---
server.registerTool('get-recent-changes', {
  description:
    'List database objects modified in the last N days (default: 7, max: 365). ' +
    'Shows procedures, views, tables, and functions grouped by type.',
  inputSchema: z.object({
    database: DatabaseIdSchema.describe(dbDescription),
    days: z.number().optional().describe('Number of days to look back (default: 7, max: 365)'),
  }),
}, async ({ database, days }) => {
  try {
    validateDatabaseId(database);
    const text = await getRecentChanges(database, days);
    return { content: [{ type: 'text' as const, text }] };
  } catch (err: any) {
    return { content: [{ type: 'text' as const, text: `Error: ${err.message}` }], isError: true };
  }
});

// --- search-in-definitions ---
server.registerTool('search-in-definitions', {
  description:
    'Search inside the source code of procedures, views, and functions. ' +
    'Finds objects whose definition contains the search text, with context snippets. Limited to 100 results.',
  inputSchema: z.object({
    database: DatabaseIdSchema.describe(dbDescription),
    search: z.string().describe('Text to search for inside definitions'),
    schema: z.string().optional().describe('Schema name filter. If omitted, searches all schemas'),
  }),
}, async ({ database, search, schema }) => {
  try {
    validateDatabaseId(database);
    const text = await searchInDefinitions(database, search, schema);
    return { content: [{ type: 'text' as const, text }] };
  } catch (err: any) {
    return { content: [{ type: 'text' as const, text: `Error: ${err.message}` }], isError: true };
  }
});

// --- list-databases ---
server.registerTool('list-databases', {
  description:
    'List all configured databases with their connection info. ' +
    'Set test=true to verify connectivity to each database.',
  inputSchema: z.object({
    test: z.boolean().optional().describe('Test connection to each database (default: false)'),
  }),
}, async ({ test }) => {
  try {
    const text = await listDatabases(test);
    return { content: [{ type: 'text' as const, text }] };
  } catch (err: any) {
    return { content: [{ type: 'text' as const, text: `Error: ${err.message}` }], isError: true };
  }
});

// --- get-table-data-sample ---
server.registerTool('get-table-data-sample', {
  description:
    'Get sample data (TOP 5 rows) from a table as a markdown table. ' +
    'Useful for understanding the actual data structure and content.',
  inputSchema: z.object({
    database: DatabaseIdSchema.describe(dbDescription),
    name: z.string().describe('Table name'),
    schema: z.string().optional().describe('Schema name (default: "dbo")'),
  }),
}, async ({ database, name, schema }) => {
  try {
    validateDatabaseId(database);
    const text = await getTableDataSample(database, name, schema);
    return { content: [{ type: 'text' as const, text }] };
  } catch (err: any) {
    return { content: [{ type: 'text' as const, text: `Error: ${err.message}` }], isError: true };
  }
});

// --- compare-definitions ---
server.registerTool('compare-definitions', {
  description:
    'Compare the definition of a procedure/view/function between two databases. ' +
    'Shows differences or confirms they are identical.',
  inputSchema: z.object({
    name: z.string().describe('Object name to compare'),
    database1: DatabaseIdSchema.describe(dbDescription),
    database2: DatabaseIdSchema.describe(dbDescription),
    schema: z.string().optional().describe('Schema name (default: "dbo")'),
  }),
}, async ({ name, database1, database2, schema }) => {
  try {
    validateDatabaseId(database1);
    validateDatabaseId(database2);
    const text = await compareDefinitions(name, database1, database2, schema);
    return { content: [{ type: 'text' as const, text }] };
  } catch (err: any) {
    return { content: [{ type: 'text' as const, text: `Error: ${err.message}` }], isError: true };
  }
});

// --- explain-query ---
server.registerTool('explain-query', {
  description:
    'Get the estimated execution plan for a SELECT query without actually executing it. ' +
    'Useful for performance analysis and query optimization.',
  inputSchema: z.object({
    database: DatabaseIdSchema.describe(dbDescription),
    query: z.string().describe('SELECT query to explain'),
  }),
}, async ({ database, query: sqlQuery }) => {
  try {
    validateDatabaseId(database);
    const text = await explainQuery(database, sqlQuery);
    return { content: [{ type: 'text' as const, text }] };
  } catch (err: any) {
    return { content: [{ type: 'text' as const, text: `Error: ${err.message}` }], isError: true };
  }
});

// --- get-procedure-params ---
server.registerTool('get-procedure-params', {
  description:
    'Get the parameters of a stored procedure or function. ' +
    'Returns parameter names, types, direction (input/output), and default info.',
  inputSchema: z.object({
    database: DatabaseIdSchema.describe(dbDescription),
    name: z.string().describe('Procedure or function name'),
    schema: z.string().optional().describe('Schema name (default: "dbo")'),
  }),
}, async ({ database, name, schema }) => {
  try {
    validateDatabaseId(database);
    const text = await getProcedureParams(database, name, schema);
    return { content: [{ type: 'text' as const, text }] };
  } catch (err: any) {
    return { content: [{ type: 'text' as const, text: `Error: ${err.message}` }], isError: true };
  }
});

// Start server
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

// 서버 시작 실패는 복구 불가능하므로 프로세스 종료 (도구 실행 에러와 다름)
main().catch((err) => {
  console.error('Failed to start MCP server:', err);
  process.exit(1);
});
