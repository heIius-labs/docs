import * as fs from "fs";
import * as path from "path";
import * as yaml from "js-yaml";

const DOCS_ROOT = path.resolve(__dirname, "..");

// ── Types ──────────────────────────────────────────────────────────────

interface OpenAPIDoc {
  components?: { schemas?: Record<string, any>; parameters?: Record<string, any> };
  paths?: Record<string, Record<string, any>>;
}

interface ParamInfo {
  name: string;
  type: string;
  required?: boolean;
  description: string;
  defaultValue?: string;
}

// ── YAML loading with $ref resolution ──────────────────────────────────

function loadYaml(filePath: string): OpenAPIDoc {
  const raw = fs.readFileSync(filePath, "utf-8");
  return yaml.load(raw) as OpenAPIDoc;
}

function resolveRef(doc: OpenAPIDoc, ref: string): any {
  const parts = ref.replace(/^#\//, "").split("/");
  let current: any = doc;
  for (const p of parts) {
    current = current?.[p];
    if (current === undefined) return undefined;
  }
  return current;
}

function resolveSchema(doc: OpenAPIDoc, schema: any): any {
  if (!schema) return schema;
  if (schema.$ref) return resolveSchema(doc, resolveRef(doc, schema.$ref));
  if (schema.allOf) {
    let merged: any = {};
    for (const s of schema.allOf) {
      const resolved = resolveSchema(doc, s);
      merged = { ...merged, ...resolved };
    }
    const { allOf, ...rest } = schema;
    return { ...merged, ...rest };
  }
  return schema;
}

function resolveParam(doc: OpenAPIDoc, param: any): any {
  if (param.$ref) return resolveRef(doc, param.$ref);
  return param;
}

// ── Frontmatter parsing ────────────────────────────────────────────────

function parseFrontmatter(content: string): { frontmatter: string; rest: string } | null {
  const match = content.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!match) return null;
  return { frontmatter: match[1], rest: match[2] };
}

function extractOpenApiDirective(frontmatter: string): { yamlPath: string; method: string; endpoint: string } | null {
  const match = frontmatter.match(/^openapi:\s*"?(\S+\.yaml)\s+(GET|POST|PUT|DELETE|PATCH)\s+(\/[^"]*?)"?\s*$/m);
  if (!match) return null;
  return { yamlPath: match[1], method: match[2].toLowerCase(), endpoint: match[3].trim() };
}

// ── Param extraction ───────────────────────────────────────────────────

const SKIP_BODY_PROPS = new Set(["jsonrpc", "id", "method"]);
const SKIP_QUERY_PARAMS = new Set(["api-key"]);

function schemaTypeStr(schema: any): string {
  if (!schema) return "any";
  if (schema.type === "array") return "array";
  if (schema.type === "integer") return "number";
  if (schema.type) return schema.type;
  return "any";
}

function buildDescription(schema: any, depth: number): string {
  let desc = schema.description || "";

  if (schema.enum && schema.enum.length > 0) {
    if (desc && !desc.endsWith("\n")) desc += "\n";
    for (const val of schema.enum) {
      desc += `  - \`${val}\`\n`;
    }
  }

  return desc.trim();
}

function extractObjectProps(
  doc: OpenAPIDoc,
  properties: Record<string, any>,
  requiredFields: string[],
  prefix: string,
  depth: number,
  maxDepth: number,
): ParamInfo[] {
  const params: ParamInfo[] = [];
  for (const [key, rawSchema] of Object.entries(properties)) {
    const schema = resolveSchema(doc, rawSchema);
    const fullName = prefix ? `${prefix}.${key}` : key;
    const isRequired = requiredFields.includes(key);

    const param: ParamInfo = {
      name: fullName,
      type: schemaTypeStr(schema),
      required: isRequired || undefined,
      description: buildDescription(schema, depth),
    };
    if (schema.default !== undefined) {
      param.defaultValue = JSON.stringify(schema.default);
    }
    params.push(param);

    if (schema.type === "object" && schema.properties && depth < maxDepth) {
      const nestedRequired = schema.required || [];
      params.push(...extractObjectProps(doc, schema.properties, nestedRequired, fullName, depth + 1, maxDepth));
    }
  }
  return params;
}

