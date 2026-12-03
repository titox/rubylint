/**
 * Design-system adoption rubric (draft): five criteria scored 1–3, total /15,
 * mapped to a decision band. Pure functions only so the plugin and tests share them.
 *
 * Reuse, Pattern Strength and System Fit can be *suggested* from the file;
 * Value and Evidence cannot (nothing in a Figma file records them), so they
 * are always manual. Manual scores override suggestions.
 */

export const CRITERIA = ['reuse', 'patternStrength', 'systemFit', 'value', 'evidence'] as const;
export type CriterionId = typeof CRITERIA[number];
export type Score = 1 | 2 | 3;
export type RubricScores = Record<CriterionId, Score>;

export interface CriterionMeta {
  id: CriterionId;
  label: string;
  /** Meaning of score 1, 2, 3 */
  levels: [string, string, string];
  /** Whether the plugin can suggest a score from the file */
  suggestible: boolean;
}

export const RUBRIC: CriterionMeta[] = [
  { id: 'reuse', label: 'Reuse', suggestible: true, levels: ['One-off use', 'Used in a few places', 'Needed across teams or products'] },
  { id: 'patternStrength', label: 'Pattern Strength', suggestible: true, levels: ['Very specific solution', 'Some flexibility', 'Clear, reusable pattern with variants'] },
  { id: 'systemFit', label: 'System Fit', suggestible: true, levels: ['Duplicates or conflicts with existing components', 'Could fit with some adjustments', 'Clearly extends and improves the system'] },
  { id: 'value', label: 'Value', suggestible: false, levels: ['Low impact or adds complexity', 'Moderate benefit', 'Saves time, reduces duplication, or solves a clear problem'] },
  { id: 'evidence', label: 'Evidence', suggestible: false, levels: ['Hypothetical need', 'Some examples', 'Proven need (multiple teams or repeated implementations)'] },
];

export const MAX_TOTAL = CRITERIA.length * 3;

export type DecisionId = 'add' | 'refine' | 'incubate' | 'reject';
export interface Decision { id: DecisionId; label: string; range: string }

/** Decision guide: 13–15 add, 10–12 refine/extend, 7–9 incubate, ≤6 do not add */
export function decide(total: number): Decision {
  if (total >= 13) return { id: 'add', label: 'Add to the design system', range: '13–15' };
  if (total >= 10) return { id: 'refine', label: 'Refine or extend an existing component', range: '10–12' };
  if (total >= 7) return { id: 'incubate', label: 'Incubate and gather more evidence', range: '7–9' };
  return { id: 'reject', label: 'Do not add', range: '6 or below' };
}

/** 1, 2, 3 (also "2" or 2.0) → Score; anything else → null */
export function toScore(raw: unknown): Score | null {
  const n = typeof raw === 'string' ? Number(raw) : raw;
  return n === 1 || n === 2 || n === 3 ? n : null;
}

/** Stored/untrusted value → only valid criteria with valid scores */
export function normalizeScores(raw: unknown): Partial<RubricScores> {
  const out: Partial<RubricScores> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const id of CRITERIA) {
    const s = toScore((raw as Record<string, unknown>)[id]);
    if (s) out[id] = s;
  }
  return out;
}

export interface Suggestion { score: Score; reason: string }
export type Suggestions = Partial<Record<CriterionId, Suggestion>>;

/** Facts the plugin can read from the file */
export interface RubricSignals {
  /** Instances of this component on the current page */
  instanceCount: number;
  /** Variant properties (axes) on the component set; 0 for a plain component */
  variantAxes: number;
  /** Boolean/text/instance-swap/slot properties */
  componentProps: number;
  /** Names of other local components in the file, to compare against */
  otherNames: string[];
  /** This component's name */
  name: string;
}

