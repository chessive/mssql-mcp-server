import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import sql from 'mssql';

export type DatabaseId = string;

interface DatabaseConfig {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
  domain?: string; // NTLM domain for Windows Authentication
}

// --- Configuration loading ---

const databases = new Map<string, DatabaseConfig>();

// Resolve project root from the compiled JS location (dist/index.js → project root)
const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(__dirname, '..');

function findConfigPath(): string | null {
  // 1. Project root (works when run from dist/)
  const fromProject = resolve(projectRoot, 'databases.json');
  if (existsSync(fromProject)) return fromProject;

  // 2. Current working directory (fallback)
  const fromCwd = resolve(process.cwd(), 'databases.json');
  if (existsSync(fromCwd)) return fromCwd;

  return null;
}

function loadFromJsonFile(): boolean {
  const configPath = findConfigPath();
  if (!configPath) return false;

  try {
    const raw = JSON.parse(readFileSync(configPath, 'utf-8'));
    for (const [id, cfg] of Object.entries(raw)) {
      if (!id) continue; // skip empty keys
      const c = cfg as Record<string, unknown>;
      const config: DatabaseConfig = {
        host: String(c.host ?? ''),
        port: Number(c.port ?? 1433),
        database: String(c.database ?? ''),
        user: String(c.user ?? ''),
        password: String(c.password ?? ''),
      };
      if (c.domain) config.domain = String(c.domain);
      databases.set(id, config);
    }
  } catch (err: any) {
    console.error(`Failed to parse databases.json: ${err.message}`);
    return false;
  }
  return databases.size > 0;
}

// Load configuration from databases.json
if (loadFromJsonFile()) {
  console.error(`Loaded ${databases.size} database(s) from databases.json`);
} else {
  console.error(
    'No database configuration found. ' +
    'Create databases.json with your connection details. ' +
    'See databases.example.json for the format.',
  );
}

// --- Public API ---

export function getDatabaseIds(): string[] {
  return [...databases.keys()];
}

export function validateDatabaseId(id: string): asserts id is DatabaseId {
  if (!databases.has(id)) {
    const available = getDatabaseIds().map((s) => `"${s}"`).join(', ');
    throw new Error(
      `Unknown database. Available: ${available || '(none configured)'}`,
    );
  }
}

function getConfig(id: DatabaseId): DatabaseConfig {
  const cfg = databases.get(id);
  if (!cfg) throw new Error(`Database "${id}" not configured.`);

  if (!cfg.host || !cfg.database || !cfg.user) {
    throw new Error(
      `Database "${id}" config is incomplete. Check host, database, and user.`,
    );
  }
  return cfg;
}

// --- Connection pool management ---

const pools = new Map<string, sql.ConnectionPool>();
const connecting = new Map<string, Promise<sql.ConnectionPool>>();

function getPoolConfig(cfg: DatabaseConfig): sql.config {
  return {
    server: cfg.host,
    port: cfg.port,
    database: cfg.database,
    user: cfg.user,
    password: cfg.password,
    ...(cfg.domain ? { domain: cfg.domain } : {}),
    pool: {
      min: 0,
      max: 5,
      idleTimeoutMillis: 30_000,
    },
    options: {
      encrypt: true,
      trustServerCertificate: true,
    },
    requestTimeout: 30_000,
  };
}

async function getPool(id: DatabaseId): Promise<sql.ConnectionPool> {
  const existing = pools.get(id);
  if (existing?.connected) return existing;

  // Prevent duplicate pool creation from concurrent requests
  const inProgress = connecting.get(id);
  if (inProgress) return inProgress;

  const promise = (async () => {
    // Close disconnected pool before creating a new one
    if (existing) {
      try { await existing.close(); } catch { /* ignore */ }
      pools.delete(id);
    }

    const cfg = getConfig(id);
    const pool = new sql.ConnectionPool(getPoolConfig(cfg));
    await pool.connect();
    pools.set(id, pool);
    return pool;
  })();

  connecting.set(id, promise);
  try {
    return await promise;
  } finally {
    connecting.delete(id);
  }
}

export async function query<T = Record<string, unknown>>(
  database: DatabaseId,
  sqlText: string,
  params?: Record<string, unknown>,
): Promise<T[]> {
  const pool = await getPool(database);
  const request = pool.request();
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      request.input(key, value);
    }
  }
  const result = await request.query(sqlText);
  return result.recordset as T[];
}

export async function queryRaw(
  database: DatabaseId,
  sqlText: string,
): Promise<sql.IResult<any>> {
  const pool = await getPool(database);
  const request = pool.request();
  const result = await request.query(sqlText);
  return result;
}

export function getConnectionInfo(id: DatabaseId): { host: string; port: number; database: string } {
  const cfg = getConfig(id);
  return { host: cfg.host, port: cfg.port, database: cfg.database };
}

export async function closeAll(): Promise<void> {
  for (const pool of pools.values()) {
    try {
      await pool.close();
    } catch {
      // ignore close errors during shutdown
    }
  }
  pools.clear();
}

// Graceful shutdown
process.on('SIGTERM', () => {
  closeAll().catch(() => {});
});

process.on('SIGINT', () => {
  closeAll().catch(() => {});
});
