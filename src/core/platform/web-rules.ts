import type { PlatformRule, BoxInfo } from './types';
import { isAllCaps, isSentenceCase, isShortLabel, offenders, round } from './text-utils';
import { NA, contrastResult } from './text-utils';

const WCAG = 'https://www.w3.org/WAI/WCAG22/Understanding/';
/** Ruby DS has no public site; rules point at the WCAG/W3C reference closest to the intent. */
const RUBY = 'https://www.w3.org/WAI/design-develop/';

// Ruby Foundations (brand) scales
const TYPE_SCALE = [12, 14, 16, 18, 20, 22, 24, 28, 32, 40, 56];
const SPACING = [0, 2, 4, 8, 12, 16, 20, 24, 32, 48, 64, 96];
const RADII = [0, 2, 4, 6, 8, 12, 16, 24, 32];
const SIZES = [16, 20, 24, 28, 32, 40, 44, 48, 56, 64];
const RUBY_FONT_RE = /^Fira Sans\b/i;

const ARIA_NOTE_RE = /aria-label|aria-labelledby|accessible name/i;
const LABEL_RE = /\blabel\b|\btitle\b/i;
const PLACEHOLDER_RE = /^(label|button|text|title|subtitle|link|value|placeholder|secondary[- ]label|lorem ipsum.*|x{3,}|default|enabled|hover(ed)?|pressed|focus(ed)?|disabled|active|selected)$/i;
const hasText = (ctx: { texts: unknown[] }) => ctx.texts.length > 0;
const onScale = (scale: number[]) => (n: number) => scale.includes(Math.round(n * 100) / 100);
const fixedControlHeight = (b: BoxInfo) => b.gridHeight !== false && b.height <= 64;

