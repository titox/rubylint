# RubyLint

An AI-powered Figma plugin that audits components for design system compliance, accessibility, and developer readiness — then helps you fix what it finds.

RubyLint analyzes your components against real standards, surfaces hard-coded values and naming issues, and produces structured documentation ready for developer handoff or AI code generation.

**[Install from Figma Community](https://www.figma.com/community/plugin/1521241390290871981/rubylint)**

## Features

### Works Without an API Key

The audit runs with no key and no account. Design token analysis, the full readiness score, every accessibility check, component readiness, naming detection, both auto-fixers, batch mode, the instance sheet, and all three exports are computed locally from your Figma file — no model is involved, so **the score is identical with or without a key**.

Adding a key adds the AI-authored layer: generated component descriptions and recommended properties.

This matters for teams whose organization can't issue an API key — keys are billed separately from any Claude subscription. Run the audit unkeyed, export the **AI Prompt** or **Markdown** spec, and paste it into whatever AI tooling your organization already approves.

### AI Analysis (Anthropic)

AI features use Anthropic's Claude models with your own API key:

- **Anthropic** — Claude Opus 5, Sonnet 5, Haiku 4.5

Switch models at any time. Your key is stored locally in Figma.

### Component Analysis

- Detects missing interactive states (hover, focus, disabled, pressed, active)
- Evaluates accessibility against WCAG standards — contrast ratio, touch target size, focus indicators, font size
- Checks component readiness — property configuration, descriptions, structure
- Identifies component variants and maps their relationships
- Lists nested component instances used within the design
- **Batch mode** — select multiple components and analyze them in one pass (the toggle appears automatically when more than one analyzable component is selected)
- **Live progress with cancel** — analysis shows staged progress (extract → AI → design-system guidance → audit) and can be cancelled mid-run; a selection hint under the Analyze button shows exactly what will be analyzed
- **Smart caching** — re-analyzing an unchanged component returns instantly from cache (no API cost); click Analyze again or use the Re-analyze button in the results header for a fresh run
- **Session restore** — your last analysis is saved locally and can be restored when you reopen the plugin, so closing Figma doesn't discard a paid analysis

### Design Token Detection

- Detects Figma Variables, Named Styles, and hard-coded values
- Categorizes tokens by type: colors, spacing, typography, effects, borders
- Distinguishes actual design tokens from hard-coded values with per-node deduplication
- Provides AI-driven suggestions for mapping hard-coded values to tokens
- Filters wrapper/boundary elements from scoring to reduce false positives
- Ignores vector artwork automatically — fills and strokes inside SVG geometry (icons, logos, illustrations) are never flagged as hard-coded values, though token bindings on them still count
- **Exclude any layer from analysis** by prefixing its name with `.` or `_` (e.g. `_logo`) — the whole subtree is skipped, same convention Figma uses for unpublished components

### Auto-Fix

Apply fixes directly from the analysis results:

- **Token binding** — Bind hard-coded colors and spacing values to design system variables. Searches both local and published library variables, so your tokens can live in a separate file. Fuzzy matching finds the closest token with property-aware scoring (stroke weight matches stroke tokens, padding matches spacing tokens, etc.) and **respects Figma variable scopes** — an opacity-scoped variable is never suggested for padding, a stroke-color variable isn't offered for a fill, and so on, mirroring Figma's own variable picker.
- **Layer renaming** — Detects generic Figma names (Frame 1, Rectangle 4) and suggests semantic alternatives. Six naming strategies: Semantic, BEM, prefix-based, kebab-case, camelCase, snake_case. Recognizes 30+ semantic layer types.
- **Add component properties** — Add recommended Boolean, Text, or Instance Swap properties from AI suggestions with one click; they're automatically bound to the layer they control (visibility, text content, or swap target). Variant and state recommendations are shown as guidance only — each variant value needs a designed variant in the set, so RubyLint never generates those.
- **Batch operations** — Fix All buttons to resolve all token or naming issues at once. The confirmation modal shows exactly which design token each value will bind to (e.g. `#FF6633 → color/brand/primary`), with per-row checkboxes to skip any you don't want.
- **Instant refresh after fixes** — the Token Analysis section re-reads from Figma after fixes are applied, no re-analysis (or API call) needed.

### AI-Powered Descriptions

Generates structured component descriptions with:

- Brief summary of the component and its variants
- PURPOSE, BEHAVIOR, COMPOSITION, USAGE, and CODE GENERATION NOTES sections
- Nested component inventory so AI tools know what sub-components already exist
- Comparison UI showing whether the Figma description matches the AI-generated one
- Review modal for comparing and approving description updates before they're written to Figma

### Component Audit Scoring

Each component receives a readiness score based on:

- Design token adoption (weighted 2x)
- Interactive state coverage (weighted 3x)
- Accessibility checks (contrast, touch targets, focus, font size)
- Component readiness checks (descriptions, property configuration)
- Score-aware AI Interpretation that adapts messaging to actual results

### Design Systems Chat

Currently hidden. To turn it back on, set `FEATURES.chat` to `true` in `ui-enhanced.html`. It is a conversational interface for asking questions about your selected component, with context about the component's properties, tokens, states, and structure.

### Instance Sheet

Generate a documentation grid of live instances next to your component — variant axes laid out as rows × columns, plus true/false rows for every boolean property. The sheet is a standalone frame placed in empty canvas space (existing documentation frames are never touched), regenerating replaces the previous sheet in place, and it refreshes automatically when you add properties via RubyLint. Variant values that are planned but not yet designed are shown as "—" coverage gaps, so the sheet doubles as a design-coverage map.

### Developer Handoff

Three export formats:

- **Markdown** — Comprehensive documentation with variants table, properties API, property quick reference, states with pass/fail status, slots, design token breakdown (tokens in use vs hard-coded), accessibility info and audit results, component readiness, naming issues, and AI interpretation. Ready for ZeroHeight, Knapsack, or Supernova.
- **AI Prompt** — A structured specification you can paste into any AI tool to generate production-ready component code. Includes the full component spec, design tokens, accessibility requirements, and implementation notes.
- **JSON** — Complete analysis data including metadata, token analysis, audit results, naming issues, and properties for programmatic use.

## Getting Started

### From Figma Community

1. Visit [RubyLint on Figma Community](https://www.figma.com/community/plugin/1521241390290871981/rubylint)
2. Click "Install"

### Manual Installation (Development)

1. Clone this repository
2. `npm install`
3. `npm run build`
4. In Figma: Plugins > Development > Import plugin from manifest
5. Select `dist/manifest.json` (the build output — the root `manifest.json` points at `code.js`, which only exists in `dist/`)

### Setup

Select a component and click Analyze (or press **Cmd/Ctrl+Enter**). No key or account is required for the audit.

To also generate descriptions and property recommendations:

1. Choose a Claude model
2. Enter your Anthropic API key
3. Optional: under Configuration, turn on **Use design-system knowledge (Southleft)**. It is off by default. When on, component names and structure are sent to Southleft's knowledge service.

Tips: **Esc** closes the fix confirmation modal. If an analysis is slow, the Cancel button aborts it; a stuck analysis auto-recovers after 90 seconds.

## Scores

RubyLint reports two scores. They measure different things, so the JSON export names them apart.

**`readinessScore`**: the score shown in the results panel. It's a weighted pass rate over the audit checks:

| Check | Weight per item |
|---|---|
| Design tokens (each tokenisable value bound to a token) | 2 |
| States (each expected state present) | 3 |
| Component readiness checks | 2 |
| Accessibility checks | 2 |
| Layer naming issues (info-level issues earn half) | 1.5 |

Score = points earned ÷ points possible, rounded to a whole percent. Warnings earn no points.

**`mcpScore`**: an estimate of how well an AI code generator can read the component. It's computed in the plugin (`metadata.mcpReadiness` in the export):

| Part | Points |
|---|---|
| Has component properties | 22 |
| Has a description | 3 |
| Share of values bound to tokens | up to 25 |
| States: at least 3 for interactive components (non-interactive get all 20) | up to 20 |
| Is a component, component set or instance | 10 |
| Has a meaningful name (not "Untitled") | 10 |
| Has properties, tokens or states | 10 |

With design-system knowledge (Southleft) turned on, `mcpScore` uses a simpler formula instead: states (35 or 15), token usage (35 or 15) and structure (30 or 20).

## Architecture

```
src/
├── code.ts                      # Plugin entry point
├── types.ts                     # TypeScript definitions
├── api/
│   ├── claude.ts                # Prompt construction and AI integration
│   └── providers/
│       ├── types.ts             # Provider type system
│       ├── index.ts             # Provider registry and routing
│       └── anthropic.ts         # Anthropic (Claude) provider
├── core/
│   ├── component-analyzer.ts    # Component analysis and prompt building
│   ├── token-analyzer.ts        # Design token detection and categorization
│   └── consistency-engine.ts    # Design system consistency checks
├── fixes/
│   ├── token-fixer.ts           # Token binding (color + spacing variables)
│   └── naming-fixer.ts          # Layer renaming with semantic detection
├── ui/
│   └── message-handler.ts       # Plugin ↔ UI message routing
└── utils/
    └── figma-helpers.ts         # Figma API utilities

ui-enhanced.html                 # Plugin interface (single-file HTML/CSS/JS)
```

## Development

### Prerequisites

- Node.js 16+
- An API key from [Anthropic](https://platform.claude.com/settings/keys) (optional; only needed for AI features)

### Commands

```bash
npm install          # Install dependencies
npm run dev          # Development build with watch mode
npm run dev:debug    # Watch build with verbose debug logging enabled
npm run build        # Production build (debug logging stripped)
npm run lint         # Type checking
npm run clean        # Clean build artifacts
```

Debug logging (per-node traversal traces) is compiled out of production builds via esbuild's `__DEBUG__` define — use `npm run dev:debug` when you need it.

## Privacy & Security

- API key stored in Figma's local storage
- Component data is never stored externally (your last analysis result is cached locally in Figma's plugin storage so it can be restored when you reopen the plugin)
- AI calls go directly to Anthropic's API (`api.anthropic.com`)
- Off by default: if you turn on **Use design-system knowledge**, chat queries and analysis best-practice lookups are sent to the RubyLint design-systems knowledge service (`design-systems-mcp.southleft-llc.workers.dev`) — these include your question text and high-level component context (component family, names), never your API keys
- Auto-fix operations modify only the properties you approve
- Open source

## Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/your-feature`)
3. Commit your changes
4. Push and open a Pull Request

## License

ISC — see [LICENSE](LICENSE) for details.

## Support

- **Issues**: [GitHub Issues](https://github.com/southleft/figmalint/issues)
- **Discussions**: Share ideas and get help from the community

---

Built by [Southleft](https://southleft.com)
