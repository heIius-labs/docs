# Code Example Validation System — Proposed Implementation Plan

## Problem

The Helius docs contain ~669 MDX files with hundreds of inline JavaScript/TypeScript code examples. These examples are never validated — they can silently break as APIs evolve, endpoints change, or response formats are updated. There is no automated way to catch stale or broken examples.

## Goals

1. Extract runnable code examples from MDX files
2. Validate they execute without errors against real APIs
3. Run in CI to catch regressions on PRs and on a schedule

## Architecture Overview

```
MDX files → Extractor → Manifest (JSON) → Runner → Results
                                              ↑
                                         .env (API keys)
```

### 1. Code Extraction

A script (`scripts/extract-code-examples.ts`) parses MDX files and extracts fenced code blocks:

- Detect ` ```javascript ` / ` ```typescript ` fenced blocks
- Track context: containing `<Tab>` title, section heading, file path, line range
- Skip non-runnable blocks: JSON response examples, partial snippets (no function call or top-level expression)
- Skip `zh/` directory (auto-translated, mirrors English)

**Output**: A JSON manifest:

```json
[
  {
    "file": "enhanced-transactions/transaction-history.mdx",
    "language": "javascript",
    "lineStart": 56,
    "lineEnd": 66,
    "sectionHeading": "Quickstart",
    "tabLabel": "JavaScript",
    "code": "const fetchWalletTransactions = async () => { ... }",
    "annotations": { "validate": true, "env": ["HELIUS_API_KEY"], "assert": "exits-zero" }
  }
]
```

### 2. Annotation Format

Optional HTML comments before code blocks opt examples into validation:

```mdx
<!-- validate: true -->
<!-- validate-env: HELIUS_API_KEY -->
<!-- validate-timeout: 30000 -->
<!-- validate-assert: output-contains "transactions" -->
```

| Annotation | Description | Default |
|---|---|---|
| `validate: true` | Opt this example into live validation | `false` |
| `validate-env: KEY1,KEY2` | Required env vars | none |
| `validate-timeout: ms` | Execution timeout | `30000` |
| `validate-assert: rule` | Assertion to run on output | `exits-zero` |
| `validate-skip: "reason"` | Explicitly skip with reason | none |

Examples without `validate: true` default to **syntax-check only** (parsed but not executed).

### 3. Runner

A script (`scripts/run-code-examples.ts`) processes the manifest:

For each example:
1. Create a temp directory
2. Replace `YOUR_API_KEY` with the `HELIUS_API_KEY` env var (configurable mapping)
3. Wrap code in an async IIFE if it contains top-level `await`
4. Add necessary imports based on usage detection:
   - `fetch` → built-in (Node 18+)
   - `@solana/web3.js` → auto-install
   - `requests` (Python) → skip, handle separately
5. Execute with `tsx` (already a devDependency)
6. Capture stdout, stderr, exit code
7. Run assertions

**Execution modes**:

| Mode | What it does | When to use |
|---|---|---|
| `syntax` | Only parse/compile the code | Every PR (no API key needed) |
| `live` | Execute against real APIs | Weekly schedule, manual trigger |

### 4. Assertions

Built-in assertion rules:

| Rule | Description |
|---|---|
| `exits-zero` | Process exits with code 0 (default) |
| `no-error` | No uncaught exceptions |
| `output-contains "str"` | stdout includes string |
| `output-json` | stdout is valid JSON |

### 5. CI Integration

New GitHub Actions workflow: `.github/workflows/validate-examples.yml`

**Triggers**:
- **PR** (any `.mdx` file changed): Run `syntax` mode on changed files
- **Weekly schedule** (e.g., Sunday 2am UTC): Run `live` mode on all annotated examples
- **Manual dispatch**: Run `live` mode with optional file filter

**Jobs**:

```yaml
jobs:
  syntax-check:
    # Runs on every PR that touches MDX files
    # No secrets needed
    steps:
      - Extract examples from changed MDX files
      - Run syntax validation (parse only)

  live-validation:
    # Runs on schedule or manual dispatch
    # Requires HELIUS_API_KEY secret
    if: github.event_name == 'schedule' || github.event_name == 'workflow_dispatch'
    steps:
      - Extract all annotated examples
      - Run live validation with API key
      - Post results as a comment or summary
```

### 6. Configuration

`scripts/validate-examples.config.ts`:

```typescript
export default {
  // Files to skip entirely
  skipFiles: ["zh/**", "snippets/quickstart.mdx"],

  // Placeholder → env var mapping
  envMapping: {
    "YOUR_API_KEY": "HELIUS_API_KEY",
  },

  // Per-example timeout (ms)
  defaultTimeout: 30_000,

  // Languages to validate (Python handled separately)
  languages: ["javascript", "typescript"],

  // Rate limit: ms between live API calls
  rateLimitDelay: 1000,
};
```

### 7. Directory Structure

```
scripts/
  extract-code-examples.ts     # MDX parser + extractor
  run-code-examples.ts          # Runner + assertion engine
  validate-examples.config.ts   # Configuration
examples/
  gtfa-historical-token-accounts/   # First standalone validated example
.github/
  workflows/
    validate-examples.yml       # CI workflow
```

### 8. Rollout Plan

| Phase | What | Effort |
|---|---|---|
| 1 | Build extractor, generate manifest, verify it looks reasonable | 1-2 days |
| 2 | Syntax-check mode in CI for all PRs | 1 day |
| 3 | Annotate 10-20 critical examples with `validate: true` | 1 day |
| 4 | Live validation in weekly CI with HELIUS_API_KEY secret | 1 day |
| 5 | Expand annotation coverage gradually over time | Ongoing |

### 9. Limitations & Trade-offs

- **API credits**: Live validation consumes API credits. Rate-limiting and scheduling mitigate this.
- **State-dependent examples**: Some examples depend on specific on-chain state (NFT mints, specific wallets). These should use `validate-skip` with a reason.
- **Python examples**: Require a separate runner with subprocess + venv. Can be added in a later phase.
- **Partial snippets**: Many code blocks are fragments (e.g., just a filter object). The extractor needs heuristics to skip these.
- **Flaky tests**: Network-dependent tests may occasionally fail. The runner should support retries for live mode.
