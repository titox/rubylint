/** Where to put numbered callouts around a component for its anatomy picture. */

export interface Part { name: string; x: number; y: number; width: number; height: number }
export interface Callout { number: number; name: string; side: 'left' | 'right'; anchorX: number; anchorY: number; labelX: number; labelY: number }

export function layoutCallouts(parts: Part[], size: { width: number; height: number }, opts: { gap: number; labelHeight: number }): Callout[] {
  const nextFree = { left: -Infinity, right: -Infinity };
  return parts.map((p, i) => {
    const side: 'left' | 'right' = i % 2 === 0 ? 'left' : 'right';
    const anchorX = side === 'left' ? p.x : p.x + p.width; // edge facing the label: lines never cross the part
    const anchorY = p.y + p.height / 2;
    const labelY = Math.max(anchorY - opts.labelHeight / 2, nextFree[side]);
    nextFree[side] = labelY + opts.labelHeight;
    return { number: i + 1, name: p.name, side, anchorX, anchorY, labelX: side === 'left' ? -opts.gap : size.width + opts.gap, labelY };
  });
}
