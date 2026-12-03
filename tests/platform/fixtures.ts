import type { PlatformContext, TextInfo, PlatformCheck } from '../../src/core/platform/types';

export function makeCtx(overrides: Partial<PlatformContext> = {}): PlatformContext {
  return {
    rootName: 'Component',
    rootNodeId: 'root',
    isInteractive: false,
    states: [],
    hitArea: null,
    texts: [],
    icons: [],
    paints: [],
    layouts: [],
    radii: [],
    sizedBoxes: [],
    hasDarkMode: true,
    brandFonts: [],
    ...overrides,
  };
}

export function text(o: Partial<TextInfo> = {}): TextInfo {
  return {
    nodeId: 't1',
    name: 'Label',
    fontFamily: 'SF Pro',
    fontStyle: 'Regular',
    fontSize: 17,
    characters: 'Continue',
    textCase: 'ORIGINAL',
    contrast: 7,
    ...o,
  };
}

export function chk(status: PlatformCheck['status'], source: PlatformCheck['source'] = 'local'): PlatformCheck {
  return { check: status, ruleId: `r.${status}`, status, suggestion: '', source };
}
