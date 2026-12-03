# Platform Guideline Checks (Apple HIG + Material 3) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every RubyLint analysis also produces an Apple HIG report and a Material 3 report: 12 local scored rules each, plus 4 unscored AI-opinion rules each when an API key is set.

**Architecture:** A new `src/core/platform/` module. The Figma node is turned into a plain-data `PlatformContext` once. Two rule tables (pure functions over that context) are evaluated by a small engine into `PlatformReport`s. AI rules ride on the existing AI prompt and are merged in, unscored. The reports are attached to `DetailedAuditResults.platformGuidelines` and rendered as two cards in `ui-enhanced.html`, plus a Markdown export section.

**Tech Stack:** TypeScript, Figma Plugin API, esbuild, `node --test` (Node 26) for unit tests.

**Spec:** `docs/superpowers/specs/2026-11-20-platform-guidelines-design.md`

## Global Constraints

- No new runtime dependencies. The plugin bundle target stays ES2017 (`npm run bundle`).
- AI rules never affect the score. N/A rules are excluded from score and total.
- Score: pass = 1, warning = 0.5, fail = 0, over local non-N/A rules.
- Existing audit sections and the existing overall score (`updateAuditView` in `ui-enhanced.html`) must not change.
- No extra AI call: AI rules are appended to the two existing prompts (`createEnhancedMetadataPrompt` in `src/api/claude.ts:9`, `createFigmaDataExtractionPrompt` in `src/core/component-analyzer.ts:1577`).
- Without an API key, AI rows are hidden (`aiEnabled === false`).
- Local checks should finish in under ~200 ms on a 50-variant set: walk the node tree once.
- Thresholds are exactly as in the spec's two rule tables. Copy them verbatim.

## Review Focus

1. **Component sets with many variants:** touch target is measured on the smallest variant (as `runAccessibilityChecks` does), and `nodeId` points at the offending variant or layer, not at the set. Test in Task 4.
2. **Text with mixed fonts or sizes** (`fontName`/`fontSize === figma.mixed`): no crash. Each styled segment is checked via `getStyledTextSegments`. Test in Task 4.
3. **Malformed AI output** (missing block, unknown `ruleId`, bad `status`, non-array): those rows are dropped silently and the local report is unaffected. Test in Task 5.
4. **Component with nothing applicable** (no text, no icons, not interactive, no auto-layout): rules are N/A, the score shows `0/0` as "—", never NaN%. Tests in Task 1 (engine) and Task 6 (UI formatter).
5. **Hidden layers** (`visible === false`) are excluded from every rule. Test in Task 4.

---

## File Structure

| File | Responsibility |
|---|---|
| `src/core/platform/types.ts` (create) | `PlatformContext`, rule and report types |
| `src/core/platform/engine.ts` (create) | `evaluatePlatform`, `scoreChecks`, `sortChecks` |
| `src/core/platform/hig-rules.ts` (create) | 12 HIG rules |
| `src/core/platform/m3-rules.ts` (create) | 12 M3 rules |
| `src/core/platform/text-utils.ts` (create) | shared helpers: `isAllCaps`, `isSentenceCase`, `isLargeText` |
| `src/core/platform/context.ts` (create) | `buildPlatformContext(node, states, deps)`: the only Figma-touching code |
| `src/core/platform/ai.ts` (create) | prompt section and AI parser |
| `src/core/platform/index.ts` (create) | `runPlatformGuidelines` |
| `src/types.ts` (modify) | export platform types on `DetailedAuditResults` |
| `src/core/component-analyzer.ts` (modify) | export reused helpers, call `runPlatformGuidelines`, append prompt section |
| `src/api/claude.ts` (modify) | append prompt section |
| `ui-enhanced.html` (modify) | cards, select-node links, Markdown export |
| `tests/platform/*.test.ts` (create) | unit tests |
| `package.json` (modify) | `test` script |

---

### Task 1: Types, test runner, scoring engine

**Files:**
- Create: `src/core/platform/types.ts`, `src/core/platform/engine.ts`, `tests/platform/engine.test.ts`
- Modify: `package.json` (`scripts.test`), `.gitignore` (add `.test-build/`), `src/types.ts:271-280`

