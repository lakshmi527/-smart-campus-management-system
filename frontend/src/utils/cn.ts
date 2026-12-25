/**
 * Simple class-name helper to combine conditional Tailwind classes cleanly
 * without pulling in extra packages.
 */
export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}
