#!/usr/bin/env bash
# Re-vendor the validator and JSON Schema from the OpenPlaceRules site repo.
# Usage: scripts/sync-schema.sh [git-ref]   (default: main)
# Needs curl and node. Run the tests afterwards: node --test tests/*.test.js
set -euo pipefail
REF="${1:-main}"
REPO="openplacerules/openplacerules.github.io"
cd "$(dirname "$0")/.."
SHA=$(curl -fsSL "https://api.github.com/repos/$REPO/commits/$REF" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s).sha))')
RAW="https://raw.githubusercontent.com/$REPO/$SHA"
curl -fsSL "$RAW/lib/validate.js" -o vendor/validate.js
curl -fsSL "$RAW/spec/place-rules.schema.json" -o vendor/place-rules.schema.json
node -e '
const fs=require("fs");
const schema=JSON.parse(fs.readFileSync("vendor/place-rules.schema.json","utf8"));
const v={spec:"place-rules/0.1",schema_id:schema["$id"],source_repo:"https://github.com/'"$REPO"'",source_commit:"'"$SHA"'",files:{"vendor/validate.js":"lib/validate.js","vendor/place-rules.schema.json":"spec/place-rules.schema.json"},synced:new Date().toISOString().slice(0,10)};
fs.writeFileSync("vendor/VERSION.json",JSON.stringify(v,null,2)+"\n");
console.log("Synced",v.source_commit);'