**Interfaces:**
- Produces (in `types.ts`):
```ts
export type PlatformId = 'hig' | 'm3';
export type PlatformStatus = 'pass' | 'warning' | 'fail' | 'na';
export interface TextInfo { nodeId: string; name: string; fontFamily: string; fontStyle: string; fontSize: number; characters: string; textCase: 'ORIGINAL'|'UPPER'|'LOWER'|'TITLE'|'SMALL_CAPS'|'SMALL_CAPS_FORCED'; contrast: number | null; }
export interface BoxInfo { nodeId: string; name: string; width: number; height: number; }
export interface PaintInfo { nodeId: string; name: string; bound: boolean; }           // solid fill/stroke; bound = variable or style
export interface LayoutInfo { nodeId: string; name: string; width: number; paddingLeft: number; paddingRight: number; paddingTop: number; paddingBottom: number; itemSpacing: number; isRoot: boolean; }
export interface RadiusInfo { nodeId: string; name: string; radius: number; height: number; }
export interface PlatformContext {
  rootName: string; rootNodeId: string; isInteractive: boolean; states: string[]; // lowercased
  hitArea: BoxInfo | null;            // smallest variant / root
  texts: TextInfo[]; icons: BoxInfo[]; paints: PaintInfo[]; layouts: LayoutInfo[]; radii: RadiusInfo[];
  sizedBoxes: BoxInfo[];              // every visible frame/component/instance: for the 4dp grid
  hasDarkMode: boolean; brandFonts: string[];   // families used by local text styles
}
export interface RuleResult { status: PlatformStatus; suggestion: string; nodeId?: string; }
export interface PlatformRule { id: string; platform: PlatformId; title: string; guidelineUrl: string; applies(ctx: PlatformContext): boolean; check(ctx: PlatformContext): RuleResult; }
export interface PlatformCheck { check: string; ruleId: string; status: PlatformStatus; suggestion: string; source: 'local' | 'ai'; nodeId?: string; guidelineUrl?: string; }
export interface PlatformReport { platform: PlatformId; score: { passed: number; total: number }; checks: PlatformCheck[]; }
export interface PlatformGuidelinesResult { hig: PlatformReport; m3: PlatformReport; }
```
- Produces (in `engine.ts`): `evaluatePlatform(platform: PlatformId, rules: PlatformRule[], ctx: PlatformContext): PlatformReport`, `scoreChecks(checks: PlatformCheck[]): {passed:number,total:number}`, `sortChecks(checks: PlatformCheck[]): PlatformCheck[]` (order fail → warning → pass → na; AI rows after local rows).
- `src/types.ts`: `DetailedAuditResults` gains `platformGuidelines?: PlatformGuidelinesResult` (re-export the types from `./core/platform/types`).

- [ ] **Step 1: Add the test script.** `"test": "esbuild tests/**/*.test.ts --bundle --platform=node --format=esm --outdir=.test-build --out-extension:.js=.mjs && node --test .test-build"`. Add `.test-build/` to `.gitignore`.
- [ ] **Step 2: Write the failing tests** in `tests/platform/engine.test.ts`:
  - `scoreChecks counts pass=1 warning=0.5 fail=0`: [pass, warning, fail] → `{passed:1.5,total:3}`
  - `scoreChecks excludes na and ai`: [pass(local), na(local), fail(ai)] → `{passed:1,total:1}`
  - `scoreChecks of empty → {passed:0,total:0}`
  - `evaluatePlatform marks na when applies() is false and does not call check()` (check throws if called)
  - `evaluatePlatform copies title→check, id→ruleId, guidelineUrl, source 'local'`
  - `sortChecks orders fail, warning, pass, na`
  - `evaluatePlatform turns a throwing check() into status 'warning' with suggestion starting "Rule could not be evaluated"` (one bad rule must not break the report)
- [ ] **Step 3: Run** `npm test`. Expected: FAIL (module not found).
- [ ] **Step 4: Implement** `types.ts` and `engine.ts` as specified; update `src/types.ts`.
- [ ] **Step 5: Run** `npm test && npm run lint`. Expected: all pass, no type errors.
- [ ] **Step 6: Commit** `feat(platform): types and scoring engine`.

### Task 2: Apple HIG rules

**Files:**
- Create: `src/core/platform/text-utils.ts`, `src/core/platform/hig-rules.ts`, `tests/platform/hig-rules.test.ts`, `tests/platform/fixtures.ts`

**Interfaces:**
- Consumes: Task 1 types.
- Produces: `export const HIG_RULES: PlatformRule[]` (exactly 12, ids from the spec: `hig.touch-target, hig.contrast, hig.type-scale, hig.min-text, hig.font, hig.states, hig.dark-mode, hig.margins, hig.icon-size, hig.label-case, hig.color-tokens, hig.control-height`). `text-utils.ts`: `isAllCaps(t: TextInfo): boolean` (textCase UPPER, or letters present and none lowercase), `isSentenceCase(s: string): boolean`, `isLargeText(t: TextInfo, minRegular: number, minBold: number): boolean` (bold = fontStyle matches /bold|black|heavy|semibold/i). `fixtures.ts`: `makeCtx(overrides: Partial<PlatformContext>): PlatformContext` (empty, non-interactive defaults) and `text(o: Partial<TextInfo>): TextInfo`.

