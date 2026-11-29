#!/usr/bin/env node
'use strict';
// OpenPlaceRules validate-action entry point. Dependency-free: runs on the
// runner's bundled Node with no install or build step.
const fs = require('fs');
const path = require('path');
const { checkText } = require('./check.js');
const SCHEMA = require('../vendor/VERSION.json');

const input = (name, def = '') => {
  const key = `INPUT_${name.replace(/ /g, '_').toUpperCase()}`;
  const v = process.env[key] ?? process.env[key.replace(/-/g, '_')];
  return v === undefined || v.trim() === '' ? def : v.trim();
};
const bool = (v) => /^(true|yes|1|on)$/i.test(String(v));
const esc = (s) => String(s).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
const escProp = (s) => esc(s).replace(/:/g, '%3A').replace(/,/g, '%2C');
const md = (s) => String(s).replace(/\|/g, '\\|').replace(/</g, '&lt;');

function setOutput(name, value) {
  const f = process.env.GITHUB_OUTPUT;
  if (f) fs.appendFileSync(f, `${name}=${value}\n`);
  else console.log(`${name}=${value}`);
}

async function load() {
  const url = input('url');
  if (url) {
    let u;
    try { u = new URL(url); } catch { throw new Error(`"url" is not a valid URL: ${url}`); }
    if (!/^https?:$/.test(u.protocol)) throw new Error('"url" must be http(s)');
    const res = await fetch(u, { headers: { accept: 'application/json', 'user-agent': 'openplacerules-validate-action' }, redirect: 'follow', signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error(`Fetching ${url} returned HTTP ${res.status}`);
    const ct = res.headers.get('content-type') || '';
    return { text: await res.text(), label: url, file: null, note: /json/i.test(ct) ? '' : `served as "${ct || 'no content type'}"; application/json is recommended` };
  }
  const p = input('path', '.well-known/place-rules.json');
  const abs = path.resolve(process.env.GITHUB_WORKSPACE || process.cwd(), p);
  if (!fs.existsSync(abs)) throw new Error(`File not found: ${p}`);
  return { text: fs.readFileSync(abs, 'utf8'), label: p, file: p, note: '' };
}

async function main() {
  const failOnWarnings = bool(input('fail-on-warnings', 'false'));
  let src;
  try { src = await load(); } catch (e) {
    console.log(`::error title=OpenPlaceRules::${esc(e.message)}`);
    setOutput('valid', 'false'); setOutput('error-count', '1'); setOutput('warning-count', '0');
    summary(null, [{ message: e.message }], [], failOnWarnings);
    process.exitCode = 1;
    return;
  }
  const r = checkText(src.text);
  const warns = r.warnings.slice();
  if (src.note) warns.push({ message: `$: ${src.note}`, line: 1, column: 1 });

  const loc = (x) => (src.file ? `file=${escProp(src.file)},line=${x.line},col=${x.column},` : '');
  for (const e of r.errors) console.log(`::error ${loc(e)}title=place-rules.json::${esc(e.message)}`);
  for (const w of warns) console.log(`::warning ${loc(w)}title=place-rules.json::${esc(w.message)}`);

  const ok = r.valid && !(failOnWarnings && warns.length);
  console.log(`${r.valid ? 'Valid' : 'Invalid'} ${src.label}: ${r.errors.length} error(s), ${warns.length} warning(s) (schema place-rules/0.1, synced ${SCHEMA.source_commit.slice(0, 7)}).`);
  setOutput('valid', String(r.valid));
  setOutput('error-count', String(r.errors.length));
  setOutput('warning-count', String(warns.length));
  summary(src, r.errors, warns, failOnWarnings, r.valid);
  if (!ok) process.exitCode = 1;
}

function summary(src, errors, warns, failOnWarnings, valid = false) {
  const f = process.env.GITHUB_STEP_SUMMARY;
  if (!f) return;
  const status = valid ? (warns.length && failOnWarnings ? 'Valid, but warnings fail this run' : 'Valid') : 'Invalid';
  const icon = valid && !(warns.length && failOnWarnings) ? '✅' : '❌';
  let out = `## ${icon} OpenPlaceRules: ${status}\n\n`;
  if (src) out += `**File:** \`${md(src.label)}\`  \n`;
  out += `**Errors:** ${errors.length} · **Warnings:** ${warns.length} · **Schema:** place-rules/0.1 (synced ${SCHEMA.synced})\n\n`;
  const rows = (list, kind) => list.map((x) => `| ${kind} | ${x.line ? x.line : ''} | ${md(x.message)} |`).join('\n');
  if (errors.length || warns.length) out += `| Type | Line | Message |\n|---|---|---|\n${[rows(errors, 'Error'), rows(warns, 'Warning')].filter(Boolean).join('\n')}\n\n`;
  out += 'Check a file in your browser at https://openplacerules.org/validate/ · API and docs: https://openplacerules.org/developers/\n\n';
  out += '<sub>OpenPlaceRules data and validation are informational, not legal advice.</sub>\n';
  fs.appendFileSync(f, out);
}

main().catch((e) => { console.log(`::error title=OpenPlaceRules::${esc(e.stack || e.message)}`); process.exitCode = 1; });
