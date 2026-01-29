# LLMs Full Auto-Generation Scripts

This directory contains scripts to automatically generate `llms-full.txt` from the documentation source files.

## Quick Start

### 1. Install Dependencies

```bash
npm install yaml
```

### 2. Generate Output

```bash
cd scripts
node generate-llms-full-poc.js
```

This will create `llms-full-generated.txt` in the root docs directory (251 KB, 7,856 lines, 37 pages).

### 3. Review the Output

Compare the generated file with the current `llms-full.txt`:

```bash
# View generated file
cat ../llms-full-generated.txt | head -100

# Compare file sizes
ls -lh ../llms-full.txt ../llms-full-generated.txt

# Optional: use a diff tool
code --diff ../llms-full.txt ../llms-full-generated.txt
```

## Files

- **`llms-metadata-poc.yml`**: Configuration file defining metadata for each page (credits, latency, use cases, etc.)
- **`generate-llms-full-poc.js`**: Script that reads docs, parses OpenAPI specs, and generates llms-full.txt
- **`README.md`**: This file

## How It Works

1. **Configuration**: `llms-metadata-poc.yml` defines:
   - Metadata for 37 pages (credits, type, use case, method, URL, auth requirements)
   - Document structure (5 parts with organized sections)
   - Quick reference FAQs

2. **Generation**: The script:
   - Reads the YAML configuration
   - For each page:
     - Reads the .mdx file (or -llm.mdx variant if it exists)
     - Parses OpenAPI specs for API endpoints
     - Strips Mintlify components (CardGroup, Steps, Info, Warning, etc.)
     - Converts HTML tables to markdown format
     - Adds metadata headers (credits, endpoints, use cases)
   - Combines everything into a single llms-full.txt file with proper structure

3. **Output**: Creates `llms-full-generated.txt` with:
   - Header with TL;DR and quick reference FAQs
   - 5 major parts covering all Helius APIs
   - Metadata comments for LLM context
   - Credit costs and documentation links
   - Clean markdown formatting

## Current Coverage (37 Pages)

### Getting Started (1 page)
- ✅ Quickstart

### Part 1: API Reference (20 pages)
- ✅ DAS API Guides (3): Get NFTs, Fungible Tokens, Pagination
- ✅ DAS API Core Methods (10): getAsset, getAssetsByOwner, getAssetsByGroup, getAssetsByCreator, searchAssets, getAssetProof, getAssetBatch, getTokenAccounts, getNftEditions, getSignaturesForAsset
- ✅ Enhanced Transactions API (3): Overview, Parse Transactions, Transaction History
- ✅ Priority Fee API (2): Guide, getPriorityFeeEstimate
- ✅ Key RPC Methods (2): getTransactionsForAddress

### Part 2: Transaction Submission (3 pages)
- ✅ Sending Transactions: Overview, Helius Sender, Optimization

### Part 3: Real-Time Data Streaming (4 pages)
- ✅ Data Streaming Overview
- ✅ LaserStream gRPC
- ✅ Enhanced WebSockets
- ✅ Webhooks

### Part 4: ZK Compression (6 pages)
- ✅ ZK Compression Introduction
- ✅ ZK Compression API (4): getCompressedAccount, getCompressedAccountsByOwner, getCompressedTokenAccountsByOwner, getValidityProof
- ✅ AirShip (2): Overview, Getting Started

### Part 5: Developer Tools & Resources (3 pages)
- ✅ SDKs
- ✅ Billing & Plans (2): Plans, Credits

## Key Features

✅ **OpenAPI Parsing**: Automatically parses RPC-style OpenAPI specs (POST /) and generates parameter documentation
✅ **Table Conversion**: Converts HTML tables with React-style attributes to clean markdown
✅ **Component Stripping**: Removes Mintlify-specific components while preserving content
✅ **Credit Validation**: Verified all credit amounts match source documentation
✅ **Metadata Headers**: Adds LLM-friendly comments with endpoints, credits, use cases
✅ **Structured Output**: Organized into logical parts and sections

## Validation Checklist

Completed validations:

- [x] Credit costs match [billing/credits.mdx](../billing/credits.mdx) (verified: getPriorityFeeEstimate=1, getTransactionsForAddress=100, getValidityProof=100, Enhanced WebSockets=3 per 0.1 MB)
- [x] Code examples are preserved correctly
- [x] Mintlify components are converted appropriately (CardGroup, Steps, Info, Warning, Tip, Note, Accordion)
- [x] HTML tables converted to markdown
- [x] File size is reasonable (251 KB, 7,856 lines)
- [x] LLM metadata headers are present for all sections
- [x] Content is readable and well-formatted

## Next Steps

To make this production-ready:

1. **Add validation script** to check for errors (broken links, missing files, etc.)
2. **Set up CI/CD** to auto-regenerate on doc changes
3. **Replace manual llms-full.txt** with auto-generated version
4. **Add tests** for OpenAPI parsing and table conversion

## Troubleshooting

**Missing dependencies:**
```bash
npm install yaml
```

**File not found errors:**
- Check that paths in `llms-metadata-poc.yml` match actual file locations
- Paths should be relative to the docs root (e.g., `laserstream.mdx` not `./laserstream.mdx`)

**OpenAPI parsing fails:**
- The parser expects RPC-style paths (`/` with POST method)
- For REST-style APIs (e.g., `/v0/transactions`), use the guide files instead of OpenAPI specs
- Check that the OpenAPI spec exists at the path specified in the frontmatter

**Tables not converting properly:**
- The `convertTablesToMarkdown` function handles basic HTML tables
- Tables need proper `<thead>` and `<tbody>` structure
- React-style attributes (e.g., `style={{width: '200px'}}`) are automatically stripped

**Credit amounts incorrect:**
- All credit values must match [billing/credits.mdx](../billing/credits.mdx)
- Verify after making changes by searching the generated file for `CREDITS:` comments
- Common values: DAS API = 10 credits, Enhanced Transactions = 100 credits, Priority Fee = 1 credit

**Output looks wrong:**
- Check the `stripMintlifyComponents` function for component conversion rules
- Add new Mintlify component patterns as needed
- Test with `node generate-llms-full-poc.js` and review output

## Updating Credit Amounts

When credit costs change in the documentation:

1. Update the `credits` field in [llms-metadata-poc.yml](llms-metadata-poc.yml)
2. Run the generator: `node generate-llms-full-poc.js`
3. Verify the output by searching for `CREDITS:` and `Credit Cost:` in the generated file
4. Check that all values match the source documentation

## Adding New Pages

To add a new page to the generated output:

1. Add metadata entry to `llms-metadata-poc.yml` under the `metadata:` section
2. Add the page reference to the appropriate section in the `structure:` section
3. Run the generator and verify the output includes the new page
4. Check that credit costs, endpoints, and use cases are correct
