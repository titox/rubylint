import { ARIA_MARK, ariaAnnotationText, type AriaSpec } from './aria';
import type { InteractiveKind } from '../states/expected';

export interface AnnotateDeps {
  getNode(id: string): Promise<any | null>;
  /** Id of the "Accessibility" annotation category, or null to leave it uncategorised */
  categoryId(): Promise<string | null>;
}

interface Item { nodeId: string; name: string; kind: InteractiveKind; kindLabel: string; aria?: AriaSpec }

/** Write (or refresh) one RubyLint ARIA Dev Mode annotation per item; other annotations are kept */
export async function writeAriaAnnotations(items: Item[], deps: AnnotateDeps): Promise<{ written: number; failed: string[] }> {
  const categoryId = await deps.categoryId().catch(() => null);
  const failed: string[] = [];
  let written = 0;
  for (const item of items) {
    try {
      const node = await deps.getNode(item.nodeId);
      if (!node) { failed.push(`${item.name}: layer not found`); continue; }
      const kept = (Array.isArray(node.annotations) ? node.annotations : [])
        .filter((a: any) => !String(a.labelMarkdown ?? a.label ?? '').startsWith(ARIA_MARK))
        .map(({ labelMarkdown, label, categoryId: c, properties }: any) => ({
          ...(labelMarkdown ? { labelMarkdown } : label ? { label } : {}),
          ...(c ? { categoryId: c } : {}),
          ...(properties ? { properties } : {}),
        }));
      const mine: any = { labelMarkdown: ariaAnnotationText(item) };
      if (categoryId) mine.categoryId = categoryId;
      node.annotations = [...kept, mine];
      written++;
    } catch (e) {
      failed.push(`${item.name}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return { written, failed };
}
