/// <reference types="@figma/plugin-typings" />

import {
  RUBRIC,
  assessmentMarkdown,
  normalizeScores,
  resolveAssessment,
  suggestScores,
  type CriterionId,
  type RubricScores,
  type RubricSignals,
} from '../core/adoption/rubric';

/** pluginData key holding the user's manual scores on the component */
export const ADOPTION_DATA_KEY = 'rubylint-adoption';

const MAX_INSTANCES_COUNTED = 2000;

/** Node the scores belong to: the component set for a variant, the main component for an instance */
async function resolveOwner(nodeId: string): Promise<ComponentNode | ComponentSetNode | null> {
  let node: BaseNode | null = await figma.getNodeByIdAsync(nodeId);
  if (!node) return null;
  if (node.type === 'INSTANCE') node = await node.getMainComponentAsync();
  if (node && node.type === 'COMPONENT' && node.parent && node.parent.type === 'COMPONENT_SET') node = node.parent;
  return node && (node.type === 'COMPONENT' || node.type === 'COMPONENT_SET') ? node : null;
}

async function gatherSignals(owner: ComponentNode | ComponentSetNode): Promise<RubricSignals> {
  const defs = owner.componentPropertyDefinitions;
  let variantAxes = 0;
  let componentProps = 0;
  for (const key of Object.keys(defs || {})) {
    if (defs[key].type === 'VARIANT') variantAxes++;
    else componentProps++;
  }

  const ownedIds = new Set<string>(owner.type === 'COMPONENT_SET' ? owner.children.map(c => c.id) : [owner.id]);
  let instanceCount = 0;
  const instances = figma.currentPage.findAllWithCriteria({ types: ['INSTANCE'] }).slice(0, MAX_INSTANCES_COUNTED);
  for (const inst of instances) {
    const main = await inst.getMainComponentAsync();
    if (main && ownedIds.has(main.id)) instanceCount++;
  }

  // Other local components, one name per set (variants aren't separate components)
  const otherNames: string[] = [];
  for (const n of figma.currentPage.findAllWithCriteria({ types: ['COMPONENT', 'COMPONENT_SET'] })) {
    if (n.id === owner.id) continue;
    if (n.type === 'COMPONENT' && n.parent && n.parent.type === 'COMPONENT_SET') continue;
    otherNames.push(n.name);
  }

  return { instanceCount, variantAxes, componentProps, otherNames, name: owner.name };
}

function readManual(owner: BaseNode): Partial<RubricScores> {
  try {
    const raw = owner.getPluginData(ADOPTION_DATA_KEY);
    return raw ? normalizeScores(JSON.parse(raw)) : {};
  } catch {
    return {};
  }
}

async function buildState(nodeId: string) {
  const owner = await resolveOwner(nodeId);
  if (!owner) return { nodeId, error: 'Select a component or component set to score.' };
  const signals = await gatherSignals(owner);
  const suggested = suggestScores(signals);
  const manual = readManual(owner);
  const assessment = resolveAssessment(suggested, manual);
  return {
    nodeId,
    ownerId: owner.id,
    ownerName: owner.name,
    rubric: RUBRIC,
    suggested,
    manual,
    assessment,
    markdown: assessmentMarkdown(assessment, suggested),
  };
}

export async function handleGetAdoptionScore(data: any): Promise<object> {
  return buildState(String(data?.nodeId || ''));
}

/**
 * Save one criterion's manual score (score 1–3), or clear it (score null) to go back
 * to the suggestion. Writes plugin data on the component, so it survives reopening.
 */
export async function handleSaveAdoptionScore(data: any): Promise<object> {
  const nodeId = String(data?.nodeId || '');
  const owner = await resolveOwner(nodeId);
  if (!owner) return { nodeId, error: 'Select a component or component set to score.' };
  const id = String(data?.criterion || '') as CriterionId;
  if (!RUBRIC.some(c => c.id === id)) return { nodeId, error: `Unknown criterion: ${id}` };

  const manual = readManual(owner);
  const next = normalizeScores({ ...manual, [id]: data?.score });
  if (data?.score === null || data?.score === undefined) delete next[id];
  owner.setPluginData(ADOPTION_DATA_KEY, Object.keys(next).length ? JSON.stringify(next) : '');
  return buildState(nodeId);
}
