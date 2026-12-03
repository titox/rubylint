# Platform Guideline Checks: Apple HIG + Material 3

Date: 2026-11-20
Status: Draft, awaiting approval

## Intent

RubyLint users need to check whether a Figma component is ready for **both iOS and Android**, and to **review components other people built**. Add two guideline reviews to the existing Analyze run:

- **🍎 Apple Human Interface Guidelines (HIG)**
- **🤖 Material 3 (M3)**

Both run on every analysis and appear side by side. The output is a review report, not a gate.

## Goals

- At least 10 measurable rules per guideline that run locally with no API key. This design has 12 each.
- 3–4 AI judgement rules per guideline when an API key is set, clearly labelled as AI opinion.
- Each guideline gets its own score.
- Results can be shared: each finding names the offending layer (click to select), and the existing exports include the platform results.

## Non-goals

- Automatic fixes for platform findings. Report only.
- Choosing one platform per component, or auto-detecting the platform. Both always run.
- Rules users can edit (that was approach C). The rule table is shaped so it could be moved to JSON later.
- Guidelines other than HIG and M3.

## Anti-goals (failure even if it "works")

- Non-deterministic scores. AI rules must **never** change the score, so the same component always gets the same number. This matters when reviewing someone else's work.
- Flagging rules that don't apply, e.g. a "type scale" failure on a component with no text, or a touch-target failure on a non-interactive card. These must be marked N/A and left out of the score.
- An extra API call. AI rules are added to the prompt RubyLint already sends.

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | Add the checks to the existing Analyze run: a rules module, extra fields in the existing AI prompt, two new UI sections | One click and no extra cost; only runs as part of a full analysis |
| B | Separate "Platform review" button with its own AI call | Can run on its own, but costs two calls and needs a new screen |
| C | Rules engine driven by JSON rule files | Extensible, but about twice the work; A's rule table can grow into this later |

The user picked A.

## Design

### Data model (`src/types.ts`)

```ts
export type PlatformId = 'hig' | 'm3';

export interface PlatformCheck extends AuditCheck {   // status: pass | warning | fail
  ruleId: string;            // e.g. 'hig.touch-target'
  status: 'pass' | 'fail' | 'warning' | 'na';
  source: 'local' | 'ai';
  nodeId?: string;           // offending layer, for click-to-select
  guidelineUrl?: string;     // link to the relevant HIG / M3 page
}

export interface PlatformReport {
  platform: PlatformId;
  score: { passed: number; total: number }; // local, non-N/A rules only
  checks: PlatformCheck[];
}

// DetailedAuditResults gains:
platformGuidelines?: { hig: PlatformReport; m3: PlatformReport };
```

Score rule: pass = 1, warning = 0.5, fail = 0. N/A and AI rules are excluded. The UI shows the result as a percentage and as "x / total".

### Rules module (`src/core/platform-guidelines.ts`, new)

Rules are declared as a table: `{ id, platform, title, guidelineUrl, applies(ctx), check(ctx) }`. `applies` returning false produces `na`. One shared context object is built once per node: text nodes with font family, size and case; interactive flag; states; colour fills with bound-variable info; auto-layout paddings and gaps; corner radii; icon-like nodes; the variable modes in use.

Reuse the existing helpers in `component-analyzer.ts`: `isInteractiveComponent`, `getLuminance`/`getContrastRatio`/`findBackgroundColor`, and the state list from `extractActualComponentStates`. Export them instead of duplicating them.

**Local rules: Apple HIG**

| id | Rule | Pass / warn / fail | Applies when |
|---|---|---|---|
| hig.touch-target | Hit area ≥ 44×44pt (smallest variant) | ≥44 pass, 24–43 warn, <24 fail | interactive |
| hig.contrast | Text contrast ≥ 4.5:1, large text (≥18pt, or ≥14pt bold) ≥ 3:1 | below threshold = fail | has text |
| hig.type-scale | Font sizes in Dynamic Type set {34,28,22,20,17,16,15,13,12,11} | any off-scale = warn | has text |
| hig.min-text | Body text ≥ 17pt; nothing < 11pt | <11 fail; largest text <17 warn | has text |
| hig.font | Family is SF Pro / SF Pro Text / SF Pro Display / SF Compact / New York | other = warn | has text |
| hig.states | Has Pressed (or Highlighted) and Disabled | missing one = warn, both = fail | interactive |
| hig.dark-mode | Dark appearance exists (variant named dark or a bound variable collection with a Dark mode) | absent = warn | always |
| hig.margins | Auto-layout horizontal padding of the root container ≥ 16pt | <16 warn | root is a full-width container (width ≥ 320) |
| hig.icon-size | Icon-like nodes 17–28pt | outside = warn | has icons |
| hig.label-case | No ALL-CAPS labels (text or textCase UPPER) | caps = warn | has text |
| hig.color-tokens | Fills/strokes use variables or styles | any hard-coded = warn | always |
| hig.control-height | Buttons ≥ 44pt tall; nav bar 44pt; tab bar 49pt (by name keyword) | off = warn | name matches button/nav/tab bar |

**Local rules: Material 3**