function tokens(name: string): string[] {
  return name
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

export interface NameMatch { name: string; kind: 'duplicate' | 'similar' }

/** Other components whose names are the same (duplicate) or share at least half their words (similar) */
export function similarComponents(name: string, others: string[]): NameMatch[] {
  const mine = new Set(tokens(name));
  if (mine.size === 0) return [];
  const found: NameMatch[] = [];
  const seen = new Set<string>();
  for (const other of others) {
    const key = tokens(other).join(' ');
    if (!key || seen.has(key) || other === name) continue;
    seen.add(key);
    const theirs = new Set(tokens(other));
    let shared = 0;
    mine.forEach(t => { if (theirs.has(t)) shared++; });
    const jaccard = shared / (mine.size + theirs.size - shared);
    if (jaccard === 1) found.push({ name: other, kind: 'duplicate' });
    else if (jaccard >= 0.5) found.push({ name: other, kind: 'similar' });
  }
  return found;
}

/**
 * Suggest Reuse, Pattern Strength and System Fit. Deliberately conservative:
 * Reuse caps at 2 (cross-team need isn't visible in one file) and System Fit
 * reaches 3 only when other components exist to compare against and none overlap.
 */
export function suggestScores(s: RubricSignals): Suggestions {
  const out: Suggestions = {};

  if (s.instanceCount >= 2) {
    out.reuse = { score: 2, reason: `${s.instanceCount} instances on this page. Cross-team reuse can't be seen from the file, so confirm 3 yourself.` };
  } else {
    out.reuse = { score: 1, reason: s.instanceCount === 1 ? 'Only 1 instance on this page.' : 'No instances on this page.' };
  }

  if (s.variantAxes >= 2 || (s.variantAxes >= 1 && s.componentProps >= 2)) {
    out.patternStrength = { score: 3, reason: `${s.variantAxes} variant ${s.variantAxes === 1 ? 'axis' : 'axes'} and ${s.componentProps} component ${s.componentProps === 1 ? 'property' : 'properties'}.` };
  } else if (s.variantAxes >= 1 || s.componentProps >= 1) {
    out.patternStrength = { score: 2, reason: `${s.variantAxes} variant ${s.variantAxes === 1 ? 'axis' : 'axes'} and ${s.componentProps} component ${s.componentProps === 1 ? 'property' : 'properties'}.` };
  } else {
    out.patternStrength = { score: 1, reason: 'No variants or component properties.' };
  }

  const matches = similarComponents(s.name, s.otherNames);
  const dup = matches.find(m => m.kind === 'duplicate');
  if (dup) {
    out.systemFit = { score: 1, reason: `Same name as existing component "${dup.name}".` };
  } else if (matches.length > 0) {
    out.systemFit = { score: 2, reason: `Similar to ${matches.slice(0, 3).map(m => `"${m.name}"`).join(', ')}.` };
  } else if (s.otherNames.length > 0) {
    out.systemFit = { score: 3, reason: `No overlap with the ${s.otherNames.length} other local components. Library components aren't checked.` };
  } else {
    out.systemFit = { score: 2, reason: 'No other local components to compare against.' };
  }

  return out;
}

export type ScoreSource = 'manual' | 'suggested';

export interface Assessment {
  scores: Partial<RubricScores>;
  sources: Partial<Record<CriterionId, ScoreSource>>;
  /** Present only when all five criteria are scored */
  total: number | null;
  decision: Decision | null;
  /** Criteria still needing a score */
  missing: CriterionId[];
}

/** Manual scores win; suggestions fill the rest; total/decision only when complete */
export function resolveAssessment(suggested: Suggestions, manual: Partial<RubricScores>): Assessment {
  const scores: Partial<RubricScores> = {};
  const sources: Partial<Record<CriterionId, ScoreSource>> = {};
  const missing: CriterionId[] = [];
  for (const id of CRITERIA) {
    const m = manual[id];
    const sug = suggested[id];
    if (m) { scores[id] = m; sources[id] = 'manual'; }
    else if (sug) { scores[id] = sug.score; sources[id] = 'suggested'; }
    else missing.push(id);
  }
  if (missing.length > 0) return { scores, sources, total: null, decision: null, missing };
  const total = CRITERIA.reduce((sum, id) => sum + (scores[id] as number), 0);
  return { scores, sources, total, decision: decide(total), missing };
}

/** Markdown section for exports; '' when nothing is scored yet */
export function assessmentMarkdown(a: Assessment, suggested: Suggestions = {}): string {
  if (Object.keys(a.scores).length === 0) return '';
  const rows = RUBRIC.map(c => {
    const score = a.scores[c.id];
    const note = a.sources[c.id] === 'suggested' ? `suggested: ${suggested[c.id]?.reason ?? ''}` : score ? 'set manually' : 'not scored';
    return `| ${c.label} | ${score ? `${score}/3 — ${c.levels[score - 1]}` : '—'} | ${note} |`;
  });
  let out = `## Design System Adoption\n\n| Criterion | Score | Basis |\n|-----------|-------|-------|\n${rows.join('\n')}\n\n`;
  if (a.total !== null && a.decision) {
    out += `**Total: ${a.total}/${MAX_TOTAL}** (${a.decision.range}) — ${a.decision.label}\n\n`;
  } else {
    out += `**Total: incomplete** — still to score: ${a.missing.map(id => RUBRIC.find(c => c.id === id)!.label).join(', ')}\n\n`;
  }
  return out;
}