Thresholds (verbatim from the spec):
- touch-target: min(w,h) ≥44 pass, 24–43 warning, <24 fail; applies when `isInteractive && hitArea`.
- contrast: ≥4.5, or ≥3 when `isLargeText(t, 18, 14)`; any below = fail; `contrast === null` is skipped; applies when texts exist.
- type-scale: {34,28,22,20,17,16,15,13,12,11}; off-scale = warning (round the size first).
- min-text: any <11 fail; else max size <17 warning.
- font: /^(SF Pro|SF Pro Text|SF Pro Display|SF Compact|New York)/; else warning.
- states: needs one of {pressed, highlighted} and {disabled}; one group missing = warning, both = fail; applies when interactive.
- dark-mode: `!hasDarkMode` = warning; always applies.
- margins: root layout (isRoot, width ≥320) with paddingLeft or paddingRight <16 = warning; applies only to such a root.
- icon-size: any icon with max(w,h) outside 17–28 = warning.
- label-case: any `isAllCaps` = warning.
- color-tokens: any `!bound` paint = warning; suggestion gives the count.
- control-height: rootName /button|btn/ → hitArea height ≥44; /nav ?bar/ → 44; /tab ?bar/ → 49 (±1). Off = warning. Applies only when the name matches.

Every warning or fail sets `nodeId` to the first offender, and the suggestion names it plus the count, e.g. `3 text layers off the Dynamic Type scale: 'Label' 18pt, …`. `guidelineUrl` values point under `https://developer.apple.com/design/human-interface-guidelines/` (accessibility, typography, layout, color, dark-mode, sf-symbols, buttons).

- [ ] **Step 1: Write the failing tests:** for each of the 12 rules, at least one pass case, one non-pass case (the exact boundary from the thresholds above, e.g. 43×43 → warning, 23×44 → fail, 44×44 → pass) and one N/A case where `applies` can be false. Plus `HIG_RULES has 12 unique ids matching the spec list`. Assert `nodeId` equals the offender's id on a non-pass case.
- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement** `text-utils.ts` and `hig-rules.ts`.
- [ ] **Step 4: Run** `npm test && npm run lint`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(platform): Apple HIG rules`.

### Task 3: Material 3 rules

**Files:**
- Create: `src/core/platform/m3-rules.ts`, `tests/platform/m3-rules.test.ts`

**Interfaces:**
- Consumes: Task 1 types, Task 2 `text-utils.ts` and `fixtures.ts`.
- Produces: `export const M3_RULES: PlatformRule[]` (12 ids: `m3.touch-target, m3.contrast, m3.type-scale, m3.min-text, m3.font, m3.states, m3.dark-theme, m3.spacing-grid, m3.icon-size, m3.label-case, m3.color-tokens, m3.shape-scale`).

Thresholds:
- touch-target: ≥48 pass, 24–47 warning, <24 fail.
- contrast: same as HIG but large = `isLargeText(t, 24, 18.66)` (M3 uses 24sp / 18.66sp bold), thresholds 4.5 / 3.
- type-scale: {57,45,36,32,28,24,22,16,14,12,11}.
- min-text: any <11 fail; max <14 warning.
- font: /^(Roboto|Roboto Flex|Google Sans)/ or family in `brandFonts` → pass; else warning.
- states: {hover}, {focused|focus}, {pressed}, {disabled}; 1–2 missing = warning, 3+ = fail.
- dark-theme: same as hig.dark-mode.
- spacing-grid: every padding/itemSpacing in `layouts`, and width/height in `sizedBoxes`, divisible by 4 (after rounding to 0.01); any off = warning. Applies when layouts exist.
- icon-size: 24 pass; 18 or 20 allowed when the hitArea height ≤ 40; else warning.
- label-case: any `isAllCaps` or (word count ≥2 and not `isSentenceCase`) = warning.
- color-tokens: any unbound = warning; all bound = pass (no role-name check: names aren't in context, so the "role names" note from the spec is left out — YAGNI).
- shape-scale: radius in {0,4,8,12,16,28} or radius ≥ height/2 → pass; else warning. Applies when radii exist.

`guidelineUrl` values point under `https://m3.material.io/` (foundations/designing/structure, styles/typography, styles/color, styles/shape, foundations/interaction/states, styles/icons).

