import { describe, expect, it } from 'vitest';
import { cn } from './cn';

describe('cn utility', () => {
  it('joins truthy class names and ignores falsy values', () => {
    const isActive = true;
    const isDisabled = false;
    expect(
      cn('px-4', isActive && 'bg-brand-600', isDisabled && 'opacity-50', null, undefined),
    ).toBe('px-4 bg-brand-600');
  });

  it('returns empty string when no truthy class names are passed', () => {
    expect(cn(false, null, undefined)).toBe('');
  });
});
