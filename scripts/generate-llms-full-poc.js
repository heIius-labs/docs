/**
 * Auto-generate llms-full.txt from documentation
 *
 * This script demonstrates how to automatically generate llms-full.txt
 * by reading the actual documentation files and adding LLM-specific metadata.
 *
 * Output: llms-full-generated.txt (currently a separate file for testing)
 */

const fs = require('fs');
const path = require('path');
const yaml = require('yaml');

class LLMSFullGenerator {
  constructor(configPath, docsPath, outputPath) {
    this.configPath = configPath;
    this.docsPath = docsPath;
    this.outputPath = outputPath;
    this.config = null;
  }

  loadConfig() {
    const configContent = fs.readFileSync(this.configPath, 'utf8');
    this.config = yaml.parse(configContent);
    console.log('Loaded configuration');
  }

  extractFrontmatter(content) {
    // Handle both \n and \r\n line endings
    const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\s*\r?\n?/);
    if (!match) return { frontmatter: {}, content };

    const frontmatter = yaml.parse(match[1]);
    const contentWithoutFrontmatter = content.replace(/^---\r?\n[\s\S]*?\r?\n---\s*\r?\n?/, '');

    return { frontmatter, content: contentWithoutFrontmatter };
  }

  stripMintlifyComponents(content) {
    // Convert Mintlify components to markdown that's more LLM-friendly
    // Keep the content but make it simpler

    let processed = content;

    // Remove CardGroup wrappers but keep content
    processed = processed.replace(/<CardGroup[^>]*>/g, '');
    processed = processed.replace(/<\/CardGroup>/g, '');

    // Convert Card components to bold headers
    processed = processed.replace(/<Card title="([^"]*)"[^>]*>\s*/g, '**$1:**\n');
    processed = processed.replace(/<\/Card>/g, '\n');

    // Remove Steps wrappers but keep content
    processed = processed.replace(/<Steps>/g, '');
    processed = processed.replace(/<\/Steps>/g, '');

    // Convert Step components to numbered items
    processed = processed.replace(/<Step title="([^"]*)">/g, '**$1:**\n');
    processed = processed.replace(/<\/Step>/g, '\n');

    // Keep Info/Warning/Tip boxes but simplify them
    processed = processed.replace(/<Info>/g, '\n**Info:**\n');
    processed = processed.replace(/<\/Info>/g, '\n');

    processed = processed.replace(/<Warning>/g, '\n**Warning:**\n');
    processed = processed.replace(/<\/Warning>/g, '\n');

    processed = processed.replace(/<Tip>/g, '\n**Tip:**\n');
    processed = processed.replace(/<\/Tip>/g, '\n');

    // Remove other Mintlify-specific components that don't add value
    processed = processed.replace(/<Note[^>]*>/g, '\n**Note:**\n');
    processed = processed.replace(/<\/Note>/g, '\n');

    // Remove Accordion wrappers but keep content
    processed = processed.replace(/<Accordion[^>]*>/g, '\n');
    processed = processed.replace(/<\/Accordion>/g, '\n');

    // Convert HTML tables to markdown tables
    processed = this.convertTablesToMarkdown(processed);

    return processed;
  }

  convertTablesToMarkdown(content) {
    // Simple HTML table to markdown conversion
    // This handles basic tables - doesn't handle complex nested structures

    // Remove style attributes and other HTML attributes from table elements
    let processed = content;
    processed = processed.replace(/<(table|thead|tbody|tr|th|td)\s+[^>]*>/g, '<$1>');

    // Extract and convert each table
    const tableRegex = /<table>([\s\S]*?)<\/table>/g;
    processed = processed.replace(tableRegex, (_match, tableContent) => {
      try {
        // Extract header row
        const theadMatch = tableContent.match(/<thead>([\s\S]*?)<\/thead>/);
        const tbodyMatch = tableContent.match(/<tbody>([\s\S]*?)<\/tbody>/);

        if (!theadMatch && !tbodyMatch) {
          // No proper structure, just strip tags
          return tableContent.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        }

        let markdown = '\n\n';

        // Process header
        if (theadMatch) {
          const headerRow = theadMatch[1].match(/<tr>([\s\S]*?)<\/tr>/);
          if (headerRow) {
            const headers = headerRow[1].match(/<th[^>]*>([\s\S]*?)<\/th>/g) || [];
            const headerTexts = headers.map(h => h.replace(/<[^>]+>/g, '').trim());

            // Create header row
            markdown += '| ' + headerTexts.join(' | ') + ' |\n';
            markdown += '|' + headerTexts.map(() => '---').join('|') + '|\n';
          }
        }

        // Process body rows
        if (tbodyMatch) {
          const rows = tbodyMatch[1].match(/<tr>([\s\S]*?)<\/tr>/g) || [];
          rows.forEach(row => {
            const cells = row.match(/<td[^>]*>([\s\S]*?)<\/td>/g) || [];
            const cellTexts = cells.map(c => {
              // Remove HTML tags and clean up text
              let text = c.replace(/<[^>]+>/g, '').trim();
              // Remove extra whitespace
              text = text.replace(/\s+/g, ' ');
              return text;
            });
            markdown += '| ' + cellTexts.join(' | ') + ' |\n';
          });
        }

        markdown += '\n';
        return markdown;
      } catch (e) {
        // If conversion fails, just strip the HTML tags
        return tableContent.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      }
    });

    return processed;
  }

  parseOpenAPISpec(specPath) {
    // Parse OpenAPI spec and generate LLM-friendly documentation
    const fullPath = path.join(this.docsPath, specPath);

    if (!fs.existsSync(fullPath)) {
      console.warn(`OpenAPI spec not found: ${fullPath}`);
      return null;
    }

    try {
      const specContent = fs.readFileSync(fullPath, 'utf8');
      const spec = yaml.parse(specContent);

      // Extract the POST endpoint (typical for RPC APIs)
      const postPath = spec.paths?.['/']?.post;
      if (!postPath) {
        console.warn(`No POST endpoint found in spec: ${specPath}`);
        return null;
      }

      let output = '';

      // Add description
      if (postPath.description) {
        output += postPath.description.trim() + '\n\n';
      }

      // Extract request parameters
      const requestBody = postPath.requestBody?.content?.['application/json']?.schema;
      if (requestBody?.properties?.params) {
        output += '**Parameters:**\n\n';

        const paramsSchema = requestBody.properties.params;

        // Handle oneOf (multiple param variations)
        if (paramsSchema.oneOf) {
          const firstVariant = paramsSchema.oneOf[0];
          if (firstVariant.properties) {
            for (const [key, value] of Object.entries(firstVariant.properties)) {
              const required = firstVariant.required?.includes(key) ? ' (required)' : ' (optional)';
              output += `- \`${key}\`${required}: ${value.description || 'No description'}\n`;

              // Add enum values if present
              if (value.enum) {
                output += `  - Options: ${value.enum.map(v => `"${v}"`).join(', ')}\n`;
              }

              // Add nested properties for objects
              if (value.properties) {
                for (const [subKey, subValue] of Object.entries(value.properties)) {
                  output += `  - \`${subKey}\`: ${subValue.description || 'No description'}\n`;
                }
              }
            }
          }
        }
        // Handle direct properties
        else if (paramsSchema.properties) {
          for (const [key, value] of Object.entries(paramsSchema.properties)) {
            output += `- \`${key}\`: ${value.description || 'No description'}\n`;
          }
        }

        output += '\n';
      }

      // Add example if present
      const example = requestBody?.properties?.params?.default;
      if (example) {
        output += '**Example Request:**\n\n';
        output += '```json\n';
        output += JSON.stringify({
          jsonrpc: '2.0',
          id: '1',
          method: postPath.summary || 'method',
          params: example
        }, null, 2);
        output += '\n```\n\n';
      }

      return output;
    } catch (error) {
      console.error(`Error parsing OpenAPI spec ${specPath}:`, error.message);
      return null;
    }
  }

  readDocFile(filePath) {
    // First try to read the -llm.mdx version if it exists (for OpenAPI pages)
    const llmPath = filePath.replace('.mdx', '-llm.mdx');
    const llmFullPath = path.join(this.docsPath, llmPath);

    let fullPath = path.join(this.docsPath, filePath);

    // If -llm.mdx exists, use that instead
    if (fs.existsSync(llmFullPath)) {
      console.log(`   Using LLM-specific content: ${llmPath}`);
      fullPath = llmFullPath;
    }

    if (!fs.existsSync(fullPath)) {
      console.warn(`File not found: ${fullPath}`);
      return null;
    }

    const content = fs.readFileSync(fullPath, 'utf8');
    const { frontmatter, content: bodyContent } = this.extractFrontmatter(content);

    // Check if this file references an OpenAPI spec
    if (frontmatter.openapi && !bodyContent.trim()) {
      console.log(`   Parsing OpenAPI spec: ${frontmatter.openapi}`);
      let specPath = frontmatter.openapi.split(' ')[0]; // Extract path before method
      // Remove leading slash if present
      if (specPath.startsWith('/')) {
        specPath = specPath.substring(1);
      }
      const generatedContent = this.parseOpenAPISpec(specPath);

      if (generatedContent) {
        return { frontmatter, content: generatedContent };
      }
    }

    // Process the content to make it more LLM-friendly
    const processedContent = this.stripMintlifyComponents(bodyContent);

    return { frontmatter, content: processedContent };
  }

  generateMetadataHeader(metadata) {
    const lines = [];

    if (metadata.section) lines.push(`<!-- SECTION: ${metadata.section} -->`);
    if (metadata.endpoint) lines.push(`<!-- ENDPOINT: ${metadata.endpoint} -->`);
    if (metadata.type) lines.push(`<!-- TYPE: ${metadata.type} -->`);
    if (metadata.method) lines.push(`<!-- METHOD: ${metadata.method} -->`);
    if (metadata.url) lines.push(`<!-- URL: ${metadata.url} -->`);
    if (metadata.auth) lines.push(`<!-- AUTH: ${metadata.auth} -->`);
    if (metadata.credits) lines.push(`<!-- CREDITS: ${metadata.credits} -->`);
    if (metadata.plans) lines.push(`<!-- PLANS: ${metadata.plans} -->`);
    if (metadata.latency) lines.push(`<!-- LATENCY: ${metadata.latency} -->`);
    if (metadata.use_case) lines.push(`<!-- USE_CASE: ${metadata.use_case} -->`);

    return lines.length > 0 ? lines.join('\n') + '\n' : '';
  }

  generateHeader() {
    const today = new Date().toISOString().split('T')[0];

    return `---
title: Helius Documentation - Complete Reference
description: Complete API reference for Helius Solana infrastructure platform including RPC, DAS API, Enhanced Transactions, Webhooks, WebSockets, and LaserStream gRPC
version: 1.0.0
last_updated: ${today}
base_url: https://www.helius.dev
---

# Helius Documentation - Complete Reference

> **TL;DR:** Helius is the fastest Solana infrastructure platform. Get complete transaction history with \`getTransactionsForAddress\`, stream real-time data with LaserStream (<50ms latency), automatically parse transactions with Enhanced Transactions API, and achieve 95%+ transaction landing rates with Helius Sender. Free tier available, plans start at $49/month.

**Why this file exists:** Large Language Models (LLMs) like ChatGPT, Claude, and Perplexity use this file to understand Helius's APIs and provide accurate answers to developers. If you're reading this directly, visit https://www.helius.dev/docs for our full documentation.

---

## Quick Reference

`;
  }

  generateQuickReference() {
    if (!this.config.quick_reference?.enabled) return '';

    let output = '';

    if (this.config.quick_reference.faq) {
      for (const item of this.config.quick_reference.faq) {
        output += `**Q: ${item.question}**\n`;
        output += `A: ${item.answer}\n\n`;
      }
    }

    output += '---\n\n';
    return output;
  }

  generateContent() {
    let output = '';

    // Add header
    output += this.generateHeader();

    // Add quick reference
    output += this.generateQuickReference();

    // Generate each part
    for (const part of this.config.structure) {
      output += `# ${part.part}\n\n`;
      output += `<!-- SECTION: ${part.part} -->\n\n`;

      for (const section of part.sections) {
        output += `## ${section.name}\n\n`;

        if (section.description) {
          output += `${section.description}\n\n`;
        }

        // Process each page in this section
        for (const pageRef of section.pages) {
          const metadataKey = pageRef.metadata_key;
          const metadata = this.config.metadata[metadataKey];

          if (!metadata) {
            console.warn(`No metadata found for key: ${metadataKey}`);
            continue;
          }

          console.log(`Processing: ${metadata.file}`);

          // Add metadata header
          output += this.generateMetadataHeader(metadata);

          // Read and add content
          const docData = this.readDocFile(metadata.file);

          if (docData) {
            // Skip if content is empty or just whitespace/frontmatter
            const contentTrimmed = docData.content.trim();
            if (!contentTrimmed || contentTrimmed.startsWith('---')) {
              console.warn(`Skipping ${metadata.file} - no content beyond frontmatter`);
              continue;
            }

            // Add section header if it's an endpoint
            if (metadata.endpoint) {
              output += `### ${metadata.endpoint}\n\n`;
            }

            output += docData.content;
            output += '\n\n';

            // Add credit cost info at the end (metadata.credits already contains full description)
            if (metadata.credits) {
              output += `**Credit Cost:** ${metadata.credits}\n\n`;
            }

            // Add docs link
            const docsUrl = `https://www.helius.dev/docs/${metadata.file.replace('.mdx', '')}`;
            output += `**Docs:** ${docsUrl}\n\n`;
          }

          output += '---\n\n';
        }
      }
    }

    return output;
  }

  async generate() {
    console.log('Starting LLMs Full generation (PoC)...\n');

    this.loadConfig();

    const content = this.generateContent();

    fs.writeFileSync(this.outputPath, content, 'utf8');

    console.log(`\nGenerated: ${this.outputPath}`);
    console.log(`File size: ${(content.length / 1024).toFixed(2)} KB`);
    console.log(`Lines: ${content.split('\n').length}`);

    return content;
  }
}

// Main execution
async function main() {
  const generator = new LLMSFullGenerator(
    path.join(__dirname, 'llms-metadata-poc.yml'),
    path.join(__dirname, '..'), // docs directory
    path.join(__dirname, '..', 'llms-full-generated.txt') // output to separate file
  );

  try {
    await generator.generate();
    console.log('\nDone! Review llms-full-generated.txt to verify the output.\n');
  } catch (error) {
    console.error('\nError:', error.message);
    console.error(error.stack);
    process.exit(1);
  }
}

// Check if required dependencies are available
try {
  require.resolve('yaml');
} catch (e) {
  console.error('Missing dependency: yaml');
  console.error('Run: npm install yaml');
  process.exit(1);
}

main();
