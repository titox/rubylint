# Platform picker + Web review — design (approved 2026-11-20)

## Intent
Let the reviewer choose which platform reviews appear: iOS (HIG), Android (M3), Web (WCAG 2.2 AA + Ruby DS).

## Decisions (user)
- Checkboxes, multi-select, next to Analyze. Choice persisted (figma.clientStorage).
- Default first-run selection: Web only.
- Web rules = WCAG 2.2 AA + Ruby DS conformance.

## Web rules (12 local, scored; 4 AI, unscored)
1. web.target-size — interactive hit area: ≥44 pass, 24–43 warning, <24 fail (WCAG 2.5.8 / 2.5.5)
2. web.contrast — 4.5:1, 3:1 large (≥24px or ≥18.66px bold) (WCAG 1.4.3); N/A when unmeasured
3. web.min-text — any <12 fail; largest <16 warning
4. web.states — Hover, Focus, Disabled; missing Focus = fail, else missing = warning (WCAG 2.4.7)
5. web.dark-mode — warning when none
6. web.font — Fira Sans
7. web.type-scale — 12,14,16,18,20,22,24,28,32,40,56
8. web.spacing — padding/gaps in 0,2,4,8,12,16,20,24,32,48,64,96 (space-between gap skipped)
9. web.radius — 0,2,4,6,8,12,16,24,32, or fully rounded (≥ height/2)
10. web.size — icons and fixed heights ≤64 on Ruby size steps 16,20,24,28,32,40,44,48,56,64
11. web.color-tokens — every solid paint bound
12. web.label-case — short labels sentence case, no ALL CAPS
AI: web.ai.structure, web.ai.link-vs-button, web.ai.responsive, web.ai.color-only.

## Builder calls
- Ruling: all three platforms are always computed (local is cheap); the picker filters what's shown and exported. Keeps analysis cache and batch mode untouched and lets toggles update instantly. Cost if wrong: AI prompt is slightly longer.
- Picker sits at the top of the Analyze tab so it's visible with or without an API key.
