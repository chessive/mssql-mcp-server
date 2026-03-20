export function formatDate(d: Date): string {
  if (!(d instanceof Date) || isNaN(d.getTime())) return 'unknown';
  return d.toISOString().slice(0, 10);
}

export function formatDateTime(d: Date): string {
  if (!(d instanceof Date) || isNaN(d.getTime())) return 'unknown';
  return d.toISOString().replace('T', ' ').slice(0, 16);
}

export function objectTypeLabel(type: string): string {
  const map: Record<string, string> = {
    'P': 'Procedure',
    'V': 'View',
    'U': 'Table',
    'FN': 'Scalar Function',
    'IF': 'Inline Table Function',
    'TF': 'Table-Valued Function',
  };
  return map[type.trim()] ?? type.trim();
}

export const OBJECT_TYPE_ORDER = ['P', 'V', 'U', 'FN', 'IF', 'TF'] as const;

export function formatMarkdownTable(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return '';

  const columns = Object.keys(rows[0]);
  const escapedColumns = columns.map((c) => c.replace(/\|/g, '\\|'));
  const header = `| ${escapedColumns.join(' | ')} |`;
  const separator = `| ${columns.map(() => '---').join(' | ')} |`;

  const dataRows = rows.map((row) => {
    const cells = columns.map((col) => formatValue(row[col]));
    return `| ${cells.join(' | ')} |`;
  });

  return [header, separator, ...dataRows].join('\n');
}

export function formatValue(value: unknown): string {
  if (value === null || value === undefined) return '(NULL)';
  if (value instanceof Date) {
    return value.toISOString().replace('T', ' ').slice(0, 19);
  }
  if (Buffer.isBuffer(value)) return '(binary)';
  return String(value).replace(/\|/g, '\\|');
}
