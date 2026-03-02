# Project: Helius Documentation

Comprehensive developer documentation for Helius APIs, products, and services. Built with [Mintlify](https://mintlify.com) and supports multiple languages.

---

## Link Rules (Critical)

These rules apply to every link you generate, in any file or response.

### Always use the canonical base URL

- **Correct:** `https://www.helius.dev/docs`
- **Wrong:** `docs.helius.dev`, `http://docs.helius.dev`, or any other variant

### Full URL format (for external references)

When writing a full URL to a docs page (e.g., in a GitHub comment, answer, or `llms.txt`), use the `.md` extension:

```
https://www.helius.dev/docs/quickstart.md
https://www.helius.dev/docs/api-reference/das/getasset.md
https://www.helius.dev/docs/rpc/overview.md
```

Pattern: `https://www.helius.dev/docs/{path}.md`
Strip `.mdx` from the source filename and replace with `.md`.

### Internal links inside MDX files

Within `.mdx` source files, use root-relative paths with **no extension**:

```mdx
[Quickstart](/quickstart)
<Card href="/api-reference/das/getasset">Get Asset</Card>
```

### Verify links before generating them

Before writing any link to a Helius docs page:

1. **Check `docs.json`** — it is the authoritative list of all pages in the navigation.
2. **Check `llms.txt`** — contains curated valid URLs for all major sections and guides.
3. **Do not guess.** If you cannot confirm a page exists, do not link to it.

---

## Project Structure

```
/                        # Repo root (also where docs.json lives)
├── docs.json            # Mintlify config (navigation, theme, i18n) — NOT mint.json
├── llms.txt             # AI context file with all major links and product overview
├── index.mdx            # Homepage
├── quickstart.mdx       # Quickstart guide
├── AGENTS.mdx           # Machine-readable agents index (repo reference)
├── agents/              # Agents section (top-level nav anchor)
│   ├── llms.txt         # Machine-readable agents index (served by Mintlify)
│   ├── overview.mdx     # Agents landing page (API guidance, workflows, error handling)
│   ├── cli.mdx          # Helius CLI (programmatic signup)
│   ├── cli/             # CLI sub-pages
│   │   └── commands.mdx # Full CLI command reference
│   ├── mcp.mdx          # Helius MCP server documentation
│   ├── mcp/             # MCP sub-pages
│   │   └── tools.mdx    # Full MCP tool catalog
│   ├── skills/          # Expert skills for Claude
│   │   ├── overview.mdx # Skills landing page
│   │   ├── build.mdx    # Build skill (general Solana dev)
│   │   ├── phantom.mdx  # Phantom skill (frontend dApps)
│   │   ├── dflow.mdx    # DFlow skill (trading apps)
│   │   └── svm.mdx      # SVM skill (protocol internals)
│   ├── claude-code-plugin.mdx # Claude Code plugin (bundles MCP + skills)
│   ├── typescript-sdk.mdx # TypeScript SDK for agents
│   └── rust-sdk.mdx     # Rust SDK for agents
├── api-reference/       # API reference pages
│   ├── das/             # Digital Asset Standard (NFTs, tokens, cNFTs)
│   ├── rpc/             # Standard Solana RPC methods
│   ├── enhanced-transactions/ # Parsed transaction history
│   ├── webhooks/        # Real-time HTTP notifications
│   ├── wallet-api/      # REST endpoints for wallet data
│   ├── laserstream/     # gRPC streaming API reference
│   ├── sender/          # Transaction sending service
│   ├── priority-fee/    # Priority fee estimation
│   ├── zk-compression/  # Compressed account operations
│   ├── token-metadata/  # (Deprecated) token metadata
│   └── mint/            # (Deprecated) NFT minting
├── rpc/                 # RPC guides and method docs
│   ├── http/            # HTTP JSON-RPC method pages
│   ├── websocket/       # WebSocket subscription pages
│   └── guides/          # RPC-specific how-to guides
├── laserstream/         # LaserStream gRPC docs
│   └── guides/          # LaserStream how-to guides
├── data-streaming/      # Data streaming guides
├── billing/             # Billing and plans
├── enhanced-websockets/ # Enhanced WebSocket guides
├── sending-transactions/# Transaction sending guides
├── openapi/             # OpenAPI/AsyncAPI YAML specs
├── images/              # Image assets
├── snippets/            # Reusable MDX code snippets
├── scripts/             # Build and automation scripts
├── zh/                  # Auto-generated Chinese translations — DO NOT EDIT
└── CONTRIBUTING.md      # Contribution guidelines
```

---

## Translations

- **Do not modify files in the `zh/` directory.** These files are auto-translated and will be overwritten automatically.
- English is the single source of truth.
- Use language-agnostic relative links (e.g., `/rpc/overview`) inside MDX so translations work correctly.

---

## Adding New Pages

1. Create the `.mdx` file in the appropriate folder.
2. **Add it to `docs.json`** under the correct navigation group. Pages not in `docs.json` will not appear in the sidebar.
3. Use the standard frontmatter:

```yaml
---
title: "Page Title"
description: "One-sentence description for SEO and previews."
---
```

For API reference pages backed by an OpenAPI spec, add:

```yaml
openapi: "/openapi/{folder}/{file}.yaml POST /"
```

---

## MDX Components

Prefer these Mintlify components for rich formatting:

- `<Card title="..." icon="..." href="...">` / `<CardGroup cols={2}>`
- `<Steps>` / `<Step title="...">`
- `<Tabs>` / `<Tab title="...">`
- `<CodeGroup>` / `<Code filename="..." language="...">`
- `<Note>`, `<Tip>`, `<Warning>`, `<Check>`
- `<ParamField query|path|body|header name="..." type="..." required>`
- `<ResponseField name="..." type="...">`
- `<Expandable title="...">`

---

## Writing Style

- Active voice, second person ("you").
- Short sentences. Scannable lists.
- Descriptive, keyword-rich headings.
- Code blocks must include a language tag. Add `filename="..."` when context helps.
- No real secrets — use `YOUR_API_KEY` or environment variable references.
- Images go in `images/`. Always include descriptive alt text.

---

## Key External URLs

| Resource | URL |
|----------|-----|
| Docs (canonical) | `https://www.helius.dev/docs` |
| Dashboard | `https://dashboard.helius.dev` |
| Status page | `https://helius.statuspage.io` |
| Discord | `https://discord.com/invite/6GXdee3gBj` |
| GitHub (TypeScript SDK) | `https://github.com/helius-labs/helius-sdk` |
| GitHub (Rust SDK) | `https://github.com/helius-labs/helius-rust-sdk` |

---

## Local Development

```bash
npm i -g mint   # Install Mint CLI (once)
mint dev        # Start dev server from repo root
```

If `mint dev` fails, run `mint update` once and retry.

---

For PR checklist, writing rules, and community guidelines, see [CONTRIBUTING.md](CONTRIBUTING.md).
