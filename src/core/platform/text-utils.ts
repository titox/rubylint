import type { RuleResult, TextInfo } from './types';

const BOLD_RE = /bold|black|heavy|semibold/i;

/** UPPER text-case, or ≥4 letters and none lowercase (short acronyms like OK/FAQ are fine) */
export function isAllCaps(t: TextInfo): boolean {
  if (t.textCase === 'UPPER' || t.textCase === 'SMALL_CAPS' || t.textCase === 'SMALL_CAPS_FORCED') return true;
  const letters = lettersOf(t.characters);
  return letters.length >= 4 && letters === letters.toUpperCase() && letters !== letters.toLowerCase();
}

/** First letter capitalised, other words start lowercase (acronyms allowed) */
export function isSentenceCase(s: string): boolean {
  const words = s.trim().split(/\s+/).filter(w => lettersOf(w).length > 0);
  if (words.length === 0) return true;
  const first = lettersOf(words[0]);
  if (first[0] && first[0] !== first[0].toUpperCase()) return false;
  return words.slice(1).every(w => {
    const letters = lettersOf(w);
    if (letters.length > 1 && letters === letters.toUpperCase()) return true; // acronym
    return letters[0] === letters[0].toLowerCase();
  });
}

export function isLargeText(t: TextInfo, minRegular: number, minBold: number): boolean {
  return t.fontSize >= minRegular || (BOLD_RE.test(t.fontStyle) && t.fontSize >= minBold);
}

/** Build a warning/fail result naming the first offender and the count */
export function offenders<T extends { nodeId: string; name: string }>(
  items: T[],
  status: 'warning' | 'fail',
  noun: string,
  describe: (item: T) => string,
): RuleResult {
  const shown = items.slice(0, 3).map(i => `'${i.name}' ${describe(i)}`).join(', ');
  const more = items.length > 3 ? ', …' : '';
  return { status, nodeId: items[0].nodeId, suggestion: `${items.length} ${noun}: ${shown}${more}` };
}

export const round = (n: number) => Math.round(n * 100) / 100;

/** Characters that have case (letters), without ES2018 unicode regexes */
function lettersOf(s: string): string {
  let out = '';
  for (const c of s) if (c.toLowerCase() !== c.toUpperCase()) out += c;
  return out;
}

/** Sentence-case only judged on short, single-sentence labels (2–5 words) */
export function isShortLabel(s: string): boolean {
  const t = s.trim();
  const words = t.split(/\s+/).length;
  return words >= 2 && words <= 5 && !/[.!?:;]\s/.test(t);
}

export const NA = {
  noText: 'No text layers',
  notInteractive: 'Not interactive',
  noIcons: 'No icons',
  noLayout: 'No auto layout',
  noRadius: 'No rounded corners',
  noColours: 'No solid colours',
} as const;

/**
 * Contrast for every text layer. Unmeasurable text (image/gradient background)
 * is a warning to check manually rather than a silent skip.
 */
export function contrastResult(texts: TextInfo[], largeRegular: number, largeBold: number): RuleResult {
  const bad = texts.filter(t => t.contrast !== null && t.contrast < (isLargeText(t, largeRegular, largeBold) ? 3 : 4.5));
  if (bad.length) return offenders(bad, 'fail', 'text layers below contrast minimum', t => `${round(t.contrast!)}:1`);
  const unknown = texts.filter(t => t.contrast === null);
  if (unknown.length) {
    const r = offenders(unknown, 'warning', 'text layers with unmeasurable contrast', t => t.contrastReason ? `(${t.contrastReason})` : '');
    return { ...r, suggestion: `${r.suggestion.replace(/ ,/g, ',').trim()} — not measurable, check manually` };
  }
  return { status: 'pass', suggestion: 'All text meets contrast minimums' };
}