export const WEB_RULES: PlatformRule[] = [
  {
    id: 'web.target-size', platform: 'web', title: 'Target size ≥ 24×24px (44 preferred)',
    naReason: NA.notInteractive,
    guidelineUrl: WCAG + 'target-size-minimum.html',
    applies: ctx => ctx.isInteractive && !!ctx.hitArea,
    check: ctx => {
      const a = ctx.hitArea!;
      const min = Math.min(a.width, a.height);
      const size = `${Math.round(a.width)}×${Math.round(a.height)}px`;
      if (min >= 44) return { status: 'pass', suggestion: `Target ${size}` };
      if (min >= 24) return { status: 'warning', nodeId: a.nodeId, suggestion: `Target ${size} meets WCAG AA (24px) but not 44px (AAA)` };
      return { status: 'fail', nodeId: a.nodeId, suggestion: `Target ${size} is below 24×24px` };
    },
  },
  {
    id: 'web.contrast', platform: 'web', title: 'Text contrast ≥ 4.5:1 (3:1 large)',
    naReason: NA.noText,
    guidelineUrl: WCAG + 'contrast-minimum.html',
    applies: hasText,
    check: ctx => contrastResult(ctx.texts, 24, 18.66),
  },
  {
    id: 'web.min-text', platform: 'web', title: 'Body ≥ 16px, nothing < 12px',
    naReason: NA.noText,
    guidelineUrl: WCAG + 'resize-text.html',
    applies: hasText,
    check: ctx => {
      const tiny = ctx.texts.filter(t => t.fontSize < 12);
      if (tiny.length) return offenders(tiny, 'fail', 'text layers below 12px', t => `${round(t.fontSize)}px`);
      const largest = ctx.texts.reduce((m, t) => (t.fontSize > m.fontSize ? t : m));
      if (largest.fontSize < 16) return { status: 'warning', nodeId: largest.nodeId, suggestion: `Largest text is ${round(largest.fontSize)}px; web body text should be 16px` };
      return { status: 'pass', suggestion: 'Text sizes are readable' };
    },
  },
  {
    id: 'web.states', platform: 'web', title: 'Hover, Focus and Disabled states',
    naReason: NA.notInteractive,
    guidelineUrl: WCAG + 'focus-visible.html',
    applies: ctx => ctx.isInteractive,
    check: ctx => {
      const has = (names: string[]) => ctx.states.some(s => names.includes(s));
      const missing: string[] = [];
      if (!has(['hover', 'hovered'])) missing.push('Hover');
      const noFocus = !has(['focus', 'focused', 'focus-visible']);
      if (noFocus) missing.push('Focus');
      if (!has(['disabled'])) missing.push('Disabled');
      if (missing.length === 0) return { status: 'pass', suggestion: 'Hover, Focus and Disabled states present' };
      return {
        status: noFocus ? 'fail' : 'warning', nodeId: ctx.rootNodeId,
        suggestion: `Missing state: ${missing.join(', ')}${noFocus ? ' — a visible focus state is required (WCAG 2.4.7)' : ''}`,
        missingStates: missing,
      };
    },
  },
  {
    id: 'web.dark-mode', platform: 'web', title: 'Dark mode',
    guidelineUrl: 'https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-color-scheme',
    applies: () => true,
    check: ctx => ctx.hasDarkMode
      ? { status: 'pass', suggestion: 'Dark mode found' }
      : { status: 'warning', nodeId: ctx.rootNodeId, suggestion: 'No Dark variant or Dark variable mode found' },
  },
  {
    id: 'web.font', platform: 'web', title: 'Ruby font (Fira Sans)',
    naReason: NA.noText,
    guidelineUrl: RUBY + 'principles-and-practices/',
    applies: hasText,
    check: ctx => {
      const bad = ctx.texts.filter(t => !RUBY_FONT_RE.test(t.fontFamily));
      if (bad.length === 0) return { status: 'pass', suggestion: 'All text uses Fira Sans' };
      return offenders(bad, 'warning', 'text layers not using Fira Sans', t => t.fontFamily);
    },
  },
  {
    id: 'web.type-scale', platform: 'web', title: 'Font sizes on Ruby type scale',
    naReason: NA.noText,
    guidelineUrl: RUBY + 'principles-and-practices/',
    applies: hasText,
    check: ctx => {
      const bad = ctx.texts.filter(t => !TYPE_SCALE.includes(Math.round(t.fontSize)));
      if (bad.length === 0) return { status: 'pass', suggestion: 'All sizes match the Ruby type scale' };
      return offenders(bad, 'warning', 'text layers off the Ruby type scale', t => `${round(t.fontSize)}px`);
    },
  },
  {
    id: 'web.spacing', platform: 'web', title: 'Spacing on Ruby spacing scale',
    naReason: NA.noLayout,
    guidelineUrl: RUBY + 'principles-and-practices/',
    applies: ctx => ctx.layouts.length > 0,
    check: ctx => {
      const ok = onScale(SPACING);
      const bad = ctx.layouts.filter(l =>
        ![l.paddingLeft, l.paddingRight, l.paddingTop, l.paddingBottom, ...(l.spaceBetween ? [] : [l.itemSpacing])].every(ok));
      if (bad.length === 0) return { status: 'pass', suggestion: 'Padding and gaps use Ruby spacing tokens' };
      return offenders(bad, 'warning', 'layers off the Ruby spacing scale',
        l => `padding ${l.paddingTop}/${l.paddingRight}/${l.paddingBottom}/${l.paddingLeft}, gap ${l.itemSpacing}`);
    },
  },
  {
    id: 'web.radius', platform: 'web', title: 'Corner radius on Ruby scale',
    naReason: NA.noRadius,
    guidelineUrl: RUBY + 'principles-and-practices/',
    applies: ctx => ctx.radii.length > 0,
    check: ctx => {
      const bad = ctx.radii.filter(r => !RADII.includes(Math.round(r.radius)) && r.radius < r.height / 2);
      if (bad.length === 0) return { status: 'pass', suggestion: 'Corner radii use Ruby border-radius tokens' };
      return offenders(bad, 'warning', 'corners off the Ruby radius scale', r => `${round(r.radius)}px`);
    },
  },
  {
    id: 'web.size', platform: 'web', title: 'Icon and control sizes on Ruby size scale',
    naReason: 'No icons or fixed-height controls',
    guidelineUrl: RUBY + 'principles-and-practices/',
    applies: ctx => ctx.icons.length > 0 || ctx.sizedBoxes.some(fixedControlHeight),
    check: ctx => {
      const ok = onScale(SIZES);
      const bad = [
        ...ctx.icons.filter(i => !ok(Math.round(Math.max(i.width, i.height))))
          .map(i => ({ nodeId: i.nodeId, name: i.name, d: `icon ${Math.round(i.width)}×${Math.round(i.height)}` })),
        ...ctx.sizedBoxes.filter(b => fixedControlHeight(b) && !ok(Math.round(b.height)))
          .map(b => ({ nodeId: b.nodeId, name: b.name, d: `height ${round(b.height)}` })),
      ];
      if (bad.length === 0) return { status: 'pass', suggestion: 'Icons and control heights use Ruby size tokens' };
      return offenders(bad, 'warning', 'sizes off the Ruby size scale', x => x.d);
    },
  },
  {
    id: 'web.color-tokens', platform: 'web', title: 'Colours use Ruby tokens',
    naReason: NA.noColours,
    guidelineUrl: RUBY + 'principles-and-practices/',
    applies: ctx => ctx.paints.length > 0,
    check: ctx => {
      const bad = ctx.paints.filter(p => !p.bound);
      if (bad.length === 0) return { status: 'pass', suggestion: 'All colours are tokenised' };
      return offenders(bad, 'warning', 'hard-coded colours', () => 'fill/stroke');
    },
  },
  {
    id: 'web.label-case', platform: 'web', title: 'Labels in sentence case',
    naReason: NA.noText,
    guidelineUrl: RUBY + 'principles-and-practices/',
    applies: hasText,
    check: ctx => {
      const bad = ctx.texts.filter(t => isAllCaps(t) || (isShortLabel(t.characters) && !isSentenceCase(t.characters)));
      if (bad.length === 0) return { status: 'pass', suggestion: 'Labels use sentence case' };
      return offenders(bad, 'warning', 'labels not in sentence case', t => `"${t.characters.slice(0, 24)}"`);
    },
  },
  {
    id: 'web.aria-name', platform: 'web', title: 'Accessible name (aria-label / label) available',
    naReason: NA.notInteractive,
    guidelineUrl: WCAG + 'name-role-value.html',
    applies: ctx => ctx.isInteractive,
    check: ctx => {
      if (ARIA_NOTE_RE.test(ctx.ariaNotes ?? '')) return { status: 'pass', suggestion: 'Accessible name is documented in the description or an annotation' };
      if (ctx.rootKind === 'text-field' || ctx.rootKind === 'select') {
        const label = ctx.texts.find(t => LABEL_RE.test(t.name));
        if (!label) return { status: 'warning', nodeId: ctx.rootNodeId, suggestion: 'No visible label layer — fields need a <label> (placeholder is not a label). Add a "Label" text layer or document aria-labelledby' };
        return { status: 'pass', suggestion: `Label "${label.characters.trim() || label.name}" can be the <label>` };
      }
      if (!ctx.texts.some(t => t.characters.trim())) {
        return { status: 'warning', nodeId: ctx.rootNodeId, suggestion: 'Icon-only control — document its aria-label in the component description or a Dev Mode annotation (e.g. aria-label="Close")' };
      }
      return { status: 'pass', suggestion: 'Visible text can be the accessible name' };
    },
  },
  {
    id: 'web.real-content', platform: 'web', title: 'Real copy, not placeholders',
    naReason: NA.noText,
    guidelineUrl: RUBY + 'principles-and-practices/',
    applies: hasText,
    check: ctx => {
      const fake = ctx.texts.filter(t => PLACEHOLDER_RE.test(t.characters.trim()));
      if (!fake.length) return { status: 'pass', suggestion: 'Text uses real copy' };
      const names = [...new Set(fake.map(t => `'${t.characters.trim().slice(0, 24)}'`))].slice(0, 3).join(', ');
      return { status: 'warning', nodeId: fake[0].nodeId, suggestion: `${fake.length} text layer${fake.length !== 1 ? 's use' : ' uses'} placeholder copy (${names}). Use real words such as "Save profile" so examples read like the product` };
    },
  },
];
