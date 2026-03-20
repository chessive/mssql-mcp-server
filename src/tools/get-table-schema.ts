import { type DatabaseId, query } from '../db-pool.js';

interface ColumnRow {
  column_name: string;
  data_type: string;
  max_length: number;
  precision: number;
  scale: number;
  is_nullable: string;
  default_value: string | null;
  is_identity: string;
}

interface IndexRow {
  index_name: string;
  index_type: string;
  is_unique: string;
  is_primary_key: string;
  columns: string;
}

interface ConstraintRow {
  constraint_name: string;
  constraint_type: string;
  definition: string | null;
}

export async function getTableSchema(
  database: DatabaseId,
  name: string,
  schema?: string,
): Promise<string> {
  const schemaName = schema ?? 'dbo';
  const fullName = `${schemaName}.${name}`;

  // 컬럼 정보
  const columns = await query<ColumnRow>(database, `
    SELECT
      c.name AS column_name,
      tp.name AS data_type,
      c.max_length,
      c.precision,
      c.scale,
      CASE c.is_nullable WHEN 1 THEN 'YES' ELSE 'NO' END AS is_nullable,
      dc.definition AS default_value,
      CASE c.is_identity WHEN 1 THEN 'YES' ELSE 'NO' END AS is_identity
    FROM sys.columns c
    JOIN sys.types tp ON c.user_type_id = tp.user_type_id
    LEFT JOIN sys.default_constraints dc ON c.default_object_id = dc.object_id
    WHERE c.object_id = OBJECT_ID(@fullName)
    ORDER BY c.column_id
  `, { fullName });

  if (columns.length === 0) {
    return `Table not found: ${fullName} in ${database}`;
  }

  // 인덱스 정보
  const indexes = await query<IndexRow>(database, `
    SELECT
      i.name AS index_name,
      i.type_desc AS index_type,
      CASE i.is_unique WHEN 1 THEN 'YES' ELSE 'NO' END AS is_unique,
      CASE i.is_primary_key WHEN 1 THEN 'YES' ELSE 'NO' END AS is_primary_key,
      STRING_AGG(c.name, ', ') WITHIN GROUP (ORDER BY ic.key_ordinal) AS columns
    FROM sys.indexes i
    JOIN sys.index_columns ic ON i.object_id = ic.object_id AND i.index_id = ic.index_id
    JOIN sys.columns c ON ic.object_id = c.object_id AND ic.column_id = c.column_id
    WHERE i.object_id = OBJECT_ID(@fullName) AND i.name IS NOT NULL
    GROUP BY i.name, i.type_desc, i.is_unique, i.is_primary_key
  `, { fullName });

  // 제약조건 정보 (PK, UNIQUE, FK, CHECK)
  const constraints = await query<ConstraintRow>(database, `
    SELECT kc.name AS constraint_name, kc.type_desc AS constraint_type, NULL AS definition
    FROM sys.key_constraints kc
    WHERE kc.parent_object_id = OBJECT_ID(@fullName)
    UNION ALL
    SELECT fk.name, 'FOREIGN_KEY',
      'REFERENCES ' + OBJECT_SCHEMA_NAME(fk.referenced_object_id) + '.' + OBJECT_NAME(fk.referenced_object_id)
    FROM sys.foreign_keys fk
    WHERE fk.parent_object_id = OBJECT_ID(@fullName)
    UNION ALL
    SELECT cc.name, 'CHECK', cc.definition
    FROM sys.check_constraints cc
    WHERE cc.parent_object_id = OBJECT_ID(@fullName)
  `, { fullName });

  return formatOutput(name, database, schemaName, columns, indexes, constraints);
}

function formatOutput(
  name: string,
  database: DatabaseId,
  schema: string,
  columns: ColumnRow[],
  indexes: IndexRow[],
  constraints: ConstraintRow[],
): string {
  const parts: string[] = [];

  parts.push(`Table: ${schema}.${name}`);
  parts.push(`Database: ${database}`);
  parts.push('---');

  // Columns
  parts.push('');
  parts.push('## Columns');
  parts.push('| Name | Type | Nullable | Identity | Default |');
  parts.push('| --- | --- | --- | --- | --- |');
  for (const c of columns) {
    const typeStr = formatColumnType(c);
    const def = c.default_value ?? '';
    parts.push(`| ${c.column_name} | ${typeStr} | ${c.is_nullable} | ${c.is_identity} | ${def} |`);
  }

  // Indexes
  if (indexes.length > 0) {
    parts.push('');
    parts.push('## Indexes');
    parts.push('| Name | Type | Unique | PK | Columns |');
    parts.push('| --- | --- | --- | --- | --- |');
    for (const idx of indexes) {
      parts.push(`| ${idx.index_name} | ${idx.index_type} | ${idx.is_unique} | ${idx.is_primary_key} | ${idx.columns} |`);
    }
  }

  // Constraints
  if (constraints.length > 0) {
    parts.push('');
    parts.push('## Constraints');
    parts.push('| Name | Type | Definition |');
    parts.push('| --- | --- | --- |');
    for (const con of constraints) {
      parts.push(`| ${con.constraint_name} | ${con.constraint_type} | ${con.definition ?? ''} |`);
    }
  }

  return parts.join('\n');
}

function formatColumnType(c: ColumnRow): string {
  const sizedTypes = ['varchar', 'nvarchar', 'char', 'nchar', 'varbinary', 'binary'];
  const precisionTypes = ['decimal', 'numeric'];

  if (sizedTypes.includes(c.data_type.toLowerCase())) {
    const len = c.max_length === -1 ? 'MAX' : String(c.data_type.startsWith('n') ? c.max_length / 2 : c.max_length);
    return `${c.data_type}(${len})`;
  }
  if (precisionTypes.includes(c.data_type.toLowerCase())) {
    return `${c.data_type}(${c.precision},${c.scale})`;
  }
  return c.data_type;
}
