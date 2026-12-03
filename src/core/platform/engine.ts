import type { PlatformCheck, PlatformContext, PlatformId, PlatformReport, PlatformRule } from './types';

const STATUS_POINTS: Record<string, number> = { pass: 1, warning: 0.5, fail: 0 };
const STATUS_ORDER: Record<string, number> = { fail: 0, warning: 1, pass: 2, na: 3 };

/** Score local, applicable checks: pass=1, warning=0.5, fail=0. AI and N/A excluded. */
export function scoreChecks(checks: PlatformCheck[]): { passed: number; total: number } {
  let passed = 0;
  let total = 0;
  for (const c of checks) {
    if (c.source !== 'local' || c.status === 'na') continue;
    total++;
    passed += STATUS_POINTS[c.status] ?? 0;
  }
  return { passed, total };
}

/** Local before AI; within each, fail → warning → pass → na. Stable. */
export function sortChecks(checks: PlatformCheck[]): PlatformCheck[] {
  return checks
    .map((c, i) => ({ c, i }))
    .sort((a, b) =>
      (a.c.source === b.c.source ? 0 : a.c.source === 'local' ? -1 : 1) ||
      STATUS_ORDER[a.c.status] - STATUS_ORDER[b.c.status] ||
      a.i - b.i)
    .map(x => x.c);
}

export function evaluatePlatform(platform: PlatformId, rules: PlatformRule[], ctx: PlatformContext): PlatformReport {
  const checks: PlatformCheck[] = rules.map(rule => {
    const base = { check: rule.title, ruleId: rule.id, source: 'local' as const, guidelineUrl: rule.guidelineUrl };
    try {
      if (!rule.applies(ctx)) {
        return { ...base, status: 'na' as const, suggestion: rule.naReason ?? 'Not applicable to this component' };
      }
      const r = rule.check(ctx);
      const out: PlatformCheck = { check: base.check, ruleId: base.ruleId, status: r.status, suggestion: r.suggestion, source: 'local' };
      if (r.nodeId) out.nodeId = r.nodeId;
      if (r.missingStates && r.missingStates.length) out.missingStates = r.missingStates;
      out.guidelineUrl = base.guidelineUrl;
      return out;
    } catch (e) {
      return { ...base, status: 'warning' as const, suggestion: `Rule could not be evaluated: ${e instanceof Error ? e.message : String(e)}` };
    }
  });
  return { platform, score: scoreChecks(checks), checks: sortChecks(checks) };
}
