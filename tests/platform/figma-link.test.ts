import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const html = readFileSync(join(process.cwd(), 'ui-enhanced.html'), 'utf8');
const grab = (name: string) => {
  const m = html.match(new RegExp(`function ${name}\\([^)]*\\) \\{[\\s\\S]*?\\n    \\}\\n`));
  if (!m) throw new Error(`${name} not found`);
  return m[0];
};
const ui = new Function(`${grab('extractFigmaFileKey')}${grab('buildFigmaNodeUrl')} return { extractFigmaFileKey, buildFigmaNodeUrl };`)();

test('extracts the file key from /design/, /file/ and /proto/ links', () => {
  assert.equal(ui.extractFigmaFileKey('https://www.figma.com/design/AbC123xyz/Ruby-DS?node-id=1-2&t=x'), 'AbC123xyz');
  assert.equal(ui.extractFigmaFileKey('https://www.figma.com/file/K9q8RtL2/Old-file'), 'K9q8RtL2');
  assert.equal(ui.extractFigmaFileKey('https://figma.com/proto/Zz77Pp/Prototype?node-id=3-4'), 'Zz77Pp');
  assert.equal(ui.extractFigmaFileKey('https://example.com/design/AbC123'), '');
  assert.equal(ui.extractFigmaFileKey(''), '');
});

test('builds https://www.figma.com/design/<fileKey>/?node-id=<id with - >', () => {
  assert.equal(ui.buildFigmaNodeUrl('AbC123', '12:34'), 'https://www.figma.com/design/AbC123/?node-id=12-34');
  assert.equal(ui.buildFigmaNodeUrl('AbC123', 'I5:6;7:8'), 'https://www.figma.com/design/AbC123/?node-id=I5-6;7-8');
  assert.equal(ui.buildFigmaNodeUrl('', '12:34'), '');
  assert.equal(ui.buildFigmaNodeUrl('AbC123', ''), '');
});

test('the pasted link is used when Figma hides the file key; JSON has figmaUrl only when known', () => {
  const run = (env: any) => new Function('env', `
  let currentAdoption = null;
    let { savedFigmaFileLink, lastFileKey, lastAnalyzedNodeId, currentMetadata, currentAuditScore, currentAnalysisData,
          currentAuditResults, currentNamingIssues, currentExistingDescription, currentAiNote } = env;
    ${grab('extractFigmaFileKey')}${grab('buildFigmaNodeUrl')}${grab('figmaNodeLink')}${grab('withoutEmptyStrings')}${grab('buildJsonExport')}
    return { link: figmaNodeLink(), json: buildJsonExport() };`)(env);
  const base = { lastAnalyzedNodeId: '1:2', currentMetadata: { component: 'b' }, currentAuditScore: 0, currentNamingIssues: [], currentAiNote: '' };
  const pasted = run({ ...base, lastFileKey: '', savedFigmaFileLink: 'https://www.figma.com/file/Paste9/x' });
  assert.equal(pasted.link, 'https://www.figma.com/design/Paste9/?node-id=1-2');
  assert.equal(pasted.json.figmaUrl, pasted.link);
  const none = run({ ...base, lastFileKey: '', savedFigmaFileLink: '' });
  assert.equal(none.link, '');
  assert.equal('figmaUrl' in none.json, false);
  const manifest = JSON.parse(readFileSync(join(process.cwd(), 'manifest.json'), 'utf8'));
  assert.equal(manifest.enablePrivatePluginApi, true);
});
