/**
 * Neutralizes spreadsheet formula injection (CSV injection) and escapes commas/quotes/newlines.
 */
export function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildCsv(headers: string[], rows: Array<Array<unknown>>): string {
  const headerLine = headers.map(escapeCsvCell).join(',');
  const dataLines = rows.map((row) => row.map(escapeCsvCell).join(','));
  return [headerLine, ...dataLines].join('\r\n');
}

export function parsePagination(queryObj: Record<string, unknown>, defaultLimit = 10) {
  const pageRaw = Number(queryObj.page ?? 1);
  const limitRaw = Number(queryObj.limit ?? defaultLimit);
  const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1;
  const limit =
    Number.isFinite(limitRaw) && limitRaw >= 1 && limitRaw <= 100
      ? Math.floor(limitRaw)
      : defaultLimit;
  const offset = (page - 1) * limit;
  const search = typeof queryObj.search === 'string' ? queryObj.search.trim() : '';
  return { page, limit, offset, search };
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 140);
}

export function handlePgError(error: unknown, fallbackMessage = 'Database operation failed.'): {
  status: number;
  message: string;
} {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  const detail =
    typeof error === 'object' && error !== null && 'detail' in error
      ? String((error as { detail?: unknown }).detail)
      : '';

  if (code === '23505') {
    if (detail.includes('email')) return { status: 409, message: 'Email address is already in use.' };
    if (detail.includes('register_number'))
      return { status: 409, message: 'Register number already exists.' };
    if (detail.includes('employee_code'))
      return { status: 409, message: 'Employee code already exists.' };
    if (detail.includes('code')) return { status: 409, message: 'Code already exists.' };
    if (detail.includes('room_code')) return { status: 409, message: 'Room code already exists.' };
    return { status: 409, message: 'A duplicate record already exists.' };
  }
  if (code === '23503') {
    return {
      status: 409,
      message: 'Cannot complete operation because related records depend on this item.',
    };
  }
  if (code === '22P02') {
    return { status: 400, message: 'Invalid identifier format.' };
  }
  if (code === '23514') {
    return { status: 400, message: 'Input violates a database validation rule.' };
  }
  return { status: 500, message: fallbackMessage };
}
