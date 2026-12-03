/** Ready-to-copy React and HTML snippets built from Figma properties and the control kind. */
import type { InteractiveKind } from '../states/expected';

type Prop = { name: string; values: string[]; default: string };

const STATE_PROP = /^(state|states|status|interaction)$/i;
const words = (s: string) => s.split(/[^A-Za-z0-9]+/).filter(Boolean);

export const componentIdentifier = (name: string) =>
  words(name).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join('') || 'Component';
const kebab = (name: string) => words(name).map(w => w.toLowerCase()).join('-') || 'component';
const camel = (name: string) => {
  const w = words(name);
  return w.map((x, i) => (i === 0 ? x.charAt(0).toLowerCase() + x.slice(1) : x.charAt(0).toUpperCase() + x.slice(1))).join('');
};
const isBoolean = (p: Prop) => p.values.length === 2 && [...p.values].sort().join() === 'false,true';
const isSwap = (p: Prop) => /^Instance swap/.test(p.values[0] || '');
const iconName = (def: string) => {
  const base = def.replace(/\s*\(.*\)$/, '');
  const last = base.split('/').pop() || base;
  return /^component instance$/i.test(last) ? '' : last.trim();
};

export function buildSnippets(input: { componentName: string; kind: InteractiveKind | null; properties: Prop[] }): { react: string; html: string } {
  const props = input.properties.filter(p => !STATE_PROP.test(p.name));
  const lines: string[] = [];
  let text = '';
  for (const p of props) {
    const key = camel(p.name);
    if (!key) continue;
    if (isBoolean(p)) { if (p.default === 'true') lines.push(key); continue; }
    if (isSwap(p)) { const n = iconName(p.default); lines.push(`${key}={<Icon${n ? ` name="${n}"` : ''} />}`); continue; }
    if (p.values.length <= 1) { if (!text) text = p.default; lines.push(`${key}="${p.default}"`); continue; }
    lines.push(`${key}="${p.default}"`);
  }
  const id = componentIdentifier(input.componentName);
  const react = lines.length ? `<${id}\n${lines.map(l => `  ${l}`).join('\n')}\n/>` : `<${id} />`;

  const cls = kebab(input.componentName);
  let html: string;
  switch (input.kind) {
    case 'link': html = `<a href="#">${text || 'Link text'}</a>`; break;
    case 'text-field': html = `<label for="${cls}">${text || 'Label'}</label>\n<input id="${cls}" type="text">`; break;
    case 'select': html = `<label for="${cls}">${text || 'Label'}</label>\n<select id="${cls}">\n  <option>Option</option>\n</select>`; break;
    case 'selection': html = `<input id="${cls}" type="checkbox">\n<label for="${cls}">${text || 'Label'}</label>`; break;
    case 'tab': html = `<button type="button" role="tab" aria-selected="false" class="${cls}">${text || 'Tab'}</button>`; break;
    default: html = `<button type="button" class="${cls}">${text || 'Label'}</button>`;
  }
  return { react, html };
}
