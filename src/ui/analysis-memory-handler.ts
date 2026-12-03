/// <reference types="@figma/plugin-typings" />

import { clearAll, fingerprintNode, loadEntry, saveEntry } from '../core/analysis-memory';
import { isValidNodeForAnalysis, sendMessageToUI } from '../utils/figma-helpers';

const storage = {
  getAsync: (k: string) => figma.clientStorage.getAsync(k),
  setAsync: (k: string, v: any) => figma.clientStorage.setAsync(k, v),
  deleteAsync: (k: string) => figma.clientStorage.deleteAsync(k),
};

/** What the UI is showing: avoids re-sending the same result on every selection tick */
let shownKey = '';

/**
 * The node an analysis of this selection is stored under — same rules as the
 * analyze handler: instance → main component, variant → its set, otherwise the
 * nearest component (or frame) ancestor.
 */
export async function resolveTarget(node: SceneNode | undefined): Promise<SceneNode | null> {
  if (!node) return null;
  let target: SceneNode | null = node;
  if (target.type === 'INSTANCE') target = await (target as InstanceNode).getMainComponentAsync();
  if (target && target.type === 'COMPONENT' && target.parent?.type === 'COMPONENT_SET') target = target.parent as ComponentSetNode;
  if (target && !isValidNodeForAnalysis(target)) {
    const componentTypes = new Set(['COMPONENT_SET', 'COMPONENT', 'INSTANCE']);
    let component: SceneNode | null = null;
    let frame: SceneNode | null = null;
    let a: BaseNode | null = target.parent;
    while (a && 'type' in a) {
      const s = a as SceneNode;
      if (componentTypes.has(s.type)) { component = s; break; }
      if (!frame && isValidNodeForAnalysis(s)) frame = s;
      a = a.parent;
    }
    target = component || frame;
  }
  if (target && target.type === 'INSTANCE') target = await (target as InstanceNode).getMainComponentAsync();
  if (target && target.type === 'COMPONENT' && target.parent?.type === 'COMPONENT_SET') target = target.parent as ComponentSetNode;
  return target && isValidNodeForAnalysis(target) ? target : null;
}

/** Remember a finished analysis for its node (the payload sent to the UI plus a fingerprint) */
export async function rememberAnalysis(node: SceneNode, payload: Record<string, unknown>): Promise<void> {
  try {
    const entry = { ...payload, fingerprint: fingerprintNode(node) };
    await saveEntry(storage, node.id, entry);
    shownKey = `${node.id}:${payload.analyzedAt}:false`;
  } catch (error) {
    console.warn('Could not remember analysis:', error);
  }
}

/**
 * On selection change: if the selected component was analysed before, show its
 * latest result (marked outdated when the component changed). `busy` suppresses
 * this while an analysis is running so it can't overwrite the incoming result.
 */
export async function showRememberedAnalysis(busy: boolean): Promise<void> {
  if (busy) return;
  try {
    const selection = figma.currentPage.selection;
    if (selection.length !== 1) return;
    const target = await resolveTarget(selection[0]);
    if (!target) return;
    const saved: any = await loadEntry(storage, target.id);
    if (!saved) return;
    const outdated = saved.fingerprint !== fingerprintNode(target);
    const key = `${target.id}:${saved.analyzedAt}:${outdated}`;
    if (key === shownKey) return;
    // The selection may have moved on while we were reading storage
    if (figma.currentPage.selection[0] !== selection[0]) return;
    shownKey = key;
    sendMessageToUI('enhanced-analysis-result', { ...saved, restored: true, outdated });
  } catch (error) {
    console.warn('Could not show remembered analysis:', error);
  }
}

export async function clearRememberedAnalyses(): Promise<number> {
  shownKey = '';
  return clearAll(storage);
}
