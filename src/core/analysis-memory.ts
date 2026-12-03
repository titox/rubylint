/**
 * Per-component memory of the latest analysis, so selecting a component that was
 * already analysed shows its last result without another (paid) AI run.
 *
 * Pure logic only (index bookkeeping, fingerprinting, storage with quota
 * fallback); the Figma-specific wiring lives in src/ui/analysis-memory-handler.ts.
 */

export const MEMORY_INDEX_KEY = 'rubylint-analysis-index';
export const MEMORY_ENTRY_PREFIX = 'rubylint-analysis:';
export const MEMORY_LIMIT = 50;

export const entryKey = (nodeId: string): string => MEMORY_ENTRY_PREFIX + nodeId;

/** Newest first, no duplicates, junk dropped, capped at `limit` */
export function normalizeIndex(raw: unknown, limit = MEMORY_LIMIT): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of raw) {
    if (typeof id === 'string' && id && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out.slice(0, limit);
}

/** Move/add nodeId to the front; whatever falls past `limit` is evicted */
export function touchIndex(index: string[], nodeId: string, limit = MEMORY_LIMIT): { index: string[]; evicted: string[] } {
  const all = [nodeId, ...index.filter(id => id !== nodeId)];
  return { index: all.slice(0, limit), evicted: all.slice(limit) };
}

/** Small non-cryptographic string hash (djb2), hex */
export function hashString(input: string): string {
  let h = 5381;
  for (let i = 0; i < input.length; i++) h = ((h << 5) + h + input.charCodeAt(i)) | 0;
  return (h >>> 0).toString(16);
}

const MAX_FINGERPRINT_NODES = 3000;

/**
 * Cheap structural fingerprint of a node tree, used only to answer "did this
 * component change since it was analysed?". It reads the properties the audit
 * looks at (layout, paints and their variable bindings, text, effects, component
 * properties, description) rather than re-running the analysis.
 */
export function fingerprintNode(root: any): string {
  const parts: string[] = [];
  let count = 0;
  const stack: any[] = [root];
  while (stack.length > 0 && count < MAX_FINGERPRINT_NODES) {
    const n = stack.pop();
    count++;
    const row: any[] = [
      n.type, n.name, n.visible, n.opacity,
      typeof n.width === 'number' ? Math.round(n.width * 100) : null,
      typeof n.height === 'number' ? Math.round(n.height * 100) : null,
      n.layoutMode, n.itemSpacing, n.paddingLeft, n.paddingRight, n.paddingTop, n.paddingBottom,
      n.cornerRadius, n.strokeWeight, n.characters, n.fontSize, n.description,
    ];
    for (const key of ['fills', 'strokes', 'effects', 'boundVariables', 'componentPropertyDefinitions', 'componentPropertyReferences']) {
      let v: any;
      try { v = n[key]; } catch { v = undefined; }
      // Mixed values come back as a Symbol, which JSON can't serialise
      row.push(typeof v === 'symbol' ? 'mixed' : v === undefined ? null : v);
    }
    try {
      parts.push(JSON.stringify(row));
    } catch {
      parts.push(String(n.id));
    }
    const kids = n.children;
    if (Array.isArray(kids)) for (let i = kids.length - 1; i >= 0; i--) stack.push(kids[i]);
  }
  return hashString(parts.join('|')) + ':' + count;
}

/** The slice of figma.clientStorage the memory needs */
export interface MemoryStorage {
  getAsync(key: string): Promise<any>;
  setAsync(key: string, value: any): Promise<void>;
  deleteAsync(key: string): Promise<void>;
}

/**
 * Save an entry and update the index. If storage is full (clientStorage has a
 * small quota), drop the oldest remembered components and retry; never throws.
 * Returns the ids that were removed to make room.
 */
export async function saveEntry(storage: MemoryStorage, nodeId: string, payload: unknown, limit = MEMORY_LIMIT): Promise<string[]> {
  let index = normalizeIndex(await storage.getAsync(MEMORY_INDEX_KEY).catch(() => []), limit);
  const touched = touchIndex(index, nodeId, limit);
  const removed = [...touched.evicted];
  index = touched.index;
  for (const id of touched.evicted) await storage.deleteAsync(entryKey(id)).catch(() => undefined);

  for (;;) {
    try {
      await storage.setAsync(entryKey(nodeId), payload);
      await storage.setAsync(MEMORY_INDEX_KEY, index);
      return removed;
    } catch {
      const oldest = index.filter(id => id !== nodeId).pop();
      if (!oldest) return removed; // nothing left to free; give up quietly
      index = index.filter(id => id !== oldest);
      removed.push(oldest);
      await storage.deleteAsync(entryKey(oldest)).catch(() => undefined);
    }
  }
}

export async function loadEntry<T = any>(storage: MemoryStorage, nodeId: string): Promise<T | null> {
  try {
    const index = normalizeIndex(await storage.getAsync(MEMORY_INDEX_KEY));
    if (!index.includes(nodeId)) return null;
    const entry = await storage.getAsync(entryKey(nodeId));
    return entry && typeof entry === 'object' ? (entry as T) : null;
  } catch {
    return null;
  }
}

/** Delete every remembered analysis; returns how many were removed */
export async function clearAll(storage: MemoryStorage): Promise<number> {
  const index = normalizeIndex(await storage.getAsync(MEMORY_INDEX_KEY).catch(() => []), Infinity);
  for (const id of index) await storage.deleteAsync(entryKey(id)).catch(() => undefined);
  await storage.deleteAsync(MEMORY_INDEX_KEY).catch(() => undefined);
  return index.length;
}
