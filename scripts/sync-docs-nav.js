#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

const DOCS_PATH = path.join(__dirname, '..', 'docs.json');
const NAV_LABELS_PATH = path.join(__dirname, '..', '_nav-labels.mdx');
const ZH_NAV_LABELS_PATH = path.join(__dirname, '..', 'zh', '_nav-labels.mdx');

function collectNames(node, seen = new Set()) {
  const names = [];
  if (Array.isArray(node)) {
    node.forEach(item => collectNames(item, seen).forEach(n => names.push(n)));
  } else if (typeof node === 'object' && node !== null) {
    for (const key of ['anchor', 'group']) {
      if (node[key] && !seen.has(node[key])) {
        seen.add(node[key]);
        names.push(node[key]);
      }
    }
    for (const [key, val] of Object.entries(node)) {
      if (key !== 'anchor' && key !== 'group') {
        collectNames(val, seen).forEach(n => names.push(n));
      }
    }
  }
  return names;
}

function parseLabels(content) {
  return content
    .split('\n')
    .map(line => line.match(/^- (.+)$/))
    .filter(Boolean)
    .map(m => m[1]);
}

function transformNav(node, translations) {
  if (Array.isArray(node)) {
    return node.map(item => transformNav(item, translations));
  }
  if (typeof node === 'string') {
    return `zh/${node}`;
  }
  if (typeof node === 'object' && node !== null) {
    const out = {};
    for (const [key, val] of Object.entries(node)) {
      if (key === 'anchor' || key === 'group') {
        out[key] = translations[val] || val;
      } else if (key === 'pages' || key === 'groups' || key === 'anchors') {
        out[key] = transformNav(val, translations);
      } else {
        out[key] = val;
      }
    }
    return out;
  }
  return node;
}

function generate() {
  const docs = JSON.parse(fs.readFileSync(DOCS_PATH, 'utf8'));
  const enNav = docs.navigation.languages.find(l => l.language === 'en');
  if (!enNav) {
    console.error('No en language entry found in docs.json');
    process.exit(1);
  }

  const names = collectNames(enNav.anchors);
  const content = '---\ntitle: Navigation Labels\n---\n\n' + names.map(n => `- ${n}`).join('\n') + '\n';
  fs.writeFileSync(NAV_LABELS_PATH, content);
  console.log(`Generated _nav-labels.mdx with ${names.length} labels`);
}

function apply() {
  if (!fs.existsSync(NAV_LABELS_PATH)) {
    console.log('No _nav-labels.mdx found, skipping nav sync');
    return;
  }
  if (!fs.existsSync(ZH_NAV_LABELS_PATH)) {
    console.error('_nav-labels.mdx exists but zh/_nav-labels.mdx is missing — lingo.dev may not have translated it');
    process.exit(1);
  }

  const enLabels = parseLabels(fs.readFileSync(NAV_LABELS_PATH, 'utf8'));
  const zhLabels = parseLabels(fs.readFileSync(ZH_NAV_LABELS_PATH, 'utf8'));

  if (enLabels.length !== zhLabels.length) {
    console.error(`Label count mismatch: en=${enLabels.length} zh=${zhLabels.length}`);
    process.exit(1);
  }

  const translations = {};
  enLabels.forEach((en, i) => { translations[en] = zhLabels[i]; });

  const docs = JSON.parse(fs.readFileSync(DOCS_PATH, 'utf8'));
  const enNav = docs.navigation.languages.find(l => l.language === 'en');
  const zhNav = transformNav(JSON.parse(JSON.stringify(enNav)), translations);
  zhNav.language = 'zh';

  const zhIndex = docs.navigation.languages.findIndex(l => l.language === 'zh');
  if (zhIndex >= 0) {
    docs.navigation.languages[zhIndex] = zhNav;
  } else {
    docs.navigation.languages.push(zhNav);
  }

  fs.writeFileSync(DOCS_PATH, JSON.stringify(docs, null, 2) + '\n');

  // Cleanup
  fs.unlinkSync(NAV_LABELS_PATH);
  fs.unlinkSync(ZH_NAV_LABELS_PATH);

  console.log(`docs.json zh navigation synced (${enLabels.length} labels)`);
}

const command = process.argv[2];
if (command === 'generate') {
  generate();
} else if (command === 'apply') {
  apply();
} else {
  console.error('Usage: sync-docs-nav.js <generate|apply>');
  process.exit(1);
}
