import { describe, expect, it } from 'vitest';
import { buildCsv, escapeCsvCell, handlePgError, parsePagination, slugify } from '../src/utils/helpers.js';

describe('Backend Helpers', () => {
  it('neutralizes CSV formula injection safely', () => {
    expect(escapeCsvCell('=SUM(A1:A2)')).toBe('"\'=SUM(A1:A2)"');
    expect(escapeCsvCell('Normal "quoted" text')).toBe('"Normal ""quoted"" text"');
    expect(buildCsv(['Name', 'Score'], [['Aarav', 9.4]])).toBe('"Name","Score"\r\n"Aarav","9.4"');
  });

  it('clamps pagination values safely', () => {
    expect(parsePagination({ page: -5, limit: 500, search: '  CSBS ' })).toEqual({
      page: 1,
      limit: 10,
      offset: 0,
      search: 'CSBS',
    });
    expect(parsePagination({ page: 3, limit: 20 })).toEqual({
      page: 3,
      limit: 20,
      offset: 40,
      search: '',
    });
  });

  it('slugifies titles and maps PostgreSQL error codes cleanly', () => {
    expect(slugify('Smart Campus Hackathon 2026!')).toBe('smart-campus-hackathon-2026');
    expect(handlePgError({ code: '23505', detail: 'Key (email)=(x) already exists.' }).status).toBe(409);
    expect(handlePgError({ code: '23503' }).status).toBe(409);
    expect(handlePgError({ code: '22P02' }).status).toBe(400);
  });
});