function extractParamsFromOperation(doc: OpenAPIDoc, operation: any): ParamInfo[] {
  const params: ParamInfo[] = [];

  if (operation.parameters) {
    for (const rawParam of operation.parameters) {
      const p = resolveParam(doc, rawParam);
      if (!p) continue;
      if (SKIP_QUERY_PARAMS.has(p.name)) continue;
      const schema = resolveSchema(doc, p.schema || {});
      const param: ParamInfo = {
        name: p.name,
        type: schemaTypeStr(schema),
        required: p.required || undefined,
        description: buildDescription({ ...schema, description: p.description || schema.description }, 0),
      };
      if (schema.default !== undefined) {
        param.defaultValue = JSON.stringify(schema.default);
      }
      params.push(param);
    }
  }

  const bodySchema = operation.requestBody?.content?.["application/json"]?.schema;
  if (!bodySchema) return params;

  const resolved = resolveSchema(doc, bodySchema);
  if (!resolved?.properties) return params;

  const paramsSchema = resolved.properties.params;
  if (!paramsSchema) {
    const bodyResolved = resolveSchema(doc, bodySchema);
    if (bodyResolved?.properties) {
      const required = bodyResolved.required || [];
      for (const [key, rawProp] of Object.entries(bodyResolved.properties as Record<string, any>)) {
        if (SKIP_BODY_PROPS.has(key)) continue;
        const prop = resolveSchema(doc, rawProp);
        const param: ParamInfo = {
          name: key,
          type: schemaTypeStr(prop),
          required: required.includes(key) || undefined,
          description: buildDescription(prop, 0),
        };
        if (prop.default !== undefined) param.defaultValue = JSON.stringify(prop.default);
        params.push(param);
        if (prop.type === "object" && prop.properties) {
          params.push(...extractObjectProps(doc, prop.properties, prop.required || [], key, 1, 2));
        }
      }
    }
    return params;
  }

  const rpcParams = resolveSchema(doc, paramsSchema);

  if (rpcParams.type === "object" && rpcParams.properties) {
    const required = rpcParams.required || [];
    return params.concat(
      extractObjectProps(doc, rpcParams.properties, required, "", 0, 2),
    );
  }

  if (rpcParams.type === "array") {
    if (rpcParams.prefixItems) {
      return params.concat(extractArrayPrefixItems(doc, rpcParams.prefixItems));
    }

    if (rpcParams.items?.oneOf) {
      return params.concat(extractArrayOneOf(doc, rpcParams.items.oneOf));
    }

    if (rpcParams.items?.type === "object" && rpcParams.items?.properties) {
      const itemSchema = resolveSchema(doc, rpcParams.items);
      const required = itemSchema.required || [];
      return params.concat(
        extractObjectProps(doc, itemSchema.properties, required, "", 0, 2),
      );
    }

    if (rpcParams.items?.$ref) {
      const itemSchema = resolveSchema(doc, rpcParams.items);
      if (itemSchema?.type === "object" && itemSchema.properties) {
        const required = itemSchema.required || [];
        return params.concat(
          extractObjectProps(doc, itemSchema.properties, required, "", 0, 2),
        );
      }
    }
  }

  return params;
}

function extractArrayPrefixItems(doc: OpenAPIDoc, prefixItems: any[]): ParamInfo[] {
  const params: ParamInfo[] = [];
  for (const item of prefixItems) {
    const schema = resolveSchema(doc, item);
    if (schema.type === "object" && schema.properties) {
      const required = schema.required || [];
      params.push(...extractObjectProps(doc, schema.properties, required, "", 0, 2));
    } else {
      const name = schema.title?.toLowerCase()?.replace(/\s+/g, "_") || guessPositionalName(schema);
      params.push({
        name,
        type: schemaTypeStr(schema),
        required: true,
        description: buildDescription(schema, 0),
      });
    }
  }
  return params;
}

function extractArrayOneOf(doc: OpenAPIDoc, oneOfItems: any[]): ParamInfo[] {
  const params: ParamInfo[] = [];
  for (const item of oneOfItems) {
    const schema = resolveSchema(doc, item);
    if (schema.type === "object" && schema.properties) {
      const required = schema.required || [];
      params.push(...extractObjectProps(doc, schema.properties, required, "", 0, 2));
    } else {
      const name = schema.title?.toLowerCase()?.replace(/\s+/g, "_") || guessPositionalName(schema);
      params.push({
        name,
        type: schemaTypeStr(schema),
        required: true,
        description: buildDescription(schema, 0),
      });
    }
  }
  return params;
}

