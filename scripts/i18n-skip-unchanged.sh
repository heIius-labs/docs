#!/bin/bash
# Only copy files that changed since the last translation to en/,
# so lingo.dev skips unchanged files entirely instead of checking each one.

set -e

rm -rf en && mkdir -p en

LAST_I18N=$(git log -1 --format=%H -- i18n.lock 2>/dev/null || echo "")

if [ -n "$LAST_I18N" ]; then
  CHANGED=$(git diff --name-only "$LAST_I18N" HEAD -- '*.mdx' '*.yaml' | grep -v '^en/\|^zh/\|^cn/' || true)
  COUNT=$(echo "$CHANGED" | grep -c . || true)

  if [ "$COUNT" -gt 0 ]; then
    echo "Copying $COUNT changed files to en/"
    echo "$CHANGED" | while read f; do
      mkdir -p "en/$(dirname "$f")"
      cp "$f" "en/$f"
    done
  else
    echo "No files changed since last translation"
  fi

  # Always copy config files and generated files lingo.dev needs
  cp i18n.json en/ 2>/dev/null || true
  cp docs.json en/ 2>/dev/null || true
  cp _nav-labels.mdx en/ 2>/dev/null || true
else
  echo "No i18n.lock found — copying all files to en/"
  rsync -a --exclude en --exclude zh --exclude cn --exclude docs . en/
fi
