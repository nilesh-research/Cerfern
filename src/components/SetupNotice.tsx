'use client';

import { useEffect, useState } from 'react';

interface SetupProblem {
  area: 'settings' | 'database';
  problem: string;
  fix: string;
}

/**
 * Shown inside error pages: asks /api/setup-status whether the deployment is missing settings or cannot reach its
 * database, and if so lists what to fix. Renders nothing when the setup is fine (a normal error).
 */
export function SetupNotice() {
  const [problems, setProblems] = useState<SetupProblem[]>([]);
  useEffect(() => {
    const ctrl = new AbortController();
    fetch('/api/setup-status', { signal: ctrl.signal, cache: 'no-store' })
      .then((r) => r.json() as Promise<{ ok?: boolean; problems?: SetupProblem[] }>)
      .then((s) => {
        if (!s.ok && Array.isArray(s.problems)) setProblems(s.problems);
      })
      .catch(() => undefined);
    return () => {
      ctrl.abort();
    };
  }, []);
  if (problems.length === 0) return null;
  return (
    <div role="status" style={{ marginTop: 28, maxWidth: 680, textAlign: 'left' }}>
      <h2 style={{ fontSize: 18, margin: '0 0 8px' }}>This deployment needs setting up</h2>
      <ul style={{ margin: 0, paddingLeft: 20, lineHeight: 1.5 }}>
        {problems.map((p) => (
          <li key={p.problem} style={{ marginBottom: 12 }}>
            <strong>{p.problem}</strong>
            <br />
            {p.fix}
          </li>
        ))}
      </ul>
      <p style={{ margin: '8px 0 0', opacity: 0.8 }}>Full details: docs/DEPLOY-VERCEL.md → Troubleshooting.</p>
    </div>
  );
}