function guessPositionalName(schema: any): string {
  const desc = (schema.description || "").toLowerCase();
  if (desc.includes("pubkey") || desc.includes("public key") || desc.includes("address") || desc.includes("account"))
    return "address";
  if (desc.includes("transaction") || desc.includes("signed"))
    return "transaction";
  if (desc.includes("signature"))
    return "signature";
  if (desc.includes("blockhash"))
    return "blockhash";
  if (desc.includes("slot"))
    return "slot";
  if (desc.includes("message"))
    return "message";
  if (desc.includes("data size") || desc.includes("number of bytes") || desc.includes("lamports"))
    return "value";
  return "value";
}

// ── ParamField MDX generation ──────────────────────────────────────────

function paramToMdx(p: ParamInfo): string {
  let attrs = `body="${p.name}" type="${p.type}"`;
  if (p.required) attrs += " required";
  if (p.defaultValue !== undefined) {
    let dv = p.defaultValue;
    if (dv.startsWith('"') && dv.endsWith('"')) {
      dv = dv.slice(1, -1);
    }
    attrs += ` default="${dv}"`;
  }
  const desc = p.description || "";
  return `<ParamField ${attrs}>\n  ${desc}\n</ParamField>`;
}

// ── Content splicing (idempotent) ───────────────────────────────────────

function stripTrailingParamsSection(body: string): string {
  // Find the last occurrence of "## Request Parameters"
  const idx = body.lastIndexOf("## Request Parameters");
  if (idx === -1) return body;

  // Only strip if there's no other ## heading after it (i.e. it's the final section)
  const afterHeading = body.slice(idx + "## Request Parameters".length);
  if (/^.*\n##\s/m.test(afterHeading)) {
    // There's another heading after it — not the trailing section, leave it alone
    return body;
  }

  return body.slice(0, idx);
}

// ── Main ───────────────────────────────────────────────────────────────

function findMdxFiles(dir: string, base: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = path.join(base, entry.name);
    if (entry.isDirectory()) {
      results.push(...findMdxFiles(path.join(dir, entry.name), rel));
    } else if (entry.name.endsWith(".mdx")) {
      results.push(rel);
    }
  }
  return results;
}

async function main() {
  const mdxFiles = findMdxFiles(path.join(DOCS_ROOT, "api-reference"), "api-reference");
  let processed = 0;
  let skipped = 0;
  let noParams = 0;

  for (const relPath of mdxFiles.sort()) {
    const absPath = path.join(DOCS_ROOT, relPath);
    const content = fs.readFileSync(absPath, "utf-8");
    const parsed = parseFrontmatter(content);
    if (!parsed) continue;

    const directive = extractOpenApiDirective(parsed.frontmatter);
    if (!directive) {
      skipped++;
      continue;
    }

    const yamlAbsPath = path.join(DOCS_ROOT, directive.yamlPath);
    if (!fs.existsSync(yamlAbsPath)) {
      console.warn(`WARN: YAML not found: ${directive.yamlPath} (referenced by ${relPath})`);
      skipped++;
      continue;
    }

    const doc = loadYaml(yamlAbsPath);
    const pathObj = doc.paths?.[directive.endpoint];
    if (!pathObj) {
      console.warn(`WARN: Endpoint ${directive.endpoint} not found in ${directive.yamlPath}`);
      skipped++;
      continue;
    }

    const operation = pathObj[directive.method];
    if (!operation) {
      console.warn(`WARN: Method ${directive.method} not found for ${directive.endpoint} in ${directive.yamlPath}`);
      skipped++;
      continue;
    }

    const params = extractParamsFromOperation(doc, operation);

    if (params.length === 0) {
      noParams++;
      continue;
    }

    // Strip existing trailing "## Request Parameters" section if present
    const existingBody = stripTrailingParamsSection(parsed.rest).trim();

    const paramFields = params.map(paramToMdx).join("\n\n");
    const body = existingBody.length > 0
      ? `${existingBody}\n\n## Request Parameters\n\n${paramFields}\n`
      : `## Request Parameters\n\n${paramFields}\n`;
    const output = `---\n${parsed.frontmatter}\n---\n\n${body}`;
    fs.writeFileSync(absPath, output);
    processed++;
  }

  console.log(`Done. Processed: ${processed}, No params: ${noParams}, Skipped: ${skipped}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