- [ ] **Step 1: Write the failing tests** to the same pattern as Task 2 (boundaries: 47 → warning, 48 → pass; radius 6 → warning; radius 20 on height 40 → pass because it's fully rounded; padding 10 → warning; brand font 'Inter' in `brandFonts` → pass). Plus `M3_RULES has 12 unique ids`.
- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement** `m3-rules.ts`.
- [ ] **Step 4: Run** `npm test && npm run lint`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(platform): Material 3 rules`.

### Task 4: Context builder and wiring into the audit

**Files:**
- Create: `src/core/platform/context.ts`, `src/core/platform/index.ts`, `tests/platform/context.test.ts`
- Modify: `src/core/component-analyzer.ts` (export `isInteractiveComponent`, `getLuminance`, `getContrastRatio`, `findBackgroundColor` from around 2232–2290; in `createAuditResults` around 2201, add `platformGuidelines` to the returned object)

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces:
```ts
export interface ContextDeps { isInteractive(node: SceneNode, states: string[]): boolean; contrastFor(text: TextNode, fill: RGB): number | null; hasDarkMode(node: SceneNode): Promise<boolean>; brandFonts(): Promise<string[]>; }
export async function buildPlatformContext(node: SceneNode, states: string[], deps: ContextDeps): Promise<PlatformContext>;
export async function runPlatformGuidelines(node: SceneNode, states: string[], deps?: ContextDeps): Promise<PlatformGuidelinesResult>; // deps defaults to the real Figma-backed implementation
```

Builder rules:
- Single recursive walk; skip `visible === false` subtrees.
- `hitArea`: for a COMPONENT_SET, the variant with the smallest min(w,h); otherwise the root.
- Text nodes: `getStyledTextSegments(['fontName','fontSize','textCase'])`, one `TextInfo` per segment (same nodeId).
- Icons: VECTOR / BOOLEAN_OPERATION / INSTANCE whose name matches /icon/i or with w,h ≤ 32 and |w−h| ≤ 2.
- Paints: SOLID fills and strokes. `bound` = `boundVariables.fills/strokes` present, or `fillStyleId`/`strokeStyleId` is a non-empty string.
- Layouts: nodes with `layoutMode !== 'NONE'`; `isRoot` = the root node itself, or the variant for a component set.
- Radii: numeric `cornerRadius > 0`; when it's mixed, use `topLeftRadius`.
- Real `hasDarkMode`: a variant property value matches /dark/i, or any bound variable's collection has a mode named /dark/i (via `figma.variables.getVariableByIdAsync` → `getVariableCollectionByIdAsync`). `brandFonts`: families from `figma.getLocalTextStylesAsync()`.

- [ ] **Step 1: Write the failing tests** using plain objects shaped like Figma nodes and a stub `ContextDeps`:
  - `skips hidden subtrees`: a hidden TEXT inside a hidden FRAME → `texts.length === 0`.
  - `component set hitArea is smallest variant`: variants 48×48 and 32×32 → `hitArea.nodeId` is the 32×32 one.
  - `mixed text segments produce one TextInfo each`: a stub returning two segments (12pt, 17pt) → two entries.
  - `paint bound via style id counts as bound`.
  - `walks a 50-variant set with 20 children each in < 200 ms`.
- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement** `context.ts` and `index.ts`; export the helpers; call `runPlatformGuidelines(node, actualStates)` in `createAuditResults`. Wrap the call in try/catch: on error, log via `debugLog` and leave `platformGuidelines` undefined, so the rest of the audit still renders.
- [ ] **Step 4: Run** `npm test && npm run lint && npm run build`. Expected: PASS, and the build succeeds.
- [ ] **Step 5: Commit** `feat(platform): build context from Figma and attach reports to audit`.

### Task 5: AI opinion rules

**Files:**
- Create: `src/core/platform/ai.ts`, `tests/platform/ai.test.ts`
- Modify: `src/api/claude.ts:9` (`createEnhancedMetadataPrompt` appends the section), `src/core/component-analyzer.ts:1577` (`createFigmaDataExtractionPrompt` appends the section), `src/core/component-analyzer.ts` `createAuditResults` (merge AI rows from `_filteredData`, only when `aiEnabled`)

**Interfaces:**
- Produces:
```ts
export const AI_RULES: Record<PlatformId, Array<{ ruleId: string; title: string }>>;
// hig: hig.ai.hierarchy "Clear visual hierarchy", hig.ai.native-patterns "Uses iOS patterns", hig.ai.deference "Content-first, minimal chrome", hig.ai.control-choice "Right control for the job"
// m3:  m3.ai.emphasis "Button emphasis hierarchy", m3.ai.color-roles "Colour roles used correctly", m3.ai.native-patterns "Uses Android/M3 patterns", m3.ai.hierarchy "Clear visual hierarchy"
export function platformPromptSection(): string;   // asks for JSON key "platformGuidelines": { "hig": [{ruleId,status,suggestion}], "m3": [...] }, statuses pass|warning|fail only, one entry per listed ruleId, design-level only.
// Deviation from spec: the prompt is built before local checks run (component-analyzer.ts:1498), so instead of passing local results it tells the model NOT to judge sizes, contrast, fonts, spacing, radii or states (those are measured locally).
export function parsePlatformAI(raw: unknown): Record<PlatformId, PlatformCheck[]>; // source 'ai'
export function mergeAI(report: PlatformReport, ai: PlatformCheck[]): PlatformReport; // appends, re-sorts, score unchanged
```
- `createAuditResults` signature gains `aiEnabled: boolean` (passed from `processAnalysisResult`, which already has it).

- [ ] **Step 1: Write the failing tests:**
  - `parsePlatformAI drops unknown ruleIds, invalid statuses, non-arrays` → only valid rows remain.
  - `parsePlatformAI(undefined) → {hig:[],m3:[]}`.
  - `parsePlatformAI maps ruleId to its title in check`.
  - `mergeAI leaves score unchanged`.
  - `platformPromptSection lists all 8 ruleIds`.
- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement**, append the section in both prompts, and merge in `createAuditResults` only when `aiEnabled`.
- [ ] **Step 4: Run** `npm test && npm run lint && npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(platform): AI opinion rules on existing prompt`.

### Task 6: UI cards, select-node links, Markdown export

**Files:**
- Modify: `ui-enhanced.html`: CSS block (near `.audit-section`), `updateAuditView` (`ui-enhanced.html:5017`, after the Accessibility section ~5265), `generateMarkdownDocumentation` (`ui-enhanced.html:3729`, after the Accessibility audit ~3900)
- Create: `tests/platform/ui-format.test.ts` (tests the pure formatter, copied as a function)

**Interfaces:**
- Consumes: `audit.platformGuidelines` (Task 1 shape); existing `selectFigmaNode(nodeId)`, `escapeHtml`, `ICO`.
- Produces in the UI script: `formatPlatformScore(score) → string` (`"9/12 (79%)"`, or `"—"` when total is 0; round the percentage, keep .5 in "x"); `renderPlatformCard(report, title, icon) → string`.

Behaviour (from the spec):
- Two cards in a `.platform-grid`: `display:grid; grid-template-columns: 1fr` and `1fr 1fr` at `@media (min-width: 560px)`. Titles are "🍎 Apple HIG" and "🤖 Material 3".
- Rows in `sortChecks` order. N/A rows go in a collapsed `<details>` "N/A (n)". AI rows go in a `<details>` "AI opinion ✨ — not scored", rendered only when present.
- Each non-pass row with a `nodeId` gets the existing `.select-node-btn` → `selectFigmaNode(nodeId)`. Each row gets a "guideline" link with `target="_blank"` to `guidelineUrl`.
- These cards must **not** touch `totalCount`, `passCount`, `weightedTotalScore` or `weightedPassScore`.
- Markdown: `## Apple HIG review` and `## Material 3 review`, each with `**Score:** x/y (z%)`, a `| Rule | Status | Details |` table of non-pass local rules (or "All applicable rules pass."), then a `### AI opinion (not scored)` list when present. JSON export already includes `audit`, so it needs no change.

- [ ] **Step 1: Write the failing tests** for `formatPlatformScore`: `{passed:9.5,total:12}` → `"9.5/12 (79%)"`; `{passed:0,total:0}` → `"—"`; `{passed:12,total:12}` → `"12/12 (100%)"`.
- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement** the formatter, the cards, the CSS and the Markdown section.
- [ ] **Step 4: Run** `npm test && npm run lint && npm run build`. Expected: PASS.
- [ ] **Step 5: Manual check in Figma** (reload 💎 RubyLint from `dist/manifest.json`), on 3 components:
  - a button set
  - a card with no interactions
  - a nav bar

  Expected:
  - Two cards show, and the existing score matches its value before this change.
  - The card has touch-target and states marked N/A.
  - The "→" button selects the offending layer.
  - Markdown export contains both review sections.
  - With no API key, there's no AI section.
- [ ] **Step 6: Commit** `feat(platform): HIG and M3 report cards and export`.
