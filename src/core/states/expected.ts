/** Which interaction states each kind of control needs, and why. */
import { ariaFor, type AriaSpec } from '../a11y/aria';

export type InteractiveKind = 'button' | 'link' | 'text-field' | 'selection' | 'select' | 'tab' | 'chip' | 'generic';
export type ExpectedState = 'Hover' | 'Focus' | 'Pressed' | 'Disabled' | 'Error' | 'Filled' | 'Selected' | 'Visited' | 'Open';

export const KIND_LABEL: Record<InteractiveKind, string> = {
  button: 'Button', link: 'Link', 'text-field': 'Text field', selection: 'Checkbox / radio / switch',
  select: 'Dropdown', tab: 'Tab', chip: 'Chip', generic: 'Interactive element',
};

const EXPECTED: Record<InteractiveKind, ExpectedState[]> = {
  button: ['Hover', 'Focus', 'Pressed', 'Disabled'],
  link: ['Hover', 'Focus', 'Pressed', 'Visited'],
  'text-field': ['Hover', 'Focus', 'Disabled', 'Error', 'Filled'],
  selection: ['Hover', 'Focus', 'Pressed', 'Disabled', 'Selected'],
  select: ['Hover', 'Focus', 'Disabled', 'Open', 'Error'],
  tab: ['Hover', 'Focus', 'Pressed', 'Selected'],
  chip: ['Hover', 'Focus', 'Pressed', 'Disabled', 'Selected'],
  generic: ['Hover', 'Focus', 'Pressed', 'Disabled'],
};

export const STATE_INFO: Record<ExpectedState, string> = {
  Hover: 'Pointer is over it (web, iPad, desktop) — a subtle fill or underline change shows it is clickable.',
  Focus: 'Reached by keyboard or switch control — needs a clearly visible focus ring (WCAG 2.4.7).',
  Pressed: 'While tapped or clicked — immediate feedback that the press registered (HIG Pressed, M3 Pressed).',
  Disabled: 'Not available right now — dimmed (e.g. 40% opacity) and not focusable; explain why nearby if possible.',
  Error: 'Invalid value — red border plus an error message, never colour alone (WCAG 1.4.1, 3.3.1).',
  Filled: 'Has a value — shows the entered text and how the label/placeholder moves.',
  Selected: 'On / checked / current — must differ from unselected by more than colour (WCAG 1.4.1).',
  Visited: 'Link already opened — optional on the web, helps users track where they have been.',
  Open: 'Menu or list expanded — shows the options panel and the open indicator.',
};

const ALIASES: Record<string, ExpectedState> = {
  hover: 'Hover', hovered: 'Hover',
  focus: 'Focus', focused: 'Focus', 'focus-visible': 'Focus', 'focus visible': 'Focus',
  pressed: 'Pressed', active: 'Pressed', highlighted: 'Pressed',
  disabled: 'Disabled', inactive: 'Disabled',
  error: 'Error', invalid: 'Error', danger: 'Error',
  filled: 'Filled', 'has value': 'Filled', value: 'Filled', typing: 'Filled',
  selected: 'Selected', checked: 'Selected', on: 'Selected', current: 'Selected',
  visited: 'Visited',
  open: 'Open', opened: 'Open', expanded: 'Open',
};

/** Canonical state for a variant value ("hovered" → Hover), or null */
export function canonicalState(value: string): ExpectedState | null {
  return ALIASES[String(value).trim().toLowerCase()] ?? null;
}

const KIND_RULES: Array<[RegExp, InteractiveKind]> = [
  [/\b(text ?field|textfield|input|text ?area|textarea|search ?(bar|field))\b/i, 'text-field'],
  [/\b(dropdown|select|combo ?box|picker)\b/i, 'select'],
  [/\b(checkbox|check-box|radio|switch|toggle)\b/i, 'selection'],
  [/\b(link|anchor|hyperlink)\b/i, 'link'],
  [/\b(button|btn|fab|cta)\b/i, 'button'],
  [/\b(icon-btn|icon-button)\b/i, 'button'],
  [/\b(tabs?|segmented)\b/i, 'tab'],
  [/\b(chip|tag|pill)\b/i, 'chip'],
];

/** Kind of control from its layer/component name, or null when not interactive */
export function classifyInteractive(name: string): InteractiveKind | null {
  const words = name.replace(/[_/]/g, ' ');
  for (const [re, kind] of KIND_RULES) if (re.test(words)) return kind;
  return null;
}

export interface InteractiveItemInput { nodeId: string; name: string; kind: InteractiveKind; states: string[] }
export interface InteractiveItemAudit {
  nodeId: string;
  name: string;
  kind: InteractiveKind;
  kindLabel: string;
  found: ExpectedState[];
  /** The component's own state values as designed (e.g. enabled, hovered), in variant order */
  designed: string[];
  /** Designed value → canonical state ("hovered" → "Hover"), for picture lookups */
  canonical: Record<string, ExpectedState>;
  missing: Array<{ state: ExpectedState; why: string }>;
  /** True for the analysed component itself; false for nested instances */
  isRoot?: boolean;
  aria?: AriaSpec;
}

export function auditInteractiveItem(item: InteractiveItemInput): InteractiveItemAudit {
  const have = new Set(item.states.map(s => ALIASES[s.trim().toLowerCase()]).filter(Boolean));
  const expected = EXPECTED[item.kind];
  return {
    nodeId: item.nodeId,
    name: item.name,
    kind: item.kind,
    kindLabel: KIND_LABEL[item.kind],
    found: expected.filter(s => have.has(s)),
    designed: [...new Set(item.states.map(s => s.trim()).filter(Boolean))],
    canonical: Object.fromEntries(item.states
      .map(s => [s.trim(), ALIASES[s.trim().toLowerCase()]] as const)
      .filter((pair): pair is readonly [string, ExpectedState] => !!pair[1])),
    missing: expected.filter(s => !have.has(s)).map(state => ({ state, why: STATE_INFO[state] })),
    aria: ariaFor(item.kind),
  };
}
