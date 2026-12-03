import type { PlatformCheck, PlatformId, PlatformReport } from './types';
import { sortChecks } from './engine';

/** Judgement rules answered by the AI provider. Shown as "AI opinion", never scored. */
export const AI_RULES: Record<PlatformId, Array<{ ruleId: string; title: string; question: string }>> = {
  hig: [
    { ruleId: 'hig.ai.hierarchy', title: 'Clear visual hierarchy', question: 'Is the most important content/action visually dominant?' },
    { ruleId: 'hig.ai.native-patterns', title: 'Uses iOS patterns', question: 'Does it follow iOS idioms and avoid Android-only ones (FAB, ripple, snackbar)?' },
    { ruleId: 'hig.ai.deference', title: 'Content-first, minimal chrome', question: 'Does the UI defer to content with restrained decoration?' },
    { ruleId: 'hig.ai.control-choice', title: 'Right control for the job', question: 'Is the iOS control appropriate (e.g. switch vs checkbox, segmented control vs tabs)?' },
  ],
  m3: [
    { ruleId: 'm3.ai.emphasis', title: 'Button emphasis hierarchy', question: 'Are filled/tonal/outlined/text emphasis levels used correctly?' },
    { ruleId: 'm3.ai.color-roles', title: 'Colour roles used correctly', question: 'Are primary/secondary/tertiary/surface roles used for the right purpose?' },
    { ruleId: 'm3.ai.native-patterns', title: 'Uses Android/M3 patterns', question: 'Does it follow M3 idioms and avoid iOS-only ones (iOS switches, bottom action sheets styled as iOS)?' },
    { ruleId: 'm3.ai.hierarchy', title: 'Clear visual hierarchy', question: 'Is the most important content/action visually dominant?' },
  ],
  web: [
    { ruleId: 'web.ai.structure', title: 'Clear headings and structure', question: 'Would the content map to clear headings, landmarks and a logical reading/focus order (WCAG 1.3.1, 2.4.3)?' },
    { ruleId: 'web.ai.link-vs-button', title: 'Links vs buttons', question: 'Do navigation elements look like links and actions look like buttons, with descriptive labels (WCAG 2.4.4)?' },
    { ruleId: 'web.ai.responsive', title: 'Works at narrow widths', question: 'Would the layout reflow to a 320px-wide viewport without losing content or needing horizontal scroll (WCAG 1.4.10)?' },
    { ruleId: 'web.ai.color-only', title: 'Not colour alone', question: 'Is meaning (errors, status, selection, links) shown by more than colour alone (WCAG 1.4.1)?' },
  ],
};

const VALID_STATUS = new Set(['pass', 'warning', 'fail']);

export function platformPromptSection(): string {
  const list = (p: PlatformId) => AI_RULES[p].map(r => `  - ${r.ruleId}: ${r.question}`).join('\n');
  return `

PLATFORM GUIDELINE REVIEW (Apple Human Interface Guidelines, Material 3 and Web/WCAG 2.2):
Also include a top-level key "platformGuidelines" in your JSON response:
"platformGuidelines": {
  "hig": [{ "ruleId": "hig.ai.hierarchy", "status": "pass|warning|fail", "suggestion": "one short, specific sentence" }],
  "m3":  [{ "ruleId": "m3.ai.emphasis", "status": "pass|warning|fail", "suggestion": "one short, specific sentence" }],
  "web": [{ "ruleId": "web.ai.structure", "status": "pass|warning|fail", "suggestion": "one short, specific sentence" }]
}
Return exactly one entry per ruleId below. Status must be pass, warning or fail. Keep it design-level, not code.
Apple HIG rules:
${list('hig')}
Material 3 rules:
${list('m3')}
Web (WCAG 2.2 AA) rules:
${list('web')}
Do not judge sizes, touch targets, contrast, fonts, type scale, spacing, corner radius, icon size, label case or missing states — those are measured separately.`;
}

export function parsePlatformAI(raw: unknown): Record<PlatformId, PlatformCheck[]> {
  const out: Record<PlatformId, PlatformCheck[]> = { hig: [], m3: [], web: [] };
  if (!raw || typeof raw !== 'object') return out;
  for (const platform of ['hig', 'm3', 'web'] as PlatformId[]) {
    const rows = (raw as Record<string, unknown>)[platform];
    if (!Array.isArray(rows)) continue;
    const seen = new Set<string>();
    for (const row of rows) {
      if (!row || typeof row !== 'object') continue;
      const { ruleId, status, suggestion } = row as Record<string, unknown>;
      const def = AI_RULES[platform].find(r => r.ruleId === ruleId);
      if (!def || seen.has(def.ruleId) || typeof status !== 'string' || !VALID_STATUS.has(status)) continue;
      seen.add(def.ruleId);
      out[platform].push({
        check: def.title,
        ruleId: def.ruleId,
        status: status as PlatformCheck['status'],
        suggestion: typeof suggestion === 'string' ? suggestion : '',
        source: 'ai',
      });
    }
  }
  return out;
}

/** Append AI rows; score is untouched (AI is never scored). */
export function mergeAI(report: PlatformReport, ai: PlatformCheck[]): PlatformReport {
  return { ...report, checks: sortChecks([...report.checks, ...ai]) };
}
