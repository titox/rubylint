/** ARIA guidance per kind of interactive control (WAI-ARIA Authoring Practices). */
import type { InteractiveKind } from '../states/expected';

export interface AriaState { state: string; attr: string }
export interface AriaSpec {
  /** Native HTML element to prefer */
  element: string;
  /** Implicit or explicit ARIA role */
  role: string;
  states: AriaState[];
  keyboard: string;
  /** Where the accessible name comes from */
  name: string;
  apg: string;
}

const APG = 'https://www.w3.org/WAI/ARIA/apg/patterns/';
const FOCUS: AriaState = { state: 'Focus', attr: 'CSS :focus-visible ring (no ARIA attribute)' };
const HOVER: AriaState = { state: 'Hover', attr: 'CSS :hover only (no ARIA attribute)' };

export const ARIA: Record<InteractiveKind, AriaSpec> = {
  button: {
    element: '<button>', role: 'button (implicit)',
    states: [HOVER, FOCUS,
      { state: 'Pressed', attr: 'CSS :active; aria-pressed="true" only for toggle buttons' },
      { state: 'Disabled', attr: 'disabled (or aria-disabled="true" to keep it focusable)' }],
    keyboard: 'Enter, Space', name: 'Visible label text; aria-label if icon-only', apg: APG + 'button/',
  },
  link: {
    element: '<a href>', role: 'link (implicit)',
    states: [HOVER, FOCUS, { state: 'Pressed', attr: 'CSS :active' },
      { state: 'Visited', attr: 'CSS :visited' }, { state: 'Current page', attr: 'aria-current="page"' }],
    keyboard: 'Enter', name: 'Link text (describes the destination); aria-label if icon-only', apg: APG + 'link/',
  },
  'text-field': {
    element: '<input> + <label for>', role: 'textbox (implicit)',
    states: [HOVER, FOCUS,
      { state: 'Disabled', attr: 'disabled' },
      { state: 'Error', attr: 'aria-invalid="true" + aria-describedby → error message id' },
      { state: 'Filled', attr: 'value (no ARIA attribute)' },
      { state: 'Required', attr: 'required / aria-required="true"' }],
    keyboard: 'Standard text editing; Tab moves on', name: '<label for> or aria-labelledby (placeholder is not a label)', apg: APG,
  },
  selection: {
    element: '<input type="checkbox|radio">', role: 'checkbox, radio, or switch (role="switch")',
    states: [HOVER, FOCUS,
      { state: 'Selected', attr: 'checked / aria-checked="true|false|mixed"' },
      { state: 'Disabled', attr: 'disabled' }],
    keyboard: 'Space toggles; radios move with arrow keys', name: '<label for> wrapping or pointing at the input', apg: APG + 'checkbox/',
  },
  select: {
    element: '<select> (or role="combobox" + listbox)', role: 'combobox',
    states: [HOVER, FOCUS,
      { state: 'Open', attr: 'aria-expanded="true" + aria-controls → listbox id' },
      { state: 'Disabled', attr: 'disabled' },
      { state: 'Error', attr: 'aria-invalid="true" + aria-describedby' }],
    keyboard: 'Arrow keys move, Enter selects, Esc closes', name: '<label for> or aria-labelledby', apg: APG + 'combobox/',
  },
  tab: {
    element: '<button role="tab"> inside role="tablist"', role: 'tab',
    states: [HOVER, FOCUS,
      { state: 'Selected', attr: 'aria-selected="true" + aria-controls → tabpanel id' },
      { state: 'Disabled', attr: 'aria-disabled="true"' }],
    keyboard: 'Arrow keys between tabs, Home/End', name: 'Visible tab text', apg: APG + 'tabs/',
  },
  chip: {
    element: '<button>', role: 'button (filter chip: aria-pressed)',
    states: [HOVER, FOCUS,
      { state: 'Selected', attr: 'aria-pressed="true"' },
      { state: 'Disabled', attr: 'disabled' }],
    keyboard: 'Enter, Space; Delete/Backspace removes an input chip', name: 'Visible chip text', apg: APG + 'button/',
  },
  generic: {
    element: '<button> or <a href> (avoid <div onclick>)', role: 'button or link',
    states: [HOVER, FOCUS, { state: 'Disabled', attr: 'disabled / aria-disabled="true"' }],
    keyboard: 'Enter (and Space for buttons)', name: 'Visible text or aria-label', apg: APG,
  },
};

export function ariaFor(kind: InteractiveKind): AriaSpec {
  return ARIA[kind] ?? ARIA.generic;
}

interface AriaItem { name: string; kindLabel: string; aria?: AriaSpec; kind: InteractiveKind }
const spec = (i: AriaItem) => i.aria ?? ariaFor(i.kind);
const cell = (s: string) => s.replace(/\|/g, '\\|');
const ariaStates = (s: AriaSpec) => s.states.filter(x => !/no ARIA attribute|^CSS/.test(x.attr));

/** "Accessibility · ARIA" section for the Markdown export ('' when there are no items) */
export function ariaMarkdown(items: AriaItem[]): string {
  if (!items.length) return '';
  let md = `## Accessibility · ARIA\n\n| Item | Element | Role | States → ARIA | Keyboard | Accessible name |\n|---|---|---|---|---|---|\n`;
  for (const i of items) {
    const s = spec(i);
    const states = ariaStates(s).map(x => `${x.state} → ${x.attr}`).join('<br>') || '-';
    md += `| ${cell(i.name)} | \`${cell(s.element)}\` | ${cell(s.role)} | ${cell(states)} | ${cell(s.keyboard)} | ${cell(s.name)} |\n`;
  }
  return md + `\nPatterns: [WAI-ARIA Authoring Practices](${APG})\n\n`;
}

/** One bullet for the developer prompt */
export function ariaPromptLine(i: AriaItem): string {
  const s = spec(i);
  const states = ariaStates(s).map(x => `${x.state} → ${x.attr}`).join('; ');
  return `- ${i.name} (${i.kindLabel}): use \`${s.element}\`, role ${s.role}${states ? `; ${states}` : ''}; keyboard: ${s.keyboard}; name: ${s.name}`;
}

/** Marks annotations written by RubyLint so they can be replaced, never duplicated */
export const ARIA_MARK = '**ARIA** · RubyLint';

/** Markdown text for a Figma Dev Mode annotation */
export function ariaAnnotationText(i: AriaItem): string {
  const s = spec(i);
  const lines = [ARIA_MARK, `Element: \`${s.element}\` · Role: ${s.role}`];
  for (const x of ariaStates(s)) lines.push(`- ${x.state}: ${x.attr}`);
  lines.push(`Keyboard: ${s.keyboard}`, `Name: ${s.name}`);
  return lines.join('\n');
}
