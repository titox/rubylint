/**
 * Platform guideline checks (Apple HIG + Material 3).
 * Rules run over a plain-data PlatformContext so they can be unit-tested
 * without the Figma runtime.
 */
import type { InteractiveKind } from '../states/expected';

export type PlatformId = 'hig' | 'm3' | 'web';
export type PlatformStatus = 'pass' | 'warning' | 'fail' | 'na';

export type TextCaseValue = 'ORIGINAL' | 'UPPER' | 'LOWER' | 'TITLE' | 'SMALL_CAPS' | 'SMALL_CAPS_FORCED';

export interface TextInfo {
  nodeId: string;
  name: string;
  fontFamily: string;
  fontStyle: string;
  fontSize: number;
  characters: string;
  textCase: TextCaseValue;
  /** Contrast ratio against the nearest background, or null when unknown */
  contrast: number | null;
  /** Why contrast couldn't be measured (image or gradient background, no colour value) */
  contrastReason?: string;
}

export interface BoxInfo {
  nodeId: string;
  name: string;
  width: number;
  height: number;
  /** False when the axis hugs content or fills its parent (not designer-set) */
  gridWidth?: boolean;
  gridHeight?: boolean;
}

/** A solid fill or stroke; bound = uses a variable or a style */
export interface PaintInfo {
  nodeId: string;
  name: string;
  bound: boolean;
}

export interface LayoutInfo {
  nodeId: string;
  name: string;
  width: number;
  paddingLeft: number;
  paddingRight: number;
  paddingTop: number;
  paddingBottom: number;
  itemSpacing: number;
  isRoot: boolean;
  /** Auto-layout distributes space; itemSpacing is computed, not chosen */
  spaceBetween?: boolean;
}

export interface RadiusInfo {
  nodeId: string;
  name: string;
  radius: number;
  height: number;
}

export interface PlatformContext {
  rootName: string;
  rootNodeId: string;
  isInteractive: boolean;
  /** Lowercased state names */
  states: string[];
  /** Smallest variant (component set) or the root */
  hitArea: BoxInfo | null;
  texts: TextInfo[];
  icons: BoxInfo[];
  paints: PaintInfo[];
  layouts: LayoutInfo[];
  radii: RadiusInfo[];
  /** Every visible frame/component/instance — used for the 4dp grid */
  sizedBoxes: BoxInfo[];
  hasDarkMode: boolean;
  /** Font families used by the file's local text styles */
  brandFonts: string[];
  /** Control kind from the component name (button, text-field…), or null */
  rootKind?: InteractiveKind | null;
  /** Component description + Dev Mode annotation text, where aria-label etc. can be documented */
  ariaNotes?: string;
}

export interface RuleResult {
  status: PlatformStatus;
  suggestion: string;
  nodeId?: string;
  /** States rules: canonical names (Hover, Focus, Pressed, Disabled) that are missing */
  missingStates?: string[];
}

export interface PlatformRule {
  id: string;
  platform: PlatformId;
  title: string;
  guidelineUrl: string;
  /** Shown when applies() is false, e.g. 'No text layers' */
  naReason?: string;
  applies(ctx: PlatformContext): boolean;
  check(ctx: PlatformContext): RuleResult;
}

export interface PlatformCheck {
  check: string;
  ruleId: string;
  status: PlatformStatus;
  suggestion: string;
  source: 'local' | 'ai';
  nodeId?: string;
  guidelineUrl?: string;
  missingStates?: string[];
}

export interface PlatformReport {
  platform: PlatformId;
  score: { passed: number; total: number };
  checks: PlatformCheck[];
}

export interface PlatformGuidelinesResult {
  hig: PlatformReport;
  m3: PlatformReport;
  /** Missing on analyses cached before the Web review existed */
  web?: PlatformReport;
}
