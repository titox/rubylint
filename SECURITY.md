# RubyLint — Security & Privacy Brief

This document is written for security, IT, and AI-enablement teams evaluating RubyLint for use on managed/work machines. It describes exactly what the plugin does, what data leaves the machine, where it goes, and how to keep it to the narrowest configuration.

RubyLint is **open source** (ISC license). Everything below can be verified in the source.

## What RubyLint is

A Figma plugin that audits components for design-system compliance, accessibility, and developer readiness, and generates handoff documentation. RubyLint is a client-side tool — there is **no RubyLint-operated backend that receives your design data**.

**An API key is optional.** The audit itself — token detection, the readiness score, accessibility checks, naming analysis, and both auto-fixers — is computed locally from the Figma document and involves no model and no AI provider. Without a key, **no component data leaves the machine** unless you turn on the optional design-systems knowledge lookup described below. A key enables the AI-authored additions (component descriptions, property recommendations, chat), which are performed by a model that **you** supply the key for.

For a security review, the no-key configuration is the narrowest: it removes Anthropic from the traffic path.

## Execution & sandbox

- Runs entirely inside Figma's plugin sandbox: a sandboxed main thread plus a sandboxed iframe UI. It has no filesystem, OS, or network access beyond what Figma grants.
- **Network access is allowlisted in the plugin manifest and enforced by Figma.** Any request to a domain not on the list is blocked by the Figma runtime. The complete allowlist is:

  | Domain | Purpose | When contacted |
  |---|---|---|
  | `api.anthropic.com` | Anthropic (Claude) API | Only if you save an API key |
  | `design-systems-mcp.southleft-llc.workers.dev` | Southleft design-systems knowledge service | Only if you turn on **Use design-system knowledge** (off by default) |

  There is **no analytics, telemetry, crash-reporting, or tracking endpoint** — the list above is exhaustive.

## Where API keys are stored

- The key is stored **locally** in Figma's per-user `clientStorage`. They are never uploaded to any RubyLint-controlled server.
- The key is only ever sent to `api.anthropic.com`, in the request auth header.
- Keys can be cleared at any time from the plugin UI.

## What data leaves the machine, and to whom

1. **To Anthropic** (your key, your account): when you run an analysis or chat, RubyLint sends a prompt containing the selected component's structure — layer names, variant/property definitions, detected tokens and hard-coded values, and accessibility-relevant attributes. This is the design context needed to audit the component. It goes **only** to Anthropic, authenticated with **your** key.
2. **To the design-systems knowledge service** (`design-systems-mcp.southleft-llc.workers.dev`), only when you opt in: best-practice lookups during analysis and any questions you type into the chat. The payload is the query text plus high-level component context (component family and names). It does **not** include your API keys.
3. **Local only**: your most recent analysis result is cached in Figma's plugin storage so it can be restored when you reopen the plugin. It is not transmitted.

No fixes are written to your file without an explicit confirmation step in the UI.

## Billing / budget separation

Running RubyLint without an API key incurs no model cost at all — Anthropic is not contacted.

When a key is configured, API usage is billed to the Anthropic account that **issues the key**, entirely separate from any Claude consumer or team subscription.

## Permissions requested

From `manifest.json`: `currentuser` (identify the current user), `teamlibrary` (read published library variables so tokens can live in a separate file), and `documentAccess: dynamic-page`. No access to other files, accounts, or org resources beyond the open file.

## Summary for reviewers

- Open source, client-side only, no vendor backend receiving design data.
- Egress is manifest-allowlisted and Figma-enforced; the full list is above; no telemetry.
- The key is local and sent only to Anthropic.
- The third-party knowledge service is off unless you turn it on.

Questions or a deeper review: https://github.com/southleft/figmalint/issues
