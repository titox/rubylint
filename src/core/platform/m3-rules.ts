import type { PlatformRule, BoxInfo } from './types';
import { isAllCaps, isSentenceCase, isShortLabel, offenders, round } from './text-utils';
import { NA, contrastResult } from './text-utils';

const M3 = 'https://m3.material.io/';
const TYPE_SCALE = [57, 45, 36, 32, 28, 24, 22, 16, 14, 12, 11];
const SHAPE_SCALE = [0, 4, 8, 12, 16, 28];
const M3_FONT_RE = /^(Roboto|Roboto Flex|Google Sans)\b/i;

const hasText = (ctx: { texts: unknown[] }) => ctx.texts.length > 0;
const onGrid = (n: number) => Math.abs(round(n) % 4) < 0.01;

export const M3_RULES: PlatformRule[] = [
  {
    id: 'm3.touch-target', platform: 'm3', title: 'Touch target ≥ 48×48dp',
    naReason: NA.notInteractive,
    guidelineUrl: M3 + 'foundations/designing/structure',
    applies: ctx => ctx.isInteractive && !!ctx.hitArea,
    check: ctx => {
      const a = ctx.hitArea!;
      const min = Math.min(a.width, a.height);
      const size = `${Math.round(a.width)}×${Math.round(a.height)}dp`;
      if (min >= 48) return { status: 'pass', suggestion: `Hit area ${size}` };
      return { status: min >= 24 ? 'warning' : 'fail', nodeId: a.nodeId, suggestion: `Hit area ${size} is below 48×48dp` };
    },
  },
  {
    id: 'm3.contrast', platform: 'm3', title: 'Text contrast ≥ 4.5:1 (3:1 large)',
    naReason: NA.noText,
    guidelineUrl: M3 + 'foundations/designing/color-contrast',
    applies: hasText,
    check: ctx => contrastResult(ctx.texts, 24, 18.66),
  },
  {
    id: 'm3.type-scale', platform: 'm3', title: 'Font sizes on M3 type scale',
    naReason: NA.noText,
    guidelineUrl: M3 + 'styles/typography/type-scale-tokens',
    applies: hasText,
    check: ctx => {
      const bad = ctx.texts.filter(t => !TYPE_SCALE.includes(Math.round(t.fontSize)));
      if (bad.length === 0) return { status: 'pass', suggestion: 'All sizes match the M3 type scale' };
      return offenders(bad, 'warning', 'text layers off the M3 type scale', t => `${round(t.fontSize)}sp`);
    },
  },
  {
    id: 'm3.min-text', platform: 'm3', title: 'Body ≥ 14sp, nothing < 11sp',
    naReason: NA.noText,
    guidelineUrl: M3 + 'styles/typography/applying-type',
    applies: hasText,
    check: ctx => {
      const tiny = ctx.texts.filter(t => t.fontSize < 11);
      if (tiny.length) return offenders(tiny, 'fail', 'text layers below 11sp', t => `${round(t.fontSize)}sp`);
      const largest = ctx.texts.reduce((m, t) => (t.fontSize > m.fontSize ? t : m));
      if (largest.fontSize < 14) return { status: 'warning', nodeId: largest.nodeId, suggestion: `Largest text is ${round(largest.fontSize)}sp; M3 body is 14–16sp` };
      return { status: 'pass', suggestion: 'Text sizes are readable' };
    },
  },
  {
    id: 'm3.font', platform: 'm3', title: 'Roboto or declared brand font',
    naReason: NA.noText,
    guidelineUrl: M3 + 'styles/typography/fonts',
    applies: hasText,
    check: ctx => {
      const brand = ctx.brandFonts.map(f => f.toLowerCase());
      const bad = ctx.texts.filter(t => !M3_FONT_RE.test(t.fontFamily) && !brand.includes(t.fontFamily.toLowerCase()));
      if (bad.length === 0) return { status: 'pass', suggestion: 'Fonts are Roboto or the file\'s brand font' };
      return offenders(bad, 'warning', 'text layers not using Roboto or a brand text style font', t => t.fontFamily);
    },
  },
  {
    id: 'm3.states', platform: 'm3', title: 'Hover, Focused, Pressed, Disabled states',
    naReason: NA.notInteractive,
    guidelineUrl: M3 + 'foundations/interaction/states',
    applies: ctx => ctx.isInteractive,
    check: ctx => {
      const want: Array<[string, string[]]> = [['Hover', ['hover', 'hovered']], ['Focused', ['focus', 'focused']], ['Pressed', ['pressed']], ['Disabled', ['disabled']]];
      const missing = want.filter(([, names]) => !ctx.states.some(s => names.includes(s))).map(([label]) => label);
      if (missing.length === 0) return { status: 'pass', suggestion: 'All M3 interaction states present' };
      return {
        status: missing.length >= 3 ? 'fail' : 'warning', nodeId: ctx.rootNodeId, suggestion: `Missing state: ${missing.join(', ')}`,
        missingStates: missing.map(m => (m === 'Focused' ? 'Focus' : m)),
      };
    },
  },
  {
    id: 'm3.dark-theme', platform: 'm3', title: 'Dark theme',
    guidelineUrl: M3 + 'styles/color/choosing-a-scheme',
    applies: () => true,
    check: ctx => ctx.hasDarkMode
      ? { status: 'pass', suggestion: 'Dark theme found' }
      : { status: 'warning', nodeId: ctx.rootNodeId, suggestion: 'No Dark variant or Dark variable mode found' },
  },
  {
    id: 'm3.spacing-grid', platform: 'm3', title: 'Spacing and sizes on 4dp grid',
    naReason: NA.noLayout,
    guidelineUrl: M3 + 'foundations/designing/structure',
    applies: ctx => ctx.layouts.length > 0,
    check: ctx => {
      const badLayouts = ctx.layouts.filter(l =>
        ![l.paddingLeft, l.paddingRight, l.paddingTop, l.paddingBottom, l.spaceBetween ? 0 : l.itemSpacing].every(onGrid));
      const badBoxes: BoxInfo[] = ctx.sizedBoxes.filter(b => (b.gridWidth !== false && !onGrid(b.width)) || (b.gridHeight !== false && !onGrid(b.height)));
      const bad = [
        ...badLayouts.map(l => ({ nodeId: l.nodeId, name: l.name, d: `padding ${l.paddingTop}/${l.paddingRight}/${l.paddingBottom}/${l.paddingLeft}, gap ${l.itemSpacing}` })),
        ...badBoxes.map(b => ({ nodeId: b.nodeId, name: b.name, d: `${round(b.width)}×${round(b.height)}` })),
      ];
      if (bad.length === 0) return { status: 'pass', suggestion: 'Spacing and sizes follow the 4dp grid' };
      return offenders(bad, 'warning', 'layers off the 4dp grid', x => x.d);
    },
  },
  {
    id: 'm3.icon-size', platform: 'm3', title: 'Icons 24dp',
    naReason: NA.noIcons,
    guidelineUrl: M3 + 'styles/icons/designing-icons',
    applies: ctx => ctx.icons.length > 0,
    check: ctx => {
      const compact = !!ctx.hitArea && ctx.hitArea.height <= 40;
      const bad = ctx.icons.filter(i => {
        const s = Math.round(Math.max(i.width, i.height));
        return !(s === 24 || (compact && (s === 18 || s === 20)));
      });
      if (bad.length === 0) return { status: 'pass', suggestion: 'Icons use M3 sizes' };
      return offenders(bad, 'warning', 'icons not 24dp', i => `${Math.round(i.width)}×${Math.round(i.height)}`);
    },
  },
  {
    id: 'm3.label-case', platform: 'm3', title: 'Labels in sentence case',
    naReason: NA.noText,
    guidelineUrl: M3 + 'foundations/content-design/style-guide/capitalization',
    applies: hasText,
    check: ctx => {
      const bad = ctx.texts.filter(t => isAllCaps(t) || (isShortLabel(t.characters) && !isSentenceCase(t.characters)));
      if (bad.length === 0) return { status: 'pass', suggestion: 'Labels use sentence case' };
      return offenders(bad, 'warning', 'labels not in sentence case', t => `"${t.characters.slice(0, 24)}"`);
    },
  },
  {
    id: 'm3.color-tokens', platform: 'm3', title: 'Colours use tokens',
    naReason: NA.noColours,
    guidelineUrl: M3 + 'styles/color/roles',
    applies: ctx => ctx.paints.length > 0,
    check: ctx => {
      const bad = ctx.paints.filter(p => !p.bound);
      if (bad.length === 0) return { status: 'pass', suggestion: 'All colours are tokenised' };
      return offenders(bad, 'warning', 'hard-coded colours', () => 'fill/stroke');
    },
  },
  {
    id: 'm3.shape-scale', platform: 'm3', title: 'Corner radius on shape scale',
    naReason: NA.noRadius,
    guidelineUrl: M3 + 'styles/shape/corner-radius-scale',
    applies: ctx => ctx.radii.length > 0,
    check: ctx => {
      const bad = ctx.radii.filter(r => !SHAPE_SCALE.includes(Math.round(r.radius)) && r.radius < r.height / 2);
      if (bad.length === 0) return { status: 'pass', suggestion: 'Corner radii follow the M3 shape scale' };
      return offenders(bad, 'warning', 'corners off the shape scale', r => `${round(r.radius)}dp`);
    },
  },
];