| id | Rule | Pass / warn / fail | Applies when |
|---|---|---|---|
| m3.touch-target | Hit area ≥ 48×48dp | ≥48 pass, 24–47 warn, <24 fail | interactive |
| m3.contrast | Same as hig.contrast | same | has text |
| m3.type-scale | Sizes in M3 scale {57,45,36,32,28,24,22,16,14,12,11} | off-scale = warn | has text |
| m3.min-text | Body ≥ 14sp; nothing < 11sp | <11 fail; largest <14 warn | has text |
| m3.font | Roboto / Roboto Flex / Google Sans, or the font used by the file's text styles (treated as the brand font) | other = warn | has text |
| m3.states | Has Hover, Focused, Pressed, Disabled | 1–2 missing warn, 3+ fail | interactive |
| m3.dark-theme | Dark theme exists (same detection as HIG) | absent = warn | always |
| m3.spacing-grid | Paddings, gaps, sizes on a 4dp grid | any off-grid = warn | has auto-layout |
| m3.icon-size | Icon-like nodes are 24dp (20 and 18 allowed inside small components) | other = warn | has icons |
| m3.label-case | Labels in sentence case (not ALL CAPS, not Title Case for multi-word) | off = warn | has text |
| m3.color-tokens | Fills use variables, ideally named by M3 roles (primary, on-primary, surface…) | hard-coded = warn; variables without role names = pass with note | always |
| m3.shape-scale | Corner radii in {0,4,8,12,16,28} or fully rounded (radius ≥ height/2) | off-scale = warn | has radius |

Each failing or warning check sets `nodeId` to the first offending layer and lists the count in `suggestion` (e.g. "3 text layers off-scale: 'Label' 18pt, …").

**AI rules** (added to the existing prompt in `src/api/claude.ts`, returned as `platformGuidelines.ai.hig[]` / `.m3[]` with `{ ruleId, status, suggestion }`):

- HIG: `hig.ai.hierarchy` (clear visual hierarchy), `hig.ai.native-patterns` (uses iOS idioms, avoids Android ones such as FAB or ripple), `hig.ai.deference` (content-first, minimal chrome), `hig.ai.control-choice` (right control, e.g. switch vs checkbox).
- M3: `m3.ai.emphasis` (button emphasis hierarchy: filled/tonal/outlined/text), `m3.ai.color-roles` (primary/secondary/tertiary/surface used for the right job), `m3.ai.native-patterns` (avoids iOS idioms), `m3.ai.hierarchy`.

The prompt passes the local results so the AI doesn't repeat them. Responses go through the existing JSON extraction and filtering. Invalid or missing AI output means no AI rows are shown; it never causes an error. Without a key, the AI rows are hidden, which matches how `aiEnabled` already works.

### Wiring

- `processAnalysisResult` → after `runAccessibilityChecks`, call `runPlatformGuidelines(node, actualStates)` and merge in the AI rows from `filteredData`.
- Cache: results are part of `EnhancedAnalysisResult`, so the existing component-hash cache covers them.

### UI (`ui-enhanced.html`)

Two collapsible cards below the existing Accessibility section, side by side when the panel is ≥ 560px wide, stacked otherwise:

```
┌ 🍎 Apple HIG ── 9/12 (79%) ┐ ┌ 🤖 Material 3 ── 7/12 (63%) ┐
│ ✅ Touch target 48×48pt    │ │ ✅ Touch target 48×48dp      │
│ ⚠️ Type scale  'Label' 18pt→│ │ ⚠️ Spacing grid  pad 10dp →  │
│ ❌ States: no Pressed       │ │ ❌ States: Hover, Focused     │
│ ─ N/A (2) ▸                 │ │ ─ N/A (1) ▸                   │
│ ─ AI opinion ✨ ▸           │ │ ─ AI opinion ✨ ▸             │
└─────────────────────────────┘ └──────────────────────────────┘
```

- Fail rows come first, then warnings, then passes. N/A rows are collapsed.
- The "→" on a row selects and zooms to `nodeId` (same message the detached-instance list uses).
- Each row has a small "guideline" link that opens `guidelineUrl`.
- The AI section is labelled "AI opinion: not scored".

### Export

The Markdown export gets two sections, "Apple HIG review" and "Material 3 review": the score, a table of non-pass rules, then the AI opinion items. The JSON export includes `platformGuidelines` unchanged.

## Constraints

- Figma plugin sandbox, ES2017 target, built with esbuild. No new runtime dependencies.
- Local checks must finish in under ~200 ms on a 50-variant component set. Walk the tree once to build the context.
- Must not change existing scores or the existing sections.

## Left to the builder

- Exact heuristics for "icon-like" nodes (suggested: VECTOR, INSTANCE or BOOLEAN_OPERATION, ≤ 32px square, or names containing `icon`).
- The `guidelineUrl` for each rule (developer.apple.com/design/human-interface-guidelines/…, m3.material.io/…).
- How to detect large text for the contrast rule from font weight style names.
- Test approach: the project has no test runner. Add pure-function unit tests with a minimal runner (e.g. `node --test` on the compiled rule functions using fake node objects), and do a manual check in Figma on 3 sample components (button, card, nav bar).
