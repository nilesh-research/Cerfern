/** Only same-app admin paths are allowed as post-login destinations (prevents open redirects). */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith('/admin') || next.startsWith('//') || next.includes('\\') || next.startsWith('/admin/login'))
    return '/admin';
  try {
    // Reject anything that would resolve to another origin once parsed.
    const u = new URL(next, 'https://admin.invalid');
    if (u.origin !== 'https://admin.invalid' || !u.pathname.startsWith('/admin')) return '/admin';
    return u.pathname + u.search;
  } catch {
    return '/admin';
  }
}
