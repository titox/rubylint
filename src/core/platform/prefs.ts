import type { PlatformId } from './types';

export const PLATFORM_ORDER: PlatformId[] = ['hig', 'm3', 'web'];
export const DEFAULT_PLATFORMS: PlatformId[] = ['web'];
export const PLATFORM_PREFS_KEY = 'rubylint-platforms';

/** Stored picker value → valid ids in canonical order. Non-arrays fall back to the default; [] is a valid choice. */
export function normalizePlatformPrefs(raw: unknown): PlatformId[] {
  if (!Array.isArray(raw)) return [...DEFAULT_PLATFORMS];
  return PLATFORM_ORDER.filter(id => raw.includes(id));
}

/** Southleft design-systems knowledge service: opt-in, because it sends component details to a third party */
export const KNOWLEDGE_PREF_KEY = 'rubylint-design-knowledge';

export function normalizeKnowledgePref(raw: unknown): boolean {
  return raw === true;
}
